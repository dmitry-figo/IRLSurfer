/**
 * MediaPipe Tasks Vision WebAssembly wrapper.
 * Runs 100% on-device pose estimation in the browser.
 */

import {
  FilesetResolver,
  PoseLandmarker,
  PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { Frame, Landmark } from './landmarks';
import { LandmarkSmoother } from './landmarkFilter';
import { t } from './i18n';
import type { PoseWorkerRequest, PoseWorkerResponse } from './poseWorker';

export type PoseDelegate = 'GPU' | 'CPU';

export interface PoseResult {
  frame: Frame | null;
  rawLandmarks: Landmark[] | null;
  updated: boolean;
  /** Milliseconds from starting to capture the frame to the filtered pose. */
  latencyMs: number;
}

const DEFAULT_WASM_PATH =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const DEFAULT_MODEL_PATH =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
/** How long to wait for the worker to load wasm + model before falling back. */
const WORKER_INIT_TIMEOUT_MS = 25000;
/** Worker frame errors tolerated before giving up on the worker. */
const WORKER_MAX_FRAME_ERRORS = 3;
/**
 * Watchdogs for the two places where the frame pump used to get stuck
 * (journal 13.12.log: dt spikes to 167/184/553 ms): a bitmap capture that never
 * resolves, and a worker frame that is never answered.
 */
const CAPTURE_TIMEOUT_MS = 600;
const WORKER_FRAME_TIMEOUT_MS = 3000;

/** Reports the real WebGL renderer so a software fallback is easy to spot. */
function describeGlRenderer(): string {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ||
      canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'no-webgl';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
  } catch {
    return 'unknown';
  }
}

export class PoseTracker {
  private landmarker: PoseLandmarker | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private lastVideoTime: number = -1;
  private activeDelegate: PoseDelegate | null = null;
  private detectMsAvg = 0;

  // Worker offload state
  private worker: Worker | null = null;
  private workerReady = false;
  private workerInFlight = false;
  private capturing = false;
  private workerFrameErrors = 0;
  private pendingResult: { landmarks: Landmark[] | null; timestampMs: number } | null = null;
  private pendingLatencyMs = 0;
  private inFlightStartedAt = 0;
  private captureStartedAt = 0;
  private queuedResult: PoseResult | null = null;
  /**
   * Called the moment a worker result is decoded, off the animation-frame
   * grid: polling from rAF added up to 16 ms of dead time to every gesture.
   */
  onResult: ((res: PoseResult) => void) | null = null;
  /** Called when the worker was ready but a frame never came back (hang). */
  onWorkerHang: (() => void) | null = null;
  private initParams: { wasmPath: string; modelPath: string; preferred: PoseDelegate } | null = null;
  private workerInitDone = false;
  private workerGlRenderer = '';

  /** Temporal filter applied to every pose before it reaches the detector. */
  private readonly smoother = new LandmarkSmoother();

  /** Frames rejected as implausible by the pose filter (diagnostics). */
  get landmarksRejected(): number {
    return this.smoother.rejected;
  }

  /** Which delegate actually initialized: 'GPU' or 'CPU' (null until init). */
  get delegate(): PoseDelegate | null {
    return this.activeDelegate;
  }

  /** Whether inference runs off the main thread (diagnostics / tests). */
  get usesWorker(): boolean {
    return this.workerReady;
  }

  /** WebGL renderer string reported by the worker's own GL context. */
  get workerGl(): string {
    return this.workerGlRenderer;
  }

  /** Exponential moving average of one detectForVideo call, in ms. */
  get avgDetectMs(): number {
    return this.detectMsAvg;
  }

  async init(
    wasmPath: string = DEFAULT_WASM_PATH,
    modelPath: string = DEFAULT_MODEL_PATH,
    preferred: PoseDelegate = 'GPU',
    workerDelegates: PoseDelegate[] = [preferred],
  ): Promise<void> {
    this.initParams = { wasmPath, modelPath, preferred };

    // Preferred path: run inference in a worker so the game loop never stalls.
    // An empty delegate list means "known broken here, skip the worker".
    const workerOk =
      workerDelegates.length > 0
        ? await this.initWorker(wasmPath, modelPath, workerDelegates)
        : false;
    if (workerOk) {
      if (import.meta.env.DEV) {
        console.info(
          `[pose] delegate=${this.activeDelegate}, worker=true, webgl=${this.workerGl}`,
        );
      }
      return;
    }

    await this.initMainThread(wasmPath, modelPath, preferred);
    if (import.meta.env.DEV) {
      console.info(
        `[pose] delegate=${this.activeDelegate}, worker=false, webgl=${describeGlRenderer()}`,
      );
    }
  }

