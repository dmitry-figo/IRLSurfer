import { describe, it, expect } from 'vitest';
import {
  GestureDetector,
  DetectorState,
  DistanceStatus,
  GestureEvent,
} from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

/** Frame with mirrored-friendly symmetric torso, same geometry as detector.test.ts */
function frame(
  timestamp: number,
  centerX: number,
  centerY: number,
  shoulderWidth: number = 0.2,
): Frame {
  const halfSw = shoulderWidth / 2;
  const mk = (x: number, y: number): Landmark => ({ x, y, z: 0, visibility: 1 });
  return new Frame(
    timestamp,
    mk(centerX + halfSw, centerY - 0.1),
    mk(centerX - halfSw, centerY - 0.1),
    mk(centerX + halfSw, centerY + 0.1),
    mk(centerX - halfSw, centerY + 0.1),
    mk(centerX + 0.3, centerY + 0.2),
    mk(centerX - 0.3, centerY + 0.2),
    null,
  );
}

/** Calibrate a fresh detector at `fps` with a stationary person. Returns the next timestamp. */
function calibrated(fps: number): { det: GestureDetector; t: number } {
  const det = new GestureDetector();
  const step = 1 / fps;
  let t = 0;
  while (det.state !== DetectorState.ACTIVE && t < 5) {
    det.processFrame(frame(t, 0.5, 0.5));
    t += step;
  }
  expect(det.state).toBe(DetectorState.ACTIVE);
  expect(det.lastDistanceStatus).toBe(DistanceStatus.OPTIMAL);
  return { det, t: Math.round(t * 1000) / 1000 + step };
}

/** Vertical offset (in normalized Y units) for a jump / duck gesture starting at u = 0. */
function verticalOffset(u: number, amount: number): number {
  if (u < 0) return 0;
  if (u < 0.25) return amount * (u / 0.25);
  if (u < 0.45) return amount;
  if (u < 0.7) return amount * (1 - (u - 0.45) / 0.25);
  return 0;
}

function collectGesture(
  fps: number,
  phase: number,
  offset: (u: number) => number,
  duration = 1.0,
): GestureEvent[] {
  const { det, t } = calibrated(fps);
  const events: GestureEvent[] = [];
  const step = 1 / fps;
  const start = t + phase;
  let ts = t;
  // settle one second in the center lane before the gesture
  while (ts < start) {
    det.processFrame(frame(Math.round(ts * 1000) / 1000, 0.5, 0.5));
    ts += step;
  }
  for (let u = 0; u <= duration; u += step) {
    const tsFixed = Math.round((start + u) * 1000) / 1000;
    events.push(...det.processFrame(frame(tsFixed, 0.5, 0.5 + offset(u))));
  }
  return events;
}

describe('GestureDetector sampling-rate independence', () => {
  const RATES = [30, 24, 20, 15, 10, 8];

  it('fires JUMP at every sampling rate and phase', () => {
    for (const fps of RATES) {
      for (const phase of [0, 0.5 / fps]) {
        const ev = collectGesture(fps, phase, (u) => verticalOffset(u, -0.06));
        expect(ev, `fps=${fps} phase=${phase}`).toContain(GestureEvent.JUMP);
      }
    }
  });

  it('fires DUCK at every sampling rate and phase', () => {
    for (const fps of RATES) {
      for (const phase of [0, 0.5 / fps]) {
        const ev = collectGesture(fps, phase, (u) => verticalOffset(u, 0.06));
        expect(ev, `fps=${fps} phase=${phase}`).toContain(GestureEvent.DUCK);
      }
    }
  });

  it('fires the same lane event for a lateral step at 30, 15 and 10 fps', () => {
    for (const fps of [30, 15, 10]) {
      const { det, t } = calibrated(fps);
      const step = 1 / fps;
      const events: GestureEvent[] = [];
      // sidestep 0.25 of shoulder width... enough for dx >= 0.6 (0.6 * 0.2 = 0.12 in mirrored x)
      for (let u = 0; u <= 1.0; u += step) {
        const shift = Math.min(1, u / 0.25) * 0.15;
        events.push(
          ...det.processFrame(
            frame(Math.round((t + u) * 1000) / 1000, 0.5 - shift, 0.5),
          ),
        );
      }
      expect(events, `fps=${fps}`).toContain(GestureEvent.LANE_RIGHT);
    }
  });

  it('still fires JUMP when the sampling is irregular (jittered gaps 40-140 ms)', () => {
    const { det, t } = calibrated(30);
    const events: GestureEvent[] = [];
    const gaps = [0.04, 0.14, 0.04, 0.07, 0.12, 0.05, 0.1, 0.06, 0.11, 0.05];
    let u = 0;
    let i = 0;
    // settle
    for (let s = 0; s < 10; s++) det.processFrame(frame(t + s / 30, 0.5, 0.5));
    const start = t + 1.0;
    while (u <= 1.0) {
      const ts = Math.round((start + u) * 1000) / 1000;
      events.push(...det.processFrame(frame(ts, 0.5, 0.5 + verticalOffset(u, -0.06))));
      u += gaps[i % gaps.length];
      i++;
    }
    expect(events).toContain(GestureEvent.JUMP);
  });
});

describe('GestureDetector time-based recentering', () => {
  it('converges the baseline in the same wall-clock time at 30 and 15 fps', () => {
    const results: number[] = [];
    for (const fps of [30, 15]) {
      const { det, t } = calibrated(fps);
      const step = 1 / fps;
      // drift 3% off-center (dx = 0.03 / 0.2 = 0.15, below exit threshold) for 2 seconds
      for (let u = 0; u <= 2.0 + 1e-9; u += step) {
        det.processFrame(
          frame(Math.round((t + u) * 1000) / 1000, 0.53, 0.5),
        );
      }
      results.push(det.baseX);
    }
    // 30 fps: (1 - 0.05)^60 ~ 0.046 left; 15 fps with per-frame alpha: 0.215 left.
    expect(Math.abs(results[0] - results[1])).toBeLessThan(0.004);
    // and both must have moved most of the way toward the new center (0.47)
    expect(results[0]).toBeLessThan(0.476);
    expect(results[1]).toBeLessThan(0.476);
  });

  it('does not recenter instantly at tiny frame rates (dt is clamped)', () => {
    const { det, t } = calibrated(30);
    // one frame 0.5 s later, still off-center: baseline must drift only slightly
    det.processFrame(frame(Math.round((t + 0.5) * 1000) / 1000, 0.53, 0.5));
    expect(det.baseX).toBeGreaterThan(0.49);
  });
});
