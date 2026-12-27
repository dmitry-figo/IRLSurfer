import { describe, it, expect } from 'vitest';
import {
  LandmarkSmoother,
  MEDIAN_WINDOW,
  WIDTH_TOLERANCE,
} from '../src/landmarkFilter';
import type { Landmark } from '../src/landmarks';

const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;

/** Synthetic pose: 33 landmarks, shoulders at (x ± sw/2, y). */
function pose(x = 0.5, y = 0.4, sw = 0.3): Landmark[] {
  const lm: Landmark[] = [];
  for (let i = 0; i < 33; i++) {
    lm.push({ x: 0.5, y: 0.6, z: 0, visibility: 1 });
  }
  lm[LEFT_SHOULDER] = { x: x + sw / 2, y, z: 0, visibility: 1 };
  lm[RIGHT_SHOULDER] = { x: x - sw / 2, y, z: 0, visibility: 1 };
  return lm;
}

function shoulderY(p: Landmark[]): number {
  return (p[LEFT_SHOULDER].y + p[RIGHT_SHOULDER].y) / 2;
}

function shoulderWidth(p: Landmark[]): number {
  return Math.hypot(
    p[LEFT_SHOULDER].x - p[RIGHT_SHOULDER].x,
    p[LEFT_SHOULDER].y - p[RIGHT_SHOULDER].y,
  );
}

const STEP_MS = 70;

describe('LandmarkSmoother', () => {
  it('passes the first pose straight through', () => {
    const s = new LandmarkSmoother();
    const out = s.push(pose(0.5, 0.4, 0.3), 0);
    expect(out).not.toBeNull();
    expect(shoulderY(out!)).toBeCloseTo(0.4, 6);
    expect(shoulderWidth(out!)).toBeCloseTo(0.3, 6);
    expect(s.rejected).toBe(0);
  });

  it('rejects a single-frame teleport', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 5; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    // one frame with the shoulders 0.3 up (a model glitch, not a human jump)
    const glitch = s.push(pose(0.5, 0.1, 0.3), ts);
    ts += STEP_MS;
    expect(Math.abs(shoulderY(glitch!) - 0.4)).toBeLessThan(0.05);
    // ...and the next normal frame is unaffected
    const back = s.push(pose(0.5, 0.4, 0.3), ts);
    expect(Math.abs(shoulderY(back!) - 0.4)).toBeLessThan(0.05);
  });

  it('follows a sustained move within a few frames', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < MEDIAN_WINDOW + 2; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    let out: Landmark[] | null = null;
    for (let i = 0; i < 5; i++) {
      out = s.push(pose(0.5, 0.25, 0.3), ts);
      ts += STEP_MS;
    }
    expect(Math.abs(shoulderY(out!) - 0.25)).toBeLessThan(0.05);
  });

  it('holds the last plausible pose when the shoulder width collapses', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    let last: Landmark[] | null = null;
    for (let i = 0; i < 6; i++) {
      last = s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    const before = shoulderWidth(last!);
    // garbage frame: shoulders collapse to a third of their width
    const garbage = s.push(pose(0.5, 0.15, 0.09), ts);
    ts += STEP_MS;
    expect(s.rejected).toBe(1);
    expect(shoulderWidth(garbage!)).toBeCloseTo(before, 6);
    expect(shoulderY(garbage!)).toBeCloseTo(0.4, 2);

    // a burst of garbage must not poison the width reference
    for (let i = 0; i < 6; i++) {
      s.push(pose(0.5, 0.15, 0.09), ts);
      ts += STEP_MS;
    }
    const good = s.push(pose(0.5, 0.4, 0.3), ts);
    expect(shoulderWidth(good!)).toBeCloseTo(0.3, 2);
  });

  it('accepts a gradual zoom instead of fighting it', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 5; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    // walking towards the camera: +2% per frame, well inside the tolerance
    for (let i = 1; i <= 20; i++) {
      s.push(pose(0.5, 0.4, 0.3 + i * 0.006), ts);
      ts += STEP_MS;
    }
    expect(s.rejected).toBe(0);
    expect(WIDTH_TOLERANCE).toBeGreaterThan(0.2);
  });

  it('resets cleanly on null input', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 4; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    expect(s.push(null, ts)).toBeNull();
    s.push(pose(0.5, 0.2, 0.09), ts + STEP_MS);
    // after a reset there is no reference yet, so nothing is rejected
    expect(s.rejected).toBe(0);
    expect(shoulderY(s.push(pose(0.5, 0.2, 0.09), ts + 2 * STEP_MS)!)).toBeCloseTo(
      0.2,
      6,
    );
  });
});
