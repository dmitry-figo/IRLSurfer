import { describe, it, expect } from 'vitest';
import { LandmarkSmoother } from '../src/landmarkFilter';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

// 14 Hz — the rate the pose worker actually delivers on a loaded machine.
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
/** Shoulder y that yields the given dy (shoulder-width units, sw = 0.3). */
const yForDy = (dy: number): number => BASE_Y - dy * 0.3;

class Rig {
  private smoother = new LandmarkSmoother();
  private det = new GestureDetector();
  t = 0;
  events: string[] = [];

  push(dy: number): void {
    const out = this.smoother.push(rawPose(yForDy(dy)), this.t * 1000);
    const frame = Frame.fromMediaPipe(out ?? rawPose(yForDy(dy)), this.t);
    this.t += STEP;
    if (this.det.state === DetectorState.CALIBRATING) {
      this.det.processFrame(frame);
      return;
    }
    for (const e of this.det.processFrame(frame)) this.events.push(e);
  }

  calibrate(): void {
    while (this.t < 2.6) this.push(0);
  }

  hold(dy: number, ms: number): void {
    const until = this.t + ms / 1000;
    while (this.t < until) this.push(dy);
  }
}

describe('vertical channel re-arms across the baseline', () => {
  it('crouch then leap: JUMP fires even when no sample lands in the neutral band', () => {
    const rig = new Rig();
    rig.calibrate();
    rig.hold(0, 400);

    // Countermovement crouch: shoulders drop 0.30 sw -> DUCK.
    rig.push(-0.15);
    rig.push(-0.30);
    rig.push(-0.30);
    expect(rig.events).toContain(GestureEvent.DUCK);

    // The leap is faster than the sample rate: one step takes the pose from
    // below -neutral (dy=-0.30) to above +neutral (dy=+0.30), so |dy| <= 0.11
    // is never observed. 0.6 sw in 71 ms = 8.4 sw/s, under the slew limit.
    rig.push(0.30);
    rig.push(0.40);
    rig.push(0.40);
    expect(rig.events).toContain(GestureEvent.JUMP);
    // ... and exactly one: the pose is still displaced, the channel is disarmed.
    expect(rig.events.filter((e) => e === GestureEvent.JUMP)).toHaveLength(1);
  });

  it('a duck that is held and released does not fire a rebound JUMP', () => {
    const rig = new Rig();
    rig.calibrate();
    rig.hold(0, 400);

    rig.push(-0.15);
    rig.push(-0.30);
    rig.hold(-0.35, 600);
    expect(rig.events).toEqual([GestureEvent.DUCK]);

    // Standing up: slow enough to be sampled all the way through neutral.
    rig.push(-0.10);
    rig.push(0.05);
    rig.push(0.10);
    rig.hold(0.05, 600);
    expect(rig.events).toEqual([GestureEvent.DUCK]);
  });

  it('two real jumps in a row both fire after a return to neutral', () => {
    const rig = new Rig();
    rig.calibrate();
    rig.hold(0, 400);

    for (let k = 0; k < 2; k++) {
      rig.push(0.15);
      rig.push(0.30);
      rig.hold(0.35, 200);
      rig.push(0.10);
      rig.push(0);
      rig.hold(0, 900);
    }
    expect(rig.events.filter((e) => e === GestureEvent.JUMP)).toHaveLength(2);
  });
});
