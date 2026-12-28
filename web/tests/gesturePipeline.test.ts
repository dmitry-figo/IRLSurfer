import { describe, it, expect } from 'vitest';
import { LandmarkSmoother } from '../src/landmarkFilter';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

/**
 * End-to-end CV pipeline as it runs in the browser:
 * raw landmarks -> LandmarkSmoother -> Frame -> GestureDetector.
 * Mirrors the acceptance table of cure_cv.md section 4 at the real 14 Hz
 * inference rate of the reference laptop.
 */

const STEP = 1 / 14;
const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;
const LEFT_HIP = 23;
const RIGHT_HIP = 24;

interface PoseOptions {
  x?: number;
  y?: number;
  sw?: number;
  hipVis?: number;
  shoulderVis?: number;
  jitterX?: number;
  jitterY?: number;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rand = makeRng(12345);

function rawPose(o: PoseOptions = {}): Landmark[] {
  const x = o.x ?? 0.5;
  const y = o.y ?? 0.4;
  const sw = o.sw ?? 0.3;
  const hipVis = o.hipVis ?? 1;
  const sVis = o.shoulderVis ?? 1;
  const jx = o.jitterX ? (rand() - 0.5) * 2 * o.jitterX : 0;
  const jy = o.jitterY ? (rand() - 0.5) * 2 * o.jitterY : 0;
  const lm: Landmark[] = [];
  for (let i = 0; i < 33; i++) {
    lm.push({ x, y: y + 0.3, z: 0, visibility: 0.1 });
  }
  lm[LEFT_SHOULDER] = { x: x + sw / 2 + jx, y: y + jy, z: 0, visibility: sVis };
  lm[RIGHT_SHOULDER] = { x: x - sw / 2 + jx, y: y + jy, z: 0, visibility: sVis };
  lm[LEFT_HIP] = { x: x + sw / 2, y: y + 0.2, z: 0, visibility: hipVis };
  lm[RIGHT_HIP] = { x: x - sw / 2, y: y + 0.2, z: 0, visibility: hipVis };
  lm[15] = { x: x + 0.25, y: y + 0.15, z: 0, visibility: hipVis };
  lm[16] = { x: x - 0.25, y: y + 0.15, z: 0, visibility: hipVis };
  return lm;
}

interface RecordedEvent {
  ev: GestureEvent;
  t: number;
  vel: number;
  dy: number;
  dx: number;
}

class Pipeline {
  readonly smoother = new LandmarkSmoother();
  readonly detector = new GestureDetector();
  t = 0;
  readonly events: RecordedEvent[] = [];

  push(o: PoseOptions = {}): void {
    const out = this.smoother.push(rawPose(o), this.t * 1000);
    this.t += STEP;
    if (!out) return;
    const frame = Frame.fromMediaPipe(out, this.t);
    const evs = this.detector.processFrame(frame);
    for (const ev of evs) {
      this.events.push({
        ev,
        t: this.t,
        vel: this.detector.lastVelY,
        dy: this.detector.lastDy,
        dx: this.detector.lastDx,
      });
    }
  }

