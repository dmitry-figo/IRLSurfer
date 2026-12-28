import { describe, it, expect } from 'vitest';
import {
  LandmarkSmoother,
  MEDIAN_WINDOW,
  WIDTH_TOLERANCE,
  WIDTH_HOLD_MAX_MS,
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

  it('skips a collapsed frame instead of replaying a stale pose', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 6; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    // garbage frame: shoulders collapse to a third of their width.
    // The filter must not hand out the old pose with a fresh timestamp —
    // the detector would read that as "motionless" and absorb it.
    const garbage = s.push(pose(0.5, 0.15, 0.09), ts);
    ts += STEP_MS;
    expect(garbage).toBeNull();
    expect(s.rejected).toBe(1);
    // ...and a short burst must not poison the width reference
    for (let i = 0; i < 3; i++) {
      expect(s.push(pose(0.5, 0.15, 0.09), ts)).toBeNull();
      ts += STEP_MS;
    }
    const good = s.push(pose(0.5, 0.4, 0.3), ts);
    expect(good).not.toBeNull();
    expect(shoulderWidth(good!)).toBeCloseTo(0.3, 2);
    expect(shoulderY(good!)).toBeCloseTo(0.4, 2);
  });

  it('re-seats the width reference when a new width persists (narrow -> normal)', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 6; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    // person steps away: 0.14 is >45% off the 0.30 reference. It must not be
    // rejected forever — after the hold limit it becomes the new reference.
    let accepted: Landmark[] | null = null;
    let rejections = 0;
    for (let i = 0; i < 12 && accepted === null; i++) {
      accepted = s.push(pose(0.5, 0.4, 0.14), ts);
      if (accepted === null) rejections++;
      ts += STEP_MS;
    }
    expect(accepted).not.toBeNull();
    expect(shoulderWidth(accepted!)).toBeCloseTo(0.14, 2);
    expect(rejections * STEP_MS).toBeLessThanOrEqual(WIDTH_HOLD_MAX_MS + STEP_MS);

    // ...and walking back to 0.45 is followed the same way, without sticking
    let back: Landmark[] | null = null;
    for (let i = 0; i < 12 && back === null; i++) {
      back = s.push(pose(0.5, 0.4, 0.45), ts);
      ts += STEP_MS;
    }
    expect(back).not.toBeNull();
    expect(shoulderWidth(back!)).toBeCloseTo(0.45, 2);
  });

  it('does not let a long hold carry a displacement over into a jump', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 6; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    // narrow garbage for longer than the hold limit, then normal width again
    let out: Landmark[] | null = null;
    for (let i = 0; i < 20; i++) {
      out = s.push(pose(0.5, 0.15, 0.09), ts);
      ts += STEP_MS;
    }
    expect(out).not.toBeNull();
    expect(shoulderWidth(out!)).toBeCloseTo(0.09, 2);
    // the reference is now 0.09: the very next normal frame is accepted only
    // after its own hold, and it must snap to the real position, not lag.
    let good: Landmark[] | null = null;
    for (let i = 0; i < 12 && good === null; i++) {
      good = s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    expect(good).not.toBeNull();
    expect(shoulderY(good!)).toBeCloseTo(0.4, 1);
  });

  it('reports rejections per window, not as a cumulative counter', () => {
    const s = new LandmarkSmoother();
    let ts = 0;
    for (let i = 0; i < 6; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    for (let i = 0; i < 5; i++) {
      s.push(pose(0.5, 0.4, 0.1), ts);
      ts += STEP_MS;
    }
    expect(s.rejected).toBe(5);
    // two seconds later the window is empty again
    for (let i = 0; i < 5; i++) {
      s.push(pose(0.5, 0.4, 0.3), ts);
      ts += STEP_MS;
    }
    ts += 2000;
    s.push(pose(0.5, 0.4, 0.3), ts);
    expect(s.rejected).toBe(0);
    expect(s.rejectedTotal).toBe(5);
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
