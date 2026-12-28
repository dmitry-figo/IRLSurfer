import { describe, it, expect } from 'vitest';
import { LandmarkSmoother } from '../src/landmarkFilter';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { DEFAULT_GESTURE_CONFIG, GAMEPLAY_GESTURE_CONFIG } from '../src/config';
import { Frame, Landmark } from '../src/landmarks';

const STEP = 1 / 14;

function rawPose(y: number, sw = 0.3): Landmark[] {
  const lm: Landmark[] = [];
  for (let i = 0; i < 33; i++) lm.push({ x: 0.5, y: y + 0.3, z: 0, visibility: 0.1 });
  lm[11] = { x: 0.5 + sw / 2, y, z: 0, visibility: 1 };
  lm[12] = { x: 0.5 - sw / 2, y, z: 0, visibility: 1 };
  lm[23] = { x: 0.5 + sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[24] = { x: 0.5 - sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[15] = { x: 0.75, y: y + 0.15, z: 0, visibility: 1 };
  lm[16] = { x: 0.25, y: y + 0.15, z: 0, visibility: 1 };
  return lm;
}

const BASE_Y = 0.4;
const yForDy = (dy: number): number => BASE_Y - dy * 0.3;

/** Feed a leap of `peak` shoulder widths (14 Hz) and return the events. */
function leap(peak: number, config?: Partial<typeof DEFAULT_GESTURE_CONFIG>): string[] {
  const smoother = new LandmarkSmoother();
  const det = new GestureDetector(config);
  const events: string[] = [];
  let t = 0;
  const push = (dy: number): void => {
    const out = smoother.push(rawPose(yForDy(dy)), t * 1000);
    const frame = Frame.fromMediaPipe(out ?? rawPose(yForDy(dy)), t);
    t += STEP;
    if (det.state === DetectorState.CALIBRATING) {
      det.processFrame(frame);
      return;
    }
    for (const e of det.processFrame(frame)) events.push(e);
  };
  while (t < 2.6) push(0);
  for (let i = 0; i < 5; i++) push(0);
  // upward leap: stand, then rise in two frames, hold, come back down
  push(peak * 0.5);
  push(peak);
  push(peak);
  push(peak);
  push(peak * 0.5);
  for (let i = 0; i < 8; i++) push(0);
  return events;
}

describe('web gameplay tuning: cheaper jump', () => {
  it('lowers the jump thresholds relative to the shared reference config', () => {
    expect(GAMEPLAY_GESTURE_CONFIG.jump_dy_thresh).toBeLessThan(
      DEFAULT_GESTURE_CONFIG.jump_dy_thresh,
    );
    expect(GAMEPLAY_GESTURE_CONFIG.jump_vel_thresh).toBeLessThan(
      DEFAULT_GESTURE_CONFIG.jump_vel_thresh,
    );
    // the shared reference config (Python parity) must be untouched
    expect(DEFAULT_GESTURE_CONFIG.jump_dy_thresh).toBe(0.22);
    expect(DEFAULT_GESTURE_CONFIG.jump_vel_thresh).toBe(0.6);
  });

  it('a small 0.17 sw leap is a JUMP in the game but not in the reference detector', () => {
    expect(leap(0.17, GAMEPLAY_GESTURE_CONFIG)).toContain(GestureEvent.JUMP);
    expect(leap(0.17)).not.toContain(GestureEvent.JUMP);
  });

  it('still ignores a 0.08 sw wobble', () => {
    expect(leap(0.08, GAMEPLAY_GESTURE_CONFIG)).not.toContain(GestureEvent.JUMP);
  });

  it('a real 0.25 sw jump still fires with the gameplay config', () => {
    expect(leap(0.25, GAMEPLAY_GESTURE_CONFIG)).toContain(GestureEvent.JUMP);
  });
});

describe('web gameplay tuning: noise safety', () => {
  it('a single-frame spike at 0.20 sw is still rejected (two-frame confirmation)', () => {
    const smoother = new LandmarkSmoother();
    const det = new GestureDetector(GAMEPLAY_GESTURE_CONFIG);
    const events: string[] = [];
    let t = 0;
    const push = (dy: number): void => {
      const out = smoother.push(rawPose(yForDy(dy)), t * 1000);
      const frame = Frame.fromMediaPipe(out ?? rawPose(yForDy(dy)), t);
      t += STEP;
      if (det.state === DetectorState.CALIBRATING) {
        det.processFrame(frame);
        return;
      }
      for (const e of det.processFrame(frame)) events.push(e);
    };
    while (t < 2.6) push(0);
    for (let i = 0; i < 5; i++) push(0);
    // one noisy frame, then back to standing
    push(0.2);
    for (let i = 0; i < 6; i++) push(0);
    expect(events).not.toContain(GestureEvent.JUMP);
  });
});
