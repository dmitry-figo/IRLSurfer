/**
 * Web Worker hosting the MediaPipe PoseLandmarker.
 *
 * The whole point of the worker: pose inference on the Intel UHD 630 takes
 * 35-45 ms per frame. Running that on the main thread starves the game's
 * requestAnimationFrame loop (one ~40 ms block per pose frame), which is what
 * makes movement feel sluggish. Here inference runs on its own thread and the
 * main thread only receives finished landmarks.
 *
 * MediaPipe's wasm loader is a classic script fetched via `importScripts`.
 * Vite serves workers as ES modules in dev (and module workers have no
 * `importScripts`), so the shim below provides a synchronous equivalent:
 * workers may use sync XMLHttpRequest, and an indirect eval runs the loader in
 * global scope exactly like `importScripts` would.
 */

import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Landmark } from './landmarks';

interface ImportScriptsScope {
  importScripts?: (...urls: string[]) => void;
}

const globalScope = self as unknown as ImportScriptsScope;

// A module worker still *has* importScripts (it just throws), so this override
// must be unconditional. Without it MediaPipe falls back to `await import()`,
// where `var ModuleFactory` stays module-local and the graph never starts.
globalScope.importScripts = (...urls: string[]): void => {
  for (const url of urls) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send(null);
    if (xhr.status < 200 || xhr.status >= 300) {
      throw new Error(`importScripts failed: ${url} (${xhr.status})`);
    }
    // Direct eval would stay in module scope; indirect eval runs globally.
    const globalEval = eval;
    globalEval(xhr.responseText);
  }
};

export type WorkerDelegate = 'GPU' | 'CPU';

export type PoseWorkerRequest =
  | {
      type: 'init';
      wasmPath: string;
      modelPath: string;
      delegates: WorkerDelegate[];
    }
  | {
      type: 'frame';
      bitmap: ImageBitmap;
      timestampMs: number;
    };

export type PoseWorkerResponse =
  | { type: 'ready'; delegate: WorkerDelegate; gl: string }
  | {
      type: 'result';
      landmarks: Landmark[] | null;
      timestampMs: number;
      ms: number;
    }
  | { type: 'error'; stage: 'init' | 'frame'; message: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<PoseWorkerRequest>) => void) | null;
  postMessage(message: PoseWorkerResponse): void;
}

const ctx = self as unknown as WorkerScope;

let landmarker: PoseLandmarker | null = null;

/**
 * Reusable 2D canvas for frames sent to the GPU graph.
 *
 * `detectForVideo(imageBitmap)` never returns from inside a worker on the
 * reference laptop (Intel UHD 630, both headless and headed): the worker posts
 * `ready`, receives the frame, then goes silent forever — the main-thread
 * watchdog drops it after 3 s and inference falls back to the main thread.
 * Handing the graph an OffscreenCanvas that has the bitmap drawn onto it works
 * instead.
 */
let frameCanvas: OffscreenCanvas | null = null;
let frameCtx: OffscreenCanvasRenderingContext2D | null = null;

function toCanvas(bitmap: ImageBitmap): OffscreenCanvas {
  if (
    !frameCanvas ||
    !frameCtx ||
    frameCanvas.width !== bitmap.width ||
    frameCanvas.height !== bitmap.height
  ) {
    frameCanvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    frameCtx = frameCanvas.getContext('2d');
  }
  frameCtx?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return frameCanvas;
}

async function createLandmarker(
  wasmPath: string,
  modelPath: string,
  delegate: WorkerDelegate,
): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(wasmPath);
  return PoseLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: modelPath, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
}

async function handleInit(
  wasmPath: string,
  modelPath: string,
  delegates: WorkerDelegate[],
): Promise<void> {
  let landmarkerLocal: PoseLandmarker | null = null;
  let delegate: WorkerDelegate = delegates[0] ?? 'CPU';
  const failures: string[] = [];
  for (const candidate of delegates) {
    try {
      landmarkerLocal = await createLandmarker(wasmPath, modelPath, candidate);
      delegate = candidate;
      break;
    } catch (err) {
      failures.push(
        `${candidate}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
  if (!landmarkerLocal) {
    throw new Error(failures.join(' | ') || 'no pose delegate available');
  }
  landmarker = landmarkerLocal;
  ctx.postMessage({ type: 'ready', delegate, gl: workerGlRenderer() });
}

/** Unmasked WebGL renderer of the worker's own context (diagnostics). */
function workerGlRenderer(): string {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2') as
      | WebGL2RenderingContext
      | null;
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
  } catch {
    return 'unknown';
  }
}

ctx.onmessage = (event: MessageEvent<PoseWorkerRequest>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    handleInit(msg.wasmPath, msg.modelPath, msg.delegates).catch((err: unknown) => {
      ctx.postMessage({
        type: 'error',
        stage: 'init',
        message: err instanceof Error ? err.message : String(err),
      });
    });
    return;
  }

  if (msg.type === 'frame') {
    if (!landmarker) {
      msg.bitmap.close();
      return;
    }
    const t0 = performance.now();
    try {
      const result = landmarker.detectForVideo(
        toCanvas(msg.bitmap),
        msg.timestampMs,
      );
      const ms = performance.now() - t0;
      const landmarks = result.landmarks && result.landmarks.length > 0
        ? result.landmarks[0].map((lm) => ({
            x: lm.x,
            y: lm.y,
            z: lm.z,
            visibility: lm.visibility,
          }))
        : null;
      ctx.postMessage({ type: 'result', landmarks, timestampMs: msg.timestampMs, ms });
    } catch (err) {
      msg.bitmap.close();
      ctx.postMessage({
        type: 'error',
        stage: 'frame',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
};
