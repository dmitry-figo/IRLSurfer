import { describe, it, expect } from 'vitest';
import { LandmarkSmoother } from '../src/landmarkFilter';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

/**
 * Responsiveness of the CV channel at the real 14 Hz inference rate.
 *
 * The pipeline used to add ~150 ms of its own latency on top of inference
 * (median window + fixed 80 ms EMA) and swallowed ~15 % of a jump's amplitude,
 * so a natural 200-300 ms jump felt laggy and soft jumps never fired at all.
 * These tests pin the delay budget: a real gesture must be reported within
 * ~200-250 ms of its onset.
 */

const STEP = 1 / 14;

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rawPose(x = 0.5, y = 0.4, sw = 0.3, jx = 0, jy = 0): Landmark[] {
  const lm: Landmark[] = [];
  for (let i = 0; i < 33; i++) {
    lm.push({ x, y: y + 0.3, z: 0, visibility: 0.1 });
  }
  lm[11] = { x: x + sw / 2 + jx, y: y + jy, z: 0, visibility: 1 };
  lm[12] = { x: x - sw / 2 + jx, y: y + jy, z: 0, visibility: 1 };
  lm[23] = { x: x + sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[24] = { x: x - sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[15] = { x: x + 0.25, y: y + 0.15, z: 0, visibility: 1 };
  lm[16] = { x: x - 0.25, y: y + 0.15, z: 0, visibility: 1 };
  return lm;
}

interface Hit {
  ev: GestureEvent;
  /** Milliseconds from the movement onset to the reported event. */
  delayMs: number;
}

class Rig {
  private readonly smoother = new LandmarkSmoother();
  private readonly detector = new GestureDetector();
  private t = 0;
  readonly hits: Hit[] = [];

  constructor() {
    for (let i = 0; i < Math.ceil(2.4 / STEP); i++) this.push(0, 0, 0, 0);
    expect(this.detector.state).toBe(DetectorState.ACTIVE);
  }

  push(dx = 0, dy = 0, jx = 0, jy = 0, onset = -1): void {
    const raw = rawPose(0.5 - dx, 0.4 - dy, 0.3, jx, jy);
    const out = this.smoother.push(raw, this.t * 1000);
    const ts = this.t;
    this.t += STEP;
    if (!out) return;
    const frame = Frame.fromMediaPipe(out, ts);
    for (const ev of this.detector.processFrame(frame)) {
      this.hits.push({ ev, delayMs: onset < 0 ? 0 : Math.round((ts - onset) * 1000) });
    }
  }

  /** Run one gesture: ramp to `amp` in `durMs`, hold 2 samples, ramp back. */
  gesture(axis: 'x' | 'y', durMs: number, amp: number): Hit[] {
    const rise = Math.max(1, Math.round(durMs / 1000 / STEP));
    const profile: number[] = [];
    for (let i = 1; i <= rise; i++) profile.push(i / rise);
    profile.push(1, 1);
    for (let i = rise; i >= 1; i--) profile.push(i / rise);
    for (let i = 0; i < 21; i++) profile.push(0);
    const onset = this.t;
    this.hits.length = 0;
    for (const u of profile) {
      if (axis === 'y') this.push(0, u * amp, 0, 0, onset);
      else this.push(u * amp, 0, 0, 0, onset);
    }
    return this.hits;
  }
}

describe('responsiveness: jump / duck latency', () => {
  it('reports a 250 ms jump (0.10 = 0.33 shoulder widths) within 250 ms', () => {
    const rig = new Rig();
    const hits = rig.gesture('y', 250, 0.1).filter((h) => h.ev === GestureEvent.JUMP);
    expect(hits).toHaveLength(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(250);
  });

  it('reports a fast 150 ms jump within 150 ms', () => {
    const rig = new Rig();
    const hits = rig.gesture('y', 150, 0.12).filter((h) => h.ev === GestureEvent.JUMP);
    expect(hits).toHaveLength(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(150);
  });

  it('reports a soft jump (0.08 = 0.27 shoulder widths) instead of dropping it', () => {
    const rig = new Rig();
    const hits = rig.gesture('y', 250, 0.08).filter((h) => h.ev === GestureEvent.JUMP);
    expect(hits).toHaveLength(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(280);
  });

  it('reports a 250 ms duck once, within 250 ms', () => {
    const rig = new Rig();
    const hits = rig.gesture('y', 250, -0.1).filter((h) => h.ev === GestureEvent.DUCK);
    expect(hits).toHaveLength(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(250);
  });
});

describe('responsiveness: lane step latency', () => {
  it('reports a 200 ms sidestep (0.22 = 0.73 shoulder widths) within 200 ms', () => {
    const rig = new Rig();
    const hits = rig.gesture('x', 200, 0.22).filter((h) => h.ev === GestureEvent.LANE_RIGHT);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(200);
  });

  it('reports a 300 ms sidestep within 260 ms', () => {
    const rig = new Rig();
    const hits = rig.gesture('x', 300, 0.26).filter((h) => h.ev === GestureEvent.LANE_RIGHT);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0].delayMs).toBeLessThanOrEqual(260);
  });
});

describe('responsiveness must not cost noise immunity', () => {
  it('ignores a single-frame teleport of one shoulder width', () => {
    const rig = new Rig();
    rig.hits.length = 0;
    // one sample 0.3 to the side (1 shoulder width), immediately back
    rig.push(0.3, 0);
    rig.push(0, 0);
    rig.push(0, 0);
    expect(rig.hits).toEqual([]);
  });

  it('ignores a spike that immediately reverses direction', () => {
    const rig = new Rig();
    rig.hits.length = 0;
    rig.push(0, 0.09);
    rig.push(0, -0.09);
    rig.push(0, 0);
    rig.push(0, 0);
    expect(rig.hits).toEqual([]);
  });

  it('keeps quiet under heavier landmark jitter (±0.02 of the frame)', () => {
    const rig = new Rig();
    rig.hits.length = 0;
    const rand = makeRng(2024);
    for (let i = 0; i < Math.round(10 / STEP); i++) {
      rig.push(0, 0, (rand() - 0.5) * 0.04, (rand() - 0.5) * 0.04);
    }
    expect(rig.hits).toEqual([]);
  });
});
