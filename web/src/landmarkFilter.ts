/**
 * Temporal filtering of MediaPipe pose landmarks.
 *
 * The task lands in front of the detector, whose thresholds are expressed in
 * shoulder widths and are small (JUMP fires at 0.22 shoulder widths). The lite
 * model delivers landmarks at 10-20 Hz with two failure modes that used to be
 * mistaken for gestures:
 *
 * 1. single-frame teleports (the shoulder midpoint jumps 1+ shoulder widths for
 *    one frame and comes right back);
 * 2. collapsed poses: the shoulder pair suddenly measures 0.09 instead of 0.30
 *    of the frame width, which makes every displacement several times too big
 *    once it is normalized by the body size.
 *
 * The filter therefore does two things: a per-landmark median over the last
 * few samples (kills teleports while keeping steps that persist), followed by a
 * light exponential smoother, and a plausibility gate on the shoulder width
 * that holds the last good pose instead of passing a collapsed frame through.
 */

import type { Landmark } from './landmarks';

/** MediaPipe pose landmark indices of the shoulders. */
const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;

/** Window of the per-landmark median filter (samples). */
export const MEDIAN_WINDOW = 3;
/** Time constant of the follow-up exponential smoother (ms). */
export const SMOOTH_TAU_MS = 80;
/** Upper bound on the dt fed to the smoother (ms). */
export const SMOOTH_MAX_DT_MS = 200;
/** Rolling window of recent shoulder widths (samples). */
export const WIDTH_WINDOW = 15;
/** Relative shoulder-width deviation that marks a frame as implausible. */
export const WIDTH_TOLERANCE = 0.45;
/** How many width samples are needed before the gate may reject a frame. */
export const WIDTH_MIN_SAMPLES = 3;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function poseShoulderWidth(landmarks: Landmark[]): number {
  const l = landmarks[LEFT_SHOULDER];
  const r = landmarks[RIGHT_SHOULDER];
  if (!l || !r) return 0;
  return Math.hypot(l.x - r.x, l.y - r.y);
}

function visOf(lm: Landmark): number {
  return typeof lm.visibility === 'number' ? lm.visibility : 1;
}

function medianLandmarks(history: Landmark[][]): Landmark[] {
  const count = history[0].length;
  const out: Landmark[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    const vs: number[] = [];
    for (const sample of history) {
      const lm = sample[i];
      xs.push(lm.x);
      ys.push(lm.y);
      zs.push(lm.z ?? 0);
      vs.push(visOf(lm));
    }
    out[i] = {
      x: median(xs),
      y: median(ys),
      z: median(zs),
      visibility: median(vs),
    };
  }
  return out;
}

export class LandmarkSmoother {
  private medianHistory: Landmark[][] = [];
  private widthHistory: number[] = [];
  private stable: Landmark[] | null = null;
  private lastTimestampMs: number | null = null;
  private _rejected = 0;

  /** Frames rejected as implausible since the last reset (diagnostics). */
  get rejected(): number {
    return this._rejected;
  }

  /** Median of the recent shoulder widths, 0 while there is no reference. */
  get shoulderWidthRef(): number {
    return this.widthHistory.length === 0 ? 0 : median(this.widthHistory);
  }

  reset(): void {
    this.medianHistory = [];
    this.widthHistory = [];
    this.stable = null;
    this.lastTimestampMs = null;
    this._rejected = 0;
  }

  /**
   * Feed one raw pose. Returns the filtered pose, or the last plausible pose
   * when this frame failed the sanity gate, or null when the pose is lost.
   */
  push(landmarks: Landmark[] | null, timestampMs: number): Landmark[] | null {
    if (!landmarks || landmarks.length === 0) {
      this.reset();
      return null;
    }

    const width = poseShoulderWidth(landmarks);
    if (
      width > 0 &&
      this.widthHistory.length >= WIDTH_MIN_SAMPLES &&
      this.stable !== null &&
      Math.abs(width - this.shoulderWidthRef) >
        this.shoulderWidthRef * WIDTH_TOLERANCE
    ) {
      this._rejected++;
      return this.stable;
    }
    if (width > 0) {
      this.widthHistory.push(width);
      if (this.widthHistory.length > WIDTH_WINDOW) this.widthHistory.shift();
    }

    this.medianHistory.push(landmarks);
    if (this.medianHistory.length > MEDIAN_WINDOW) this.medianHistory.shift();

    const target = medianLandmarks(this.medianHistory);
    const previous = this.stable;

    if (previous === null || previous.length !== target.length) {
      this.stable = target;
      this.lastTimestampMs = timestampMs;
      return this.stable;
    }

    const elapsed =
      this.lastTimestampMs === null ? SMOOTH_MAX_DT_MS : timestampMs - this.lastTimestampMs;
    const dt = Math.min(Math.max(elapsed, 0), SMOOTH_MAX_DT_MS);
    const alpha = 1 - Math.exp(-dt / SMOOTH_TAU_MS);

    const smoothed: Landmark[] = new Array(target.length);
    for (let i = 0; i < target.length; i++) {
      const a = previous[i];
      const b = target[i];
      smoothed[i] = {
        x: a.x + alpha * (b.x - a.x),
        y: a.y + alpha * (b.y - a.y),
        z: (a.z ?? 0) + alpha * ((b.z ?? 0) - (a.z ?? 0)),
        visibility: visOf(a) + alpha * (visOf(b) - visOf(a)),
      };
    }

    this.stable = smoothed;
    this.lastTimestampMs = timestampMs;
    return this.stable;
  }
}