  /**
   * Start the classic worker hosting MediaPipe. Resolves false on any failure
   * (or timeout) so the caller can fall back to main-thread inference.
   */
  private initWorker(
    wasmPath: string,
    modelPath: string,
    delegates: PoseDelegate[],
  ): Promise<boolean> {
    if (typeof Worker === 'undefined') return Promise.resolve(false);

    let worker: Worker;
    try {
      // Module worker: Vite serves workers as ES modules in dev, and the
      // worker itself shims MediaPipe's `importScripts` (see poseWorker.ts)
      worker = new Worker(new URL('./poseWorker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      this.workerInitDone = false;
      const finish = (ok: boolean) => {
        if (this.workerInitDone) return;
        this.workerInitDone = true;
        clearTimeout(timer);
        if (!ok) {
          worker.onmessage = null;
          worker.onerror = null;
          worker.terminate();
          if (this.worker === worker) this.worker = null;
          this.workerReady = false;
        }
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), WORKER_INIT_TIMEOUT_MS);

      worker.onmessage = (event: MessageEvent<PoseWorkerResponse>) => {
        const msg = event.data;
        if (msg.type === 'ready') {
          this.worker = worker;
          this.workerReady = true;
          this.activeDelegate = msg.delegate;
          this.workerGlRenderer = msg.gl;
          finish(true);
          return;
        }
        if (msg.type === 'result') {
          this.workerInFlight = false;
          this.pendingResult = { landmarks: msg.landmarks, timestampMs: msg.timestampMs };
          this.pendingLatencyMs =
            this.inFlightStartedAt > 0 ? performance.now() - this.inFlightStartedAt : 0;
          this.inFlightStartedAt = 0;
          if (msg.ms > 0) {
            this.detectMsAvg =
              this.detectMsAvg === 0 ? msg.ms : this.detectMsAvg * 0.9 + msg.ms * 0.1;
          }
          // Responsiveness: hand the next camera frame to the idle worker
          // right away instead of waiting for the next animation frame. The
          // wait cost up to 16 ms per inference cycle (a fifth of the cycle at
          // 14 Hz), i.e. a stale frame reached the detector.
          this.submitFrame(performance.now());
          this.drainPending();
          return;
        }
        if (msg.type === 'error') {
          if (msg.stage === 'init') {
            console.warn('Pose worker failed to initialize:', msg.message);
            finish(false);
            return;
          }
          console.warn('Pose worker frame error:', msg.message);
          this.workerInFlight = false;
          this.workerFrameErrors++;
          if (this.workerFrameErrors >= WORKER_MAX_FRAME_ERRORS) {
            this.dropWorkerAndFallBack();
          }
        }
      };
      worker.onerror = (event: ErrorEvent) => {
        console.warn('Pose worker error:', event.message);
        if (!this.workerInitDone) {
          finish(false);
        } else {
          this.dropWorkerAndFallBack();
        }
      };

      const request: PoseWorkerRequest = {
        type: 'init',
        wasmPath,
        modelPath,
        delegates,
      };
      worker.postMessage(request);
    });
  }

  /** Worker died mid-session: tear it down and continue on the main thread. */
  private dropWorkerAndFallBack(): void {
    if (this.worker) {
      this.worker.onmessage = null;
      this.worker.onerror = null;
      this.worker.terminate();
    }
    this.worker = null;
    this.workerReady = false;
    this.workerInFlight = false;
    this.capturing = false;
    this.pendingResult = null;
    const params = this.initParams;
    if (!params || this.landmarker) return;
    this.initMainThread(params.wasmPath, params.modelPath, params.preferred).catch(
      (err: unknown) => console.warn('Main-thread pose fallback failed:', err),
    );
  }

