import { describe, it, expect } from 'vitest';
import { GestureDetector, DetectorState, GestureEvent } from '../src/detector';
import { Frame, Landmark } from '../src/landmarks';

/**
 * Авто-перекалибровка базы при смене дистанции.
 *
 * Журнал 13.12.log, строки 555-840: калибровка прошла на ширине плеч 0.25,
 * человек подошёл (lsw = 0.41) и 70 секунд подряд жил с `sw=0.25/0.41`;
 * `lsw/base` вне 0.7..1.4 — 298 кадров, dx/dy нормировались устаревшей базой.
 */

const FPS = 30;
const STEP = 1 / FPS;

function frame(t: number, sw: number, dx = 0, dy = 0): Frame {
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

describe('distance change: the baseline follows the body scale', () => {
  it('re-seats baseSw after a persistent step towards the camera, without events', () => {
    const det = new GestureDetector();
    let t = 0;
    for (let i = 0; i < Math.ceil(2.2 * FPS); i++) {
      det.processFrame(frame(t, 0.2));
      t += STEP;
    }
    expect(det.state).toBe(DetectorState.ACTIVE);
    expect(det.baseSw).toBeCloseTo(0.2, 2);

    const events: GestureEvent[] = [];
    // человек подошёл: 0.2 -> 0.34 (в 1.7 раза), стоит на месте 2 с
    for (let i = 0; i < 60; i++) {
      events.push(...det.processFrame(frame(t, 0.34)));
      t += STEP;
    }
    expect(events).toEqual([]);
    expect(det.baseSw).toBeCloseTo(0.34, 2);
    expect(Math.abs(det.lastDx)).toBeLessThan(0.1);
    expect(Math.abs(det.lastDy)).toBeLessThan(0.1);
    expect(det.currentLane).toBe(0);
  });

  it('leaves the baseline alone for a small distance wobble', () => {
    const det = new GestureDetector();
    let t = 0;
    for (let i = 0; i < Math.ceil(2.2 * FPS); i++) {
      det.processFrame(frame(t, 0.2));
      t += STEP;
    }
    // +20 % — в пределах допускаемой нормировки, база не переезжает
    for (let i = 0; i < 90; i++) {
      det.processFrame(frame(t, 0.24));
      t += STEP;
    }
    expect(det.baseSw).toBeCloseTo(0.2, 2);
  });

  it('re-seats the lane without emitting a lane event', () => {
    const det = new GestureDetector();
    let t = 0;
    for (let i = 0; i < Math.ceil(2.2 * FPS); i++) {
      det.processFrame(frame(t, 0.2));
      t += STEP;
    }
    // ушёл в левую полосу и одновременно подошёл ближе
    const events: GestureEvent[] = [];
    for (let i = 0; i < 60; i++) {
      events.push(...det.processFrame(frame(t, 0.36, -1.2)));
      t += STEP;
    }
    // первое событие — вход в полосу; после пересадки базы полоса сброшена
    expect(events).toEqual([GestureEvent.LANE_LEFT]);
    expect(det.currentLane).toBe(0);
    expect(det.baseSw).toBeCloseTo(0.36, 2);
    expect(Math.abs(det.lastDx)).toBeLessThan(0.1);
  });

  it('re-seats when the player steps away from the camera', () => {
    const det = new GestureDetector();
    let t = 0;
    for (let i = 0; i < Math.ceil(2.2 * FPS); i++) {
      det.processFrame(frame(t, 0.4));
      t += STEP;
    }
    const events: GestureEvent[] = [];
    for (let i = 0; i < 60; i++) {
      events.push(...det.processFrame(frame(t, 0.24)));
      t += STEP;
    }
    expect(events).toEqual([]);
    expect(det.baseSw).toBeCloseTo(0.24, 2);
  });
});
