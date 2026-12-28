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
/**
 * Motion-aware smoothing: with a fixed 80 ms time constant a real jump
 * (200-300 ms at 14 Hz) lost both amplitude and ~80 ms of latency, so soft
 * jumps never crossed the 0.22 threshold. When the median output moves more
 * than `SMOOTH_MOTION_LOW` of the frame per sample the smoother speeds up,
 * reaching `SMOOTH_TAU_FAST_MS` at `SMOOTH_MOTION_HIGH`, while a standing
 * person (residual below LOW) keeps the full smoothing.
 */
export const SMOOTH_MOTION_LOW = 0.010;
export const SMOOTH_MOTION_HIGH = 0.035;
export const SMOOTH_TAU_FAST_MS = 20;
/**
 * A gesture moves the shoulders fast enough that the 3-sample median alone
 * costs a full sample (~70 ms at 14 Hz). When two consecutive raw samples
 * move in the same direction and the latest step exceeds `RAW_MOTION_MIN`,
 * the median is bypassed and the newest pose is used instead. A single-frame
 * teleport cannot pass: its next sample moves the other way.
 */
export const RAW_MOTION_MIN = 0.012;
/** Upper bound on the dt fed to the smoother (ms). */
export const SMOOTH_MAX_DT_MS = 200;
/** Rolling window of recent shoulder widths (samples). */
export const WIDTH_WINDOW = 15;
/** Relative shoulder-width deviation that marks a frame as implausible. */
export const WIDTH_TOLERANCE = 0.45;
/** How many width samples are needed before the gate may reject a frame. */
export const WIDTH_MIN_SAMPLES = 3;
/**
 * How long an implausible width may be rejected before it is accepted as the
 * new reference. Without this bound the reference froze on the first few
 * samples and a real width change (stepping towards the camera, 0.14 -> 0.45)
 * was rejected forever (journal B: `smRej` non-zero in 492 of 599 lines).
 */
export const WIDTH_HOLD_MAX_MS = 450;
/** Diagnostics window for `rejected` (ms). */
export const REJECT_WINDOW_MS = 1000;
/**
 * Slew-rate plausibility limit in shoulder widths per second. A real jump or
 * sidestep peaks at 2-5 sw/s; the lite model occasionally drops the shoulder
 * midpoint by 1.5+ sw in a single sample (21 sw/s, journal 13.12.log:
 * `|dy|` max 2.09, 129 frames over 0.3).
 */
export const MAX_SLEW_SW_PER_S = 10.0;
/**
 * How long a sustained over-limit motion is rejected before it is accepted as
 * a real fast move (safety valve so the filter can never lock up).
 */
export const SLEW_HOLD_MAX_MS = 300;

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

/** Largest shoulder displacement between two poses (fraction of the frame). */
function shoulderMotion(a: Landmark[], b: Landmark[]): number {
  let motion = 0;
  for (const idx of [LEFT_SHOULDER, RIGHT_SHOULDER]) {
    const p = a[idx];
    const q = b[idx];
    if (!p || !q) continue;
    motion = Math.max(motion, Math.abs(q.x - p.x), Math.abs(q.y - p.y));
  }
  return motion;
}

/** Shoulder displacement between two poses, per axis, signed on the dominant one. */
function shoulderDelta(a: Landmark[], b: Landmark[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const idx of [LEFT_SHOULDER, RIGHT_SHOULDER]) {
    const p = a[idx];
    const q = b[idx];
    if (!p || !q) continue;
    if (Math.abs(q.x - p.x) > Math.abs(x)) x = q.x - p.x;
    if (Math.abs(q.y - p.y) > Math.abs(y)) y = q.y - p.y;
  }
  return { x, y };
}

