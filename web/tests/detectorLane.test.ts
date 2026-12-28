import { describe, it, expect } from 'vitest';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

/**
 * Полоса: один кадр = одно событие, кулдаун полосы.
 *
 * Журнал 13.12.log: `[ev] LANE_RIGHT ... t=284.10` дважды в одном кадре
 * (переход через центр пушил два события сразу → moveRight() дважды за кадр),
 * и интервалы между LANE-событиями 0.00 / 0.27 с (кулдауна не было вовсе).
 */

const FPS = 30;
const STEP = 1 / FPS;
const SW = 0.2;

/** dx/dy — смещение в ширинах плеч (как их видит детектор). */
function frame(t: number, dx = 0, dy = 0, sw = SW): Frame {
  const cx = 0.5 - dx * sw;
  const cy = 0.5 - 0.1 - dy * sw;
  const half = sw / 2;
  const mk = (x: number, y: number): Landmark => ({ x, y, z: 0, visibility: 1 });
  return new Frame(
    t,
    mk(cx + half, cy),
    mk(cx - half, cy),
    mk(cx + half, cy + 0.2),
    mk(cx - half, cy + 0.2),
    mk(cx + 0.3, cy + 0.25),
    mk(cx - 0.3, cy + 0.25),
    null,
  );
}

class Rig {
  readonly det = new GestureDetector();
  t = 0;
  events: Array<{ ev: GestureEvent; t: number }> = [];

  constructor() {
    for (let i = 0; i < Math.ceil(2.2 * FPS); i++) this.feed(0);
    expect(this.det.state).toBe(DetectorState.ACTIVE);
    this.events = [];
  }

  feed(dx: number): GestureEvent[] {
    const out = this.det.processFrame(frame(this.t, dx));
    for (const ev of out) this.events.push({ ev, t: this.t });
    this.t += STEP;
    return out;
  }

  /** Держим dx заданное время (сек). */
  hold(dx: number, seconds: number): GestureEvent[] {
    const all: GestureEvent[] = [];
    const n = Math.round(seconds * FPS);
    for (let i = 0; i < n; i++) all.push(...this.feed(dx));
    return all;
  }
}

describe('lane events: one per frame, with a cooldown', () => {
  it('crossing the centre emits one event per frame, the second after the cooldown', () => {
    const rig = new Rig();
    rig.hold(1.2, 0.6); // ушли в правую полосу
    expect(rig.det.currentLane).toBe(1);

    rig.events = [];
    // мгновенный уход в противоположную полосу
    const first = rig.feed(-1.2);
    expect(first).toEqual([GestureEvent.LANE_LEFT]);
    expect(rig.det.currentLane).toBe(0);

    // до истечения кулдауна второй шаг не выдаётся
    const early: GestureEvent[] = [];
    for (let i = 0; i < 6; i++) early.push(...rig.feed(-1.2));
    expect(early).toEqual([]);

    // после кулдауна — второй шаг, и ровно один раз
    const rest = rig.hold(-1.2, 1.0);
    expect(rest).toEqual([GestureEvent.LANE_LEFT]);
    expect(rig.det.currentLane).toBe(-1);
  });

  it('never emits two lane events in the same frame', () => {
    const rig = new Rig();
    rig.hold(1.2, 0.6);
    for (const dx of [-1.2, 1.2, -1.2, 1.2]) {
      for (let i = 0; i < 4; i++) {
        expect(rig.feed(dx).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('cancels the second step when the player returns to the centre', () => {
    const rig = new Rig();
    rig.hold(1.2, 0.6);
    rig.events = [];
    rig.feed(-1.2); // первый шаг: lane 1 -> 0
    expect(rig.det.currentLane).toBe(0);
    rig.feed(0); // вернулся в центр до истечения кулдауна
    const after = rig.hold(0, 0.8);
    expect(after).toEqual([]);
    expect(rig.det.currentLane).toBe(0);
  });

  it('chatter at the threshold does not spam events', () => {
    const rig = new Rig();
    rig.events = [];
    // дёргаем dx вокруг порога 0.6 в течение 3 с
    for (let i = 0; i < 90; i++) {
      rig.feed(i % 2 === 0 ? 0.66 : 0.3);
    }
    const laneEvents = rig.events.filter(
      (e) => e.ev === GestureEvent.LANE_LEFT || e.ev === GestureEvent.LANE_RIGHT,
    );
    // за 3 с при кулдауне 0.35 с — не больше 9 событий и никаких пар в одном кадре
    expect(laneEvents.length).toBeLessThanOrEqual(Math.ceil(3 / 0.35));
    const times = laneEvents.map((e) => e.t);
    for (let i = 1; i < times.length; i++) {
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(0.34);
    }
  });

  it('cooldown is measured between any lane events, including centre exit', () => {
    const rig = new Rig();
    rig.hold(1.2, 0.6); // LANE_RIGHT, lane 1
    rig.events = [];
    rig.feed(0.3); // выход в центр -> LANE_LEFT
    // сразу обратно вправо — не раньше кулдауна
    const immediate: GestureEvent[] = [];
    for (let i = 0; i < 4; i++) immediate.push(...rig.feed(1.2));
    expect(immediate).toEqual([]);
    const later = rig.hold(1.2, 0.8);
    expect(later).toEqual([GestureEvent.LANE_RIGHT]);
    expect(rig.det.currentLane).toBe(1);
  });
});
