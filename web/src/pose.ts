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
import { t } from './i18n';

export type PoseDelegate = 'GPU' | 'CPU';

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

  /** Which delegate actually initialized: 'GPU' or 'CPU' (null until init). */
  get delegate(): PoseDelegate | null {
    return this.activeDelegate;
  }

  /** Exponential moving average of one detectForVideo call, in ms. */
  get avgDetectMs(): number {
    return this.detectMsAvg;
  }

  async init(
    wasmPath: string = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    modelPath: string = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
    preferred: PoseDelegate = 'GPU',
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
    if (import.meta.env.DEV) {
      console.info(
        `[pose] delegate=${this.activeDelegate}, webgl=${describeGlRenderer()}`,
      );
    }
  }

  get isReady(): boolean {
    return this.landmarker !== null;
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

  detect(timestampMs: number): {
    frame: Frame | null;
    rawLandmarks: Landmark[] | null;
    updated: boolean;
  } {
    if (!this.landmarker || !this.videoElement || this.videoElement.readyState < 2) {
      return { frame: null, rawLandmarks: null, updated: false };
    }

    if (this.videoElement.currentTime === this.lastVideoTime) {
      return { frame: null, rawLandmarks: null, updated: false };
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
      return { frame: null, rawLandmarks: null, updated: true };
    }

    const landmarks = result.landmarks[0];
    const frame = Frame.fromMediaPipe(landmarks, timestampMs / 1000.0);
    return { frame, rawLandmarks: landmarks, updated: true };
  }
}
