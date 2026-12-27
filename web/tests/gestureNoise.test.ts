import { describe, it, expect } from 'vitest';
import {
  GestureDetector,
  DetectorState,
  GestureEvent,
} from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

interface BodyOptions {
  /** Torso center X (shoulders are centered on it). */
  x?: number;
  /** Shoulder line Y. */
  y?: number;
  /** Shoulder width. */
  sw?: number;
  /** Hip offset below the shoulder line. */
  hipDy?: number;
  hipVis?: number;
  shoulderVis?: number;
}

function bone(x: number, y: number, vis: number): Landmark {
  return { x, y, z: 0, visibility: vis };
}

/** Realistic frame: shoulders always crisp, hips may fade out entirely. */
function bodyFrame(t: number, o: BodyOptions = {}): Frame {
  const x = o.x ?? 0.5;
  const y = o.y ?? 0.4;
  const sw = o.sw ?? 0.3;
  const hipDy = o.hipDy ?? 0.2;
  const hipVis = o.hipVis ?? 1.0;
  const sVis = o.shoulderVis ?? 1.0;
  return new Frame(
    t,
    bone(x + sw / 2, y, sVis),
    bone(x - sw / 2, y, sVis),
    bone(x + sw / 2, y + hipDy, hipVis),
    bone(x - sw / 2, y + hipDy, hipVis),
    bone(x + 0.25, y + 0.15, 1.0),
    bone(x - 0.25, y + 0.15, 1.0),
  );
}

/** Real worker inference rate on the reference laptop (pose ~70 ms). */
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

describe('gesture geometry is anchored on the shoulders', () => {
  it('keeps dy still when the hips fade out', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    const events: GestureEvent[] = [];
    for (let i = 0; i < 30; i++) {
      const hipVis = Math.max(0, 0.8 - i * 0.04);
      events.push(...detector.processFrame(bodyFrame(t, { hipVis })));
      t += STEP;
    }
    expect(Math.abs(detector.lastDy)).toBeLessThan(0.1);
    expect(events).not.toContain(GestureEvent.JUMP);
    expect(events).not.toContain(GestureEvent.DUCK);
  });

  it('does not fire vertical gestures while stepping sideways', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    const events: GestureEvent[] = [];
    for (let i = 0; i < 12; i++) {
      const x = 0.5 - Math.min(0.3, i * 0.05);
      events.push(
        ...detector.processFrame(
          bodyFrame(t, {
            x,
            sw: 0.3 + (i % 2 === 0 ? 0.06 : 0),
            hipVis: Math.max(0, 0.7 - i * 0.08),
          }),
        ),
      );
      t += STEP;
    }
    expect(events).toContain(GestureEvent.LANE_RIGHT);
    expect(events).not.toContain(GestureEvent.JUMP);
    expect(events).not.toContain(GestureEvent.DUCK);
  });

  it('triggers JUMP on a strong shoulder rise at the worker frame rate', () => {
    const detector = new GestureDetector();
    const t = calibrate(detector);
    const events = detector.processFrame(bodyFrame(t, { y: 0.4 - 0.12 }));
    expect(events).toContain(GestureEvent.JUMP);
  });
});

describe('single-frame noise rejection', () => {
  it('rejects a single-frame vertical spike but accepts a strong jump', () => {
    const detector = new GestureDetector();
    const t = calibrate(detector);

    // 0.075 raw rises to dy = 0.25: above the 0.22 threshold, but a lone frame
    const spike = detector.processFrame(bodyFrame(t, { y: 0.4 - 0.075 }));
    expect(spike).not.toContain(GestureEvent.JUMP);

    // ...and the person is right back: no residue, no counter-gesture
    const back = detector.processFrame(bodyFrame(t + STEP, { y: 0.4 }));
    expect(back).not.toContain(GestureEvent.JUMP);
    expect(back).not.toContain(GestureEvent.DUCK);

    // a real jump is a strong displacement and fires on the very first frame
    const real = detector.processFrame(bodyFrame(t + 2 * STEP, { y: 0.4 - 0.12 }));
    expect(real).toContain(GestureEvent.JUMP);
  });

  it('fires a moderate jump on the second consecutive frame', () => {
    const detector = new GestureDetector();
    const t = calibrate(detector);

    const first = detector.processFrame(bodyFrame(t, { y: 0.4 - 0.075 }));
    expect(first).not.toContain(GestureEvent.JUMP);

    // the displacement holds: now it is confirmed
    const second = detector.processFrame(bodyFrame(t + STEP, { y: 0.4 - 0.078 }));
    expect(second).toContain(GestureEvent.JUMP);
  });

  it('rejects a single-frame upward wobble as a duck trigger', () => {
    const detector = new GestureDetector();
    const t = calibrate(detector);
    // brief downward wobble of one frame, then upright again
    const wobble = detector.processFrame(bodyFrame(t, { y: 0.4 + 0.07 }));
    expect(wobble).not.toContain(GestureEvent.DUCK);
    const back = detector.processFrame(bodyFrame(t + STEP, { y: 0.4 }));
    expect(back).not.toContain(GestureEvent.DUCK);
    expect(back).not.toContain(GestureEvent.JUMP);
  });
});

describe('gesture arming and baseline', () => {
  it('fires a duck once per excursion and re-arms only after neutral', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    const events: GestureEvent[] = [];

    // duck: dy = -0.33 -> fires
    events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 + 0.1 })));
    t += STEP;
    // stay down for 0.8 s (still inside the displaced zone)
    for (let i = 0; i < 11; i++) {
      events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 + 0.085 })));
      t += STEP;
    }
    // an extra dip while still down must not re-fire
    events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 + 0.11 })));
    t += STEP;
    expect(events.filter((e) => e === GestureEvent.DUCK)).toHaveLength(1);

    // stand back up -> neutral -> re-armed
    for (let i = 0; i < 3; i++) {
      events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 })));
      t += STEP;
    }
    events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 + 0.1 })));
    expect(events.filter((e) => e === GestureEvent.DUCK)).toHaveLength(2);
  });

  it('absorbs a long-standing posture offset instead of firing on it', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector);
    const events: GestureEvent[] = [];
    // person stands 0.10 raw higher than at calibration and stays still
    for (let i = 0; i < 60; i++) {
      events.push(...detector.processFrame(bodyFrame(t, { y: 0.4 - 0.1 })));
      t += STEP;
    }
    expect(events.filter((e) => e === GestureEvent.JUMP).length).toBeLessThanOrEqual(1);
    expect(events).not.toContain(GestureEvent.DUCK);
    expect(Math.abs(detector.lastDy)).toBeLessThan(0.1);
  });

  it('normalizes displacement by the live shoulder width, not the frozen baseline', () => {
    const detector = new GestureDetector();
    let t = calibrate(detector); // sw = 0.30

    // person steps closer to the camera: shoulders now 0.50 wide
    for (let i = 0; i < 25; i++) {
      detector.processFrame(bodyFrame(t, { sw: 0.5 }));
      t += STEP;
    }
    // 0.10 raw rise is only 0.10/0.50 = 0.20 of a shoulder width -> no JUMP
    const small = detector.processFrame(bodyFrame(t, { y: 0.4 - 0.1, sw: 0.5 }));
    expect(small).not.toContain(GestureEvent.JUMP);

    // ...while 0.15 raw (= 0.30 shoulder widths) is a real jump
    const real = detector.processFrame(bodyFrame(t + STEP, { y: 0.4 - 0.15, sw: 0.5 }));
    expect(real).toContain(GestureEvent.JUMP);
  });
});