  private async initMainThread(
    wasmPath: string,
    modelPath: string,
    preferred: PoseDelegate,
  ): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(wasmPath);
    if (preferred === 'CPU') {
      this.landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      this.activeDelegate = 'CPU';
    } else {
      try {
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
        this.activeDelegate = 'GPU';
      } catch (e) {
        console.warn('Failed GPU delegate initialization, falling back to CPU:', e);
        this.landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
        this.activeDelegate = 'CPU';
      }
    }
  }

  get isReady(): boolean {
    return this.landmarker !== null || this.workerReady;
  }

  async startWebcam(video: HTMLVideoElement): Promise<void> {
    this.videoElement = video;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Camera access API is not supported in this browser environment.');
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });
      this.stream = stream;
      this.videoElement.srcObject = stream;
      await new Promise<void>((resolve) => {
        this.videoElement!.onloadedmetadata = () => {
          this.videoElement!.play();
          resolve();
        };
      });
    } catch (err: unknown) {
      const error = err as Error;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        throw new Error(t('cam.blockedByBrowser'));
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        throw new Error(t('cam.noDevice'));
      } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
        throw new Error(t('cam.inUse'));
      }
      throw error;
    }
  }

  stopWebcam(): void {
    this.workerInFlight = false;
    this.capturing = false;
    this.pendingResult = null;
    this.lastVideoTime = -1;
    this.smoother.reset();
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  detect(timestampMs: number): PoseResult {
    if (this.workerReady && this.videoElement) {
      return this.detectViaWorker(timestampMs);
    }
    return this.detectSync(timestampMs);
  }

  /**
   * Worker path: submit the newest camera frame when the worker is idle and
   * consume whatever result finished, so the call itself never blocks.
   */
  private detectViaWorker(timestampMs: number): PoseResult {
    this.submitFrame(timestampMs);
    if (this.onResult) {
      // With a listener installed results are delivered the moment the worker
      // answers, so there is nothing left to poll here.
      return { frame: null, rawLandmarks: null, updated: false, latencyMs: 0 };
    }
    this.drainPending();
    const res = this.queuedResult;
    this.queuedResult = null;
    return res ?? { frame: null, rawLandmarks: null, updated: false, latencyMs: 0 };
  }

  /** Filter the finished worker result and hand it over (callback or poll). */
  private drainPending(): void {
    const pending = this.pendingResult;
    if (!pending) return;
    this.pendingResult = null;
    const latencyMs = this.pendingLatencyMs;
    this.pendingLatencyMs = 0;

    let res: PoseResult;
    if (!pending.landmarks) {
      this.smoother.reset();
      res = { frame: null, rawLandmarks: null, updated: true, latencyMs };
    } else {
      const smoothed = this.smoother.push(pending.landmarks, pending.timestampMs);
      res =
        smoothed === null
          ? { frame: null, rawLandmarks: null, updated: true, latencyMs }
          : {
              frame: Frame.fromMediaPipe(smoothed, pending.timestampMs / 1000.0),
              rawLandmarks: smoothed,
              updated: true,
              latencyMs,
            };
    }

    if (this.onResult) {
      this.onResult(res);
    } else {
      this.queuedResult = res;
    }
  }

  /** Send the newest camera frame to the worker unless one is already in flight. */
  private submitFrame(timestampMs: number): void {
    const video = this.videoElement;
    if (!video) return;
    const now = performance.now();
    // Watchdogs: never let a lost bitmap promise or a mute worker freeze the
    // sample stream for good.
    if (this.capturing && this.captureStartedAt > 0 && now - this.captureStartedAt > CAPTURE_TIMEOUT_MS) {
      this.capturing = false;
    }
    if (
      this.workerInFlight &&
      this.inFlightStartedAt > 0 &&
      now - this.inFlightStartedAt > WORKER_FRAME_TIMEOUT_MS
    ) {
      console.warn('Pose worker frame timed out; falling back to the main thread');
      this.onWorkerHang?.();
      this.dropWorkerAndFallBack();
      return;
    }
    if (
      this.workerInFlight ||
      this.capturing ||
      video.readyState < 2 ||
      video.currentTime === this.lastVideoTime
    ) {
      return;
    }
    this.lastVideoTime = video.currentTime;
    this.capturing = true;
    const submitTimestamp = timestampMs;
    this.inFlightStartedAt = now;
    this.captureStartedAt = now;
    createImageBitmap(video)
      .then((bitmap) => {
        this.capturing = false;
        const worker = this.worker;
        if (!worker || !this.workerReady) {
          bitmap.close();
          return;
        }
        this.workerInFlight = true;
        const request: PoseWorkerRequest = {
          type: 'frame',
          bitmap,
          timestampMs: submitTimestamp,
        };
        worker.postMessage(request, [bitmap]);
      })
      .catch(() => {
        this.capturing = false;
      });
  }

  private detectSync(timestampMs: number): PoseResult {
    if (!this.landmarker || !this.videoElement || this.videoElement.readyState < 2) {
      return { frame: null, rawLandmarks: null, updated: false, latencyMs: 0 };
    }

    if (this.videoElement.currentTime === this.lastVideoTime) {
      return { frame: null, rawLandmarks: null, updated: false, latencyMs: 0 };
    }
    this.lastVideoTime = this.videoElement.currentTime;

    const t0 = performance.now();
    const result: PoseLandmarkerResult = this.landmarker.detectForVideo(
      this.videoElement,
      timestampMs,
    );
    const ms = performance.now() - t0;
    this.detectMsAvg = this.detectMsAvg === 0 ? ms : this.detectMsAvg * 0.9 + ms * 0.1;

    if (!result.landmarks || result.landmarks.length === 0) {
      return { frame: null, rawLandmarks: null, updated: true, latencyMs: ms };
    }

    const landmarks = result.landmarks[0];
    const smoothed = this.smoother.push(landmarks, timestampMs);
    if (!smoothed) {
      return { frame: null, rawLandmarks: null, updated: true, latencyMs: ms };
    }
    const frame = Frame.fromMediaPipe(smoothed, timestampMs / 1000.0);
    return { frame, rawLandmarks: smoothed, updated: true, latencyMs: ms };
  }
}