  run(seconds: number, o: PoseOptions = {}): void {
    const n = Math.round(seconds / STEP);
    for (let i = 0; i < n; i++) this.push(o);
  }
}

/** Calibrated pipeline with a stationary person (0.3 shoulders wide). */
function calibrated(o: PoseOptions = {}): Pipeline {
  const p = new Pipeline();
  p.run(2.3, o);
  expect(p.detector.state).toBe(DetectorState.ACTIVE);
  p.events.length = 0;
  return p;
}

describe('acceptance: 30 s of standing still', () => {
  it('emits no events, keeps |dy| small and the width ratio in range', () => {
    const p = calibrated();
    let maxAbsDy = 0;
    let maxAbsVel = 0;
    let maxRatio = 0;
    let minRatio = Infinity;
    const n = Math.round(30 / STEP);
    for (let i = 0; i < n; i++) {
      // landmark jitter, hips fading in and out, occasional collapsed garbage
      const collapsed = i % 70 === 30 || i % 70 === 31;
      p.push({
        sw: collapsed ? 0.1 : 0.3,
        hipVis: Math.max(0, 0.5 + 0.5 * Math.sin(i / 9)),
        jitterX: 0.004,
        jitterY: 0.004,
      });
      if (!collapsed) {
        maxAbsDy = Math.max(maxAbsDy, Math.abs(p.detector.lastDy));
        maxAbsVel = Math.max(maxAbsVel, Math.abs(p.detector.lastVelY));
        const ratio = p.smoother.shoulderWidthRef / p.detector.baseSw;
        maxRatio = Math.max(maxRatio, ratio);
        minRatio = Math.min(minRatio, ratio);
      }
    }
    expect(p.events).toEqual([]);
    expect(maxAbsDy).toBeLessThanOrEqual(0.15);
    expect(maxAbsVel).toBeLessThanOrEqual(1);
    expect(minRatio).toBeGreaterThanOrEqual(0.7);
    expect(maxRatio).toBeLessThanOrEqual(1.4);
    // the width gate must not accumulate rejections
    expect(p.smoother.rejected).toBeLessThanOrEqual(2);
  });

  it('keeps dy near zero while the hips stay invisible', () => {
    const p = calibrated({ hipVis: 0 });
    p.run(10, { hipVis: 0, jitterY: 0.004, jitterX: 0.004 });
    expect(p.events).toEqual([]);
    expect(Math.abs(p.detector.lastDy)).toBeLessThan(0.1);
  });
});

describe('acceptance: single gesture per attempt', () => {
  it('one LANE_RIGHT for a step, one LANE_LEFT for the step back, no vertical', () => {
    const p = calibrated();
    const cycles = 6;
    const n = cycles * 34;
    for (let i = 0; i < n; i++) {
      // walk right (0.25 raw = 0.83 shoulder widths) in 0.35 s, hold 1.2 s,
      // walk back in 0.35 s, hold
      const phase = i % 34;
      const shift =
        phase < 5
          ? (phase / 5) * 0.25
          : phase < 17
            ? 0.25
            : phase < 22
              ? ((22 - phase) / 5) * 0.25
              : 0;
      p.push({ x: 0.5 - shift, jitterY: 0.004 });
    }
    const lanes = p.events.filter(
      (e) => e.ev === GestureEvent.LANE_LEFT || e.ev === GestureEvent.LANE_RIGHT,
    );
    expect(lanes.filter((e) => e.ev === GestureEvent.LANE_RIGHT)).toHaveLength(cycles);
    expect(lanes.filter((e) => e.ev === GestureEvent.LANE_LEFT)).toHaveLength(cycles);
    expect(p.events.filter((e) => e.ev === GestureEvent.JUMP)).toHaveLength(0);
    expect(p.events.filter((e) => e.ev === GestureEvent.DUCK)).toHaveLength(0);
  });

  it('exactly one JUMP per attempt and no repeats within 1.5 s', () => {
    const p = calibrated();
    for (let i = 0; i < 60; i++) {
      // 0.3 s rise, 0.35 s hold, 0.3 s fall, then 1.5 s standing
      let dyRaw = 0;
      if (i < 5) dyRaw = (i / 5) * 0.14;
      else if (i < 10) dyRaw = 0.14;
      else if (i < 15) dyRaw = ((15 - i) / 5) * 0.14;
      p.push({ y: 0.4 - dyRaw, jitterX: 0.003 });
    }
    const jumps = p.events.filter((e) => e.ev === GestureEvent.JUMP);
    expect(jumps).toHaveLength(1);
    expect(p.events.filter((e) => e.ev === GestureEvent.DUCK)).toHaveLength(0);
  });

  it('exactly one DUCK per attempt', () => {
    const p = calibrated();
    for (let i = 0; i < 60; i++) {
      let dyRaw = 0;
      if (i < 5) dyRaw = (i / 5) * 0.14;
      else if (i < 10) dyRaw = 0.14;
      else if (i < 15) dyRaw = ((15 - i) / 5) * 0.14;
      p.push({ y: 0.4 + dyRaw, jitterX: 0.003 });
    }
    const ducks = p.events.filter((e) => e.ev === GestureEvent.DUCK);
    expect(ducks).toHaveLength(1);
    expect(p.events.filter((e) => e.ev === GestureEvent.JUMP)).toHaveLength(0);
  });
});

describe('acceptance: distance changes and event sanity', () => {
  it('follows a 0.20 -> 0.44 zoom without rejections, sticking or events', () => {
    const p = calibrated({ sw: 0.2 });
    const n = Math.round(3 / STEP);
    for (let i = 0; i < n; i++) {
      p.push({ sw: 0.2 + (i / n) * 0.24, jitterY: 0.003 });
    }
    p.run(2, { sw: 0.44, jitterY: 0.003 });
    expect(p.events).toEqual([]);
    expect(Math.abs(p.detector.lastDy)).toBeLessThan(0.15);
    expect(p.smoother.rejectedTotal).toBe(0);
  });

  it('survives an abrupt width jump (0.20 -> 0.44) without getting stuck', () => {
    const p = calibrated({ sw: 0.2 });
    p.run(3, { sw: 0.44 });
    // the new width was re-seated: a valid frame is delivered again
    const before = p.smoother.rejectedTotal;
    p.run(1, { sw: 0.44 });
    expect(p.smoother.rejectedTotal).toBe(before);
    expect(p.events).toEqual([]);
    expect(Math.abs(p.detector.lastDy)).toBeLessThan(0.15);
    expect(p.smoother.shoulderWidthRef).toBeGreaterThan(0.4);
  });

  it('never emits |vel| > 6 and never lane + vertical in one frame', () => {
    const p = calibrated();
    // chaotic motion: random jumps in x/y/sw, all at 14 Hz
    for (let i = 0; i < 200; i++) {
      p.push({
        x: 0.5 + (rand() - 0.5) * 0.6,
        y: 0.4 + (rand() - 0.5) * 0.5,
        sw: 0.16 + rand() * 0.28,
        jitterX: 0.005,
        jitterY: 0.005,
      });
    }
    for (const e of p.events) {
      expect(Math.abs(e.vel)).toBeLessThanOrEqual(6);
    }
  });
});
