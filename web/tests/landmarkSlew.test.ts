import { describe, it, expect } from 'vitest';
import { LandmarkSmoother } from '../src/landmarkFilter';
import { Landmark } from '../src/landmarks';

/**
 * Slew-rate plausibility gate.
 *
 * Журнал 13.12.log: `|dy|` p95 = 1.20, max 2.09, 129 кадров с `|dy| > 0.3`,
 * `[ev] JUMP vel=6.00` (упор в клэмп) — lite-модель изредка роняет середину
 * плеч на пол-кадра за один сэмпл. Тело так не умеет: 10 ширин плеч в секунду
 * это ~2.5 ширины за 70 мс, тогда как реальный прыжок/шаг даёт 2-5 sw/s.
 */

const STEP_MS = 1000 / 14;

function pose(dx = 0, dy = 0, sw = 0.3): Landmark[] {
  const x = 0.5 - dx * sw;
  const y = 0.4 - dy * sw;
  const lm: Landmark[] = [];
  for (let i = 0; i < 33; i++) lm.push({ x, y: y + 0.3, z: 0, visibility: 0.1 });
  lm[11] = { x: x + sw / 2, y, z: 0, visibility: 1 };
  lm[12] = { x: x - sw / 2, y, z: 0, visibility: 1 };
  lm[23] = { x: x + sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[24] = { x: x - sw / 2, y: y + 0.2, z: 0, visibility: 1 };
  lm[15] = { x: x + 0.25, y: y + 0.15, z: 0, visibility: 1 };
  lm[16] = { x: x - 0.25, y: y + 0.15, z: 0, visibility: 1 };
  return lm;
}

function shoulderY(lm: Landmark[]): number {
  return lm[11].y;
}

class Feed {
  readonly sm = new LandmarkSmoother();
  t = 0;
  out: Array<Landmark[] | null> = [];

  constructor(n = 30) {
    for (let i = 0; i < n; i++) this.push(0, 0);
    this.out = [];
  }

  push(dx: number, dy: number, sw = 0.3): Landmark[] | null {
    const res = this.sm.push(pose(dx, dy, sw), this.t);
    this.t += STEP_MS;
    this.out.push(res);
    return res;
  }
}

describe('slew-rate gate: impossible jumps are dropped, real motion passes', () => {
  it('rejects a single-sample teleport of 1.5 shoulder widths', () => {
    const f = new Feed();
    const out = f.push(0, 1.5); // 1.5 sw за 71 мс ≈ 21 sw/s
    expect(f.sm.rejected).toBeGreaterThanOrEqual(1);
    // вместо глитча отдаётся последняя хорошая поза
    expect(Math.abs(shoulderY(out!) - 0.4)).toBeLessThan(0.02);
  });

  it('accepts a real fast jump (2 sw/s) and a sidestep (5 sw/s)', () => {
    const f = new Feed();
    // прыжок: 0.15 sw за сэмпл при 14 Гц ≈ 2.1 sw/s
    let up: Landmark[] | null = null;
    for (let i = 0; i < 4; i++) up = f.push(0, 0.15 * (i + 1));
    expect(up).not.toBeNull();
    expect(f.sm.rejected).toBe(0);

    const g = new Feed();
    // шаг в сторону: 0.35 sw за сэмпл ≈ 4.9 sw/s
    let side: Landmark[] | null = null;
    for (let i = 0; i < 4; i++) side = g.push(0.35 * (i + 1), 0);
    expect(side).not.toBeNull();
    expect(g.sm.rejected).toBe(0);
  });

  it('rejects consecutive glitch samples relative to the last good pose', () => {
    const f = new Feed();
    expect(Math.abs(shoulderY(f.push(0, 0.8)!) - 0.4)).toBeLessThan(0.02);
    expect(Math.abs(shoulderY(f.push(0, 0.9)!) - 0.4)).toBeLessThan(0.02);
    expect(Math.abs(shoulderY(f.push(0, 1.0)!) - 0.4)).toBeLessThan(0.02);
    expect(f.sm.rejectedTotal).toBe(3);
    // вернулся в норму — фильтр снова отдаёт позу
    expect(f.push(0, 0)).not.toBeNull();
  });

  it('a glitch does not contaminate the median window of the next frames', () => {
    const f = new Feed();
    f.push(0, 1.5); // мусор
    f.push(0, 0);
    const good = f.push(0, 0);
    expect(good).not.toBeNull();
    // новых отбраковок нет: в окне остался только сам глитч
    expect(f.sm.rejectedTotal).toBe(1);
    // после возврата поза остаётся у нуля, а не на середине скачка
    expect(Math.abs(shoulderY(good!) - 0.4)).toBeLessThan(0.02);
  });

  it('accepts a genuinely sustained fast move after the hold window', () => {
    const f = new Feed();
    // тело «едет» на 1.5 sw за сэмпл устойчиво — через ~300 мс фильтр сдаётся
    let accepted: Landmark[] | null = null;
    for (let i = 0; i < 12 && accepted === null; i++) {
      accepted = f.push(0, 1.5 * (i + 1));
    }
    expect(accepted).not.toBeNull();
    expect(f.sm.rejectedTotal).toBeGreaterThan(0);
  });

  it('rejection is a rate, not a cumulative counter', () => {
    const f = new Feed();
    f.push(0, 1.5);
    expect(f.sm.rejected).toBe(1);
    // 1.5 с нормальных кадров — окно 1000 мс очищается
    for (let i = 0; i < 20; i++) f.push(0, 0);
    expect(f.sm.rejected).toBe(0);
    expect(f.sm.rejectedTotal).toBe(1);
  });
});