/** True when this step and the previous one are a sustained move, not a spike. */
function isSustainedMotion(
  prev: { x: number; y: number } | null,
  cur: { x: number; y: number },
): boolean {
  const mag = Math.max(Math.abs(cur.x), Math.abs(cur.y));
  if (mag < RAW_MOTION_MIN || prev === null) return false;
  const prevMag = Math.max(Math.abs(prev.x), Math.abs(prev.y));
  if (prevMag < RAW_MOTION_MIN * 0.5) return false;
  const sameX = cur.x * prev.x > 0 && Math.abs(cur.x) >= Math.abs(cur.y);
  const sameY = cur.y * prev.y > 0 && Math.abs(cur.y) > Math.abs(cur.x);
  return sameX || sameY;
}

/** Time constant for one sample, shortened while the body is really moving. */
function smoothTauMs(motion: number): number {
  if (motion <= SMOOTH_MOTION_LOW) return SMOOTH_TAU_MS;
  if (motion >= SMOOTH_MOTION_HIGH) return SMOOTH_TAU_FAST_MS;
  const t = (motion - SMOOTH_MOTION_LOW) / (SMOOTH_MOTION_HIGH - SMOOTH_MOTION_LOW);
  return Math.max(SMOOTH_TAU_FAST_MS, SMOOTH_TAU_MS * (1 - t));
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
  /** Widths that failed the gate but may become the new reference. */
  private widthCandidates: Array<{ width: number; ts: number }> = [];
  private stable: Landmark[] | null = null;
  private lastTimestampMs: number | null = null;
  private nowMs = 0;
  private rejectTimes: number[] = [];
  private _rejectedTotal = 0;
  private lastRaw: Landmark[] | null = null;
  private lastRawDelta: { x: number; y: number } | null = null;
  /** Timestamp of the first over-limit frame of the current burst. */
  private slewStartMs: number | null = null;
  /** Timestamp of the previous raw sample (accepted or not). */
  private lastSampleMs: number | null = null;

  /**
   * Frames rejected as implausible in the last `REJECT_WINDOW_MS` (diagnostics):
   * a rate, not a cumulative counter, so a healthy stream reads 0.
   */
  get rejected(): number {
    this.pruneRejects();
    return this.rejectTimes.length;
  }

  /** Frames rejected since the last reset (diagnostics). */
  get rejectedTotal(): number {
    return this._rejectedTotal;
  }

  private pruneRejects(): void {
    const cutoff = this.nowMs - REJECT_WINDOW_MS;
    while (this.rejectTimes.length > 0 && this.rejectTimes[0] < cutoff) {
      this.rejectTimes.shift();
    }
  }

  private countReject(timestampMs: number): void {
    this.rejectTimes.push(timestampMs);
    this._rejectedTotal++;
    this.pruneRejects();
  }

  /** Median of the recent shoulder widths, 0 while there is no reference. */
  get shoulderWidthRef(): number {
    return this.widthHistory.length === 0 ? 0 : median(this.widthHistory);
  }

  reset(): void {
    this.medianHistory = [];
    this.widthHistory = [];
    this.widthCandidates = [];
    this.stable = null;
    this.lastTimestampMs = null;
    this.nowMs = 0;
    this.rejectTimes = [];
    this._rejectedTotal = 0;
    this.lastRaw = null;
    this.lastRawDelta = null;
    this.slewStartMs = null;
    this.lastSampleMs = null;
  }

  /**
   * Feed one raw pose. Returns the filtered pose, or null when the pose is
   * lost or this frame failed the plausibility gate — a rejected frame must
   * NOT come back as the old pose with a fresh timestamp, because the detector
   * would read that as "motionless" and absorb a stale pose as the new
   * neutral. A width that stays implausible for `WIDTH_HOLD_MAX_MS` is a real
   * body-scale change: the reference is re-seated on it and the filter snaps
   * to the new pose.
   */
  push(landmarks: Landmark[] | null, timestampMs: number): Landmark[] | null {
    if (!landmarks || landmarks.length === 0) {
      this.reset();
      return null;
    }
    this.nowMs = timestampMs;
    this.pruneRejects();

    // Sample-to-sample dt, not the gap since the last accepted frame: a burst
    // of glitches must stay over the limit instead of earning more time.
    const sinceMs = this.lastSampleMs === null ? 0 : timestampMs - this.lastSampleMs;
    this.lastSampleMs = timestampMs;
    const width = poseShoulderWidth(landmarks);
    const ref = this.shoulderWidthRef;
    const hasRef = this.widthHistory.length >= WIDTH_MIN_SAMPLES && ref > 0;
    let reseat = false;

    if (width > 0 && hasRef && Math.abs(width - ref) > ref * WIDTH_TOLERANCE) {
      this.widthCandidates.push({ width, ts: timestampMs });
      if (this.widthCandidates.length > WIDTH_WINDOW) this.widthCandidates.shift();
      const heldMs = timestampMs - this.widthCandidates[0].ts;
      if (heldMs < WIDTH_HOLD_MAX_MS) {
        this.countReject(timestampMs);
        return null;
      }
      reseat = true;
    } else {
      this.widthCandidates = [];
    }

    if (reseat) {
      const newWidth = median(this.widthCandidates.map((c) => c.width));
      // Fill the window with the new reference so the very next frame is
      // judged against it instead of sneaking in through the min-samples gap.
      this.widthHistory = new Array<number>(WIDTH_MIN_SAMPLES).fill(newWidth);
      this.widthCandidates = [];
      this.medianHistory = [];
      this.stable = null;
    } else if (width > 0) {
      this.widthHistory.push(width);
      if (this.widthHistory.length > WIDTH_WINDOW) this.widthHistory.shift();
    }

    // Slew-rate plausibility: the body cannot move faster than
    // `MAX_SLEW_SW_PER_S`, so a sample that jumps further than that relative
    // to the last good pose is a tracking glitch, not a gesture.
    if (this.stable !== null && this.stable.length === landmarks.length && width > 0) {
      if (sinceMs > 0) {
        const step = shoulderMotion(this.stable, landmarks);
        const speed = step / width / (sinceMs / 1000);
        if (speed > MAX_SLEW_SW_PER_S) {
          if (this.slewStartMs === null) this.slewStartMs = timestampMs;
          if (timestampMs - this.slewStartMs < SLEW_HOLD_MAX_MS) {
            // Hold the last good pose (this is a glitch, not a move): the
            // detector keeps a continuous sample stream, and a single-frame
            // teleport can never reach it.
            this.countReject(timestampMs);
            return this.stable;
          }
          // Sustained for the whole hold window: it is a real (very fast) move.
          this.slewStartMs = null;
          this.medianHistory = [];
          this.lastRaw = null;
          this.lastRawDelta = null;
          this.stable = landmarks;
          this.lastTimestampMs = timestampMs;
          return this.stable;
        }
        this.slewStartMs = null;
      }
    }

    this.medianHistory.push(landmarks);
    if (this.medianHistory.length > MEDIAN_WINDOW) this.medianHistory.shift();

    // Sustained fast motion (a jump, a sidestep) skips the median delay.
    const delta = this.lastRaw ? shoulderDelta(this.lastRaw, landmarks) : null;
    const bypass = delta !== null && isSustainedMotion(this.lastRawDelta, delta);
    this.lastRaw = landmarks;
    this.lastRawDelta = delta;

    const target = bypass ? landmarks : medianLandmarks(this.medianHistory);
    const previous = this.stable;

    if (previous === null || previous.length !== target.length) {
      this.stable = target;
      this.lastTimestampMs = timestampMs;
      return this.stable;
    }

    const elapsed =
      this.lastTimestampMs === null ? SMOOTH_MAX_DT_MS : timestampMs - this.lastTimestampMs;
    const dt = Math.min(Math.max(elapsed, 0), SMOOTH_MAX_DT_MS);
    const tau = smoothTauMs(shoulderMotion(previous, target));
    const alpha = 1 - Math.exp(-dt / tau);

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
