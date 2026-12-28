import { describe, it, expect } from 'vitest';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

interface BodyOptions {
  x?: number;
  y?: number;
  sw?: number;
}

function bone(x: number, y: number, vis = 1.0): Landmark {
  return { x, y, z: 0, visibility: vis };
}

function bodyFrame(t: number, o: BodyOptions = {}): Frame {
  const x = o.x ?? 0.5;
  const y = o.y ?? 0.4;
  const sw = o.sw ?? 0.3;
  return new Frame(
    t,
    bone(x + sw / 2, y),
    bone(x - sw / 2, y),
    bone(x + sw / 2, y + 0.2),
    bone(x - sw / 2, y + 0.2),
    bone(x + 0.25, y + 0.15),
    bone(x - 0.25, y + 0.15),
  );
}

const STEP = 1 / 14;

function calibrate(detector: GestureDetector, opts: BodyOptions = {}): number {
  let t = 0;
  for (let i = 0; i < Math.ceil(2.3 / STEP); i++) {
    detector.processFrame(bodyFrame(t, opts));
    t += STEP;
  }
  expect(detector.state).toBe(DetectorState.ACTIVE);
  return t;
}

describe('normalized displacement bounds', () => {
  it('does not blow up |dy| or |vel| when the live width is tiny', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector, { sw: 0.2 });
    let maxDy = 0;
    let maxVel = 0;
    // live shoulders collapse to 0.14 while the body is 0.5 raw above the
    // baseline: without a clamp this normalizes to 3.6 shoulder widths.
    for (let i = 0; i < 20; i++) {
      detector.processFrame(bodyFrame(t, { sw: 0.14, y: 0.4 - 0.5 }));
      maxDy = Math.max(maxDy, Math.abs(detector.lastDy));
      maxVel = Math.max(maxVel, Math.abs(detector.lastVelY));
      t += STEP;
    }
    expect(maxDy).toBeLessThanOrEqual(2.5 + 1e-6);
    expect(maxVel).toBeLessThanOrEqual(6 + 1e-6);
  });
});

describe('anti-sticking with jitter', () => {
  it('absorbs a held posture offset despite velocity jitter up to ~0.5', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    const events: GestureEvent[] = [];
    // person stands 0.10 raw higher than calibration and wobbles +/-0.01 raw
    // (normalized velocity spikes ~0.5 shoulder widths/s at 14 Hz)
    for (let i = 0; i < 40; i++) {
      const noise = i % 2 === 0 ? 0.01 : -0.01;
      events.push(
        ...detector.processFrame(bodyFrame(t, { y: 0.4 - 0.1 + noise })),
      );
      t += STEP;
    }
    expect(events.filter((e) => e === GestureEvent.JUMP).length).toBeLessThanOrEqual(1);
    expect(events).not.toContain(GestureEvent.DUCK);
    // the offset was absorbed as the new neutral pose instead of sticking
    expect(Math.abs(detector.lastDy)).toBeLessThan(0.12);
  });

  it('measures stillness in shoulder widths, not raw frame units', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector, { sw: 0.44 });
    const events: GestureEvent[] = [];
    // wide shoulders + raw jitter: raw body velocity is ~0.3/s (old raw-unit
    // threshold 0.3 read it as motion) but only 0.7 shoulder widths/s.
    for (let i = 0; i < 40; i++) {
      const noise = i % 2 === 0 ? 0.02 : -0.02;
      events.push(
        ...detector.processFrame(bodyFrame(t, { sw: 0.44, y: 0.4 - 0.12 + noise })),
      );
      t += STEP;
    }
    expect(events.filter((e) => e === GestureEvent.JUMP).length).toBeLessThanOrEqual(1);
    expect(Math.abs(detector.lastDy)).toBeLessThan(0.12);
  });

  it('does not treat a long frame gap (skipped frames) as stillness', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    detector.processFrame(bodyFrame(t, { y: 0.4 - 0.1 }));
    t += STEP;
    // 0.45 s of rejected frames: the pose tracker skipped them, the detector
    // sees one frame with a large dt. That must not absorb the offset.
    detector.processFrame(bodyFrame(t + 0.45, { y: 0.4 - 0.1 }));
    expect(Math.abs(detector.lastDy)).toBeGreaterThan(0.25);
  });
});

describe('event deduplication per frame', () => {
  it('does not emit JUMP in the same frame as a lane event', () => {
    const detector = new GestureDetector();
    const t = calibrate(detector);
    // one frame with both a lane step (dx = 0.83) and a strong rise (dy = 0.4)
    const events = detector.processFrame(
      bodyFrame(t, { x: 0.5 - 0.25, y: 0.4 - 0.12 }),
    );
    expect(events).toContain(GestureEvent.LANE_RIGHT);
    expect(events).not.toContain(GestureEvent.JUMP);
  });
});
