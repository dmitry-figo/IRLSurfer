import { describe, it, expect } from 'vitest';
import {
  AURORA_RIBBON_COUNT,
  VILLAGE_CHURCH_X,
  VILLAGE_HILLS,
  VILLAGE_WELL_X,
  auroraPoint,
  hillSurfaceY,
  skaterOnPond,
  smokePuff,
  villageHouses,
  womanWalk,
} from '../src/winterVillage';

const W = 800;
const HORIZON = 180;

describe('Northern village on three hills', () => {
  it('lays out exactly three hills', () => {
    expect(VILLAGE_HILLS.length).toBe(3);
    for (const hill of VILLAGE_HILLS) {
      expect(hill.cx).toBeGreaterThan(0);
      expect(hill.cx).toBeLessThan(1);
      expect(hill.h).toBeGreaterThan(10);
      expect(hill.halfW).toBeGreaterThan(0.1);
    }
  });

  it('returns a terrain height that peaks at the hill centre and drops to the horizon at the edges', () => {
    for (const hill of VILLAGE_HILLS) {
      const peak = hillSurfaceY(hill, hill.cx, W, HORIZON);
      const edge = hillSurfaceY(hill, hill.cx + hill.halfW, W, HORIZON);
      const outside = hillSurfaceY(hill, hill.cx + hill.halfW + 0.2, W, HORIZON);
      expect(peak).toBeCloseTo(HORIZON - hill.h, 5);
      expect(edge).toBeCloseTo(HORIZON, 5);
      expect(outside).toBe(HORIZON);
      // terrain never rises above the hill top or sinks below the horizon
      expect(peak).toBeLessThanOrEqual(hillSurfaceY(hill, hill.cx + 0.05, W, HORIZON));
      expect(peak).toBeLessThanOrEqual(HORIZON);
    }
  });

  it('places cozy houses on all three hills following the relief', () => {
    const houses = villageHouses();
    expect(houses.length).toBeGreaterThanOrEqual(9);
    const hillsUsed = new Set(houses.map((h) => h.hillIndex));
    expect(hillsUsed.size).toBe(3);
    for (const house of houses) {
      expect(house.hillIndex).toBeGreaterThanOrEqual(0);
      expect(house.hillIndex).toBeLessThan(VILLAGE_HILLS.length);
      expect(house.t).toBeGreaterThan(0.06);
      expect(house.t).toBeLessThan(0.94);
      expect(house.width).toBeGreaterThan(6);
      expect(house.height).toBeGreaterThan(5);
    }
    expect(villageHouses()).toEqual(houses);
  });

  it('keeps chimney smoke puffs bounded and animated', () => {
    for (let seed = 0; seed < 6; seed++) {
      for (const now of [0, 1234, 40000]) {
        const p = smokePuff(now, seed);
        expect(p.rise).toBeGreaterThanOrEqual(0);
        expect(p.rise).toBeLessThanOrEqual(1);
        expect(Math.abs(p.drift)).toBeLessThanOrEqual(1);
        expect(p.alpha).toBeGreaterThanOrEqual(0);
        expect(p.alpha).toBeLessThanOrEqual(1);
      }
      const a = smokePuff(0, seed);
      const b = smokePuff(900, seed);
      expect(Math.abs(b.rise - a.rise)).toBeGreaterThan(0.001);
    }
  });
});

describe('Polar aurora', () => {
  it('keeps every ribbon inside the sky band with positive thickness', () => {
    expect(AURORA_RIBBON_COUNT).toBeGreaterThanOrEqual(2);
    for (let r = 0; r < AURORA_RIBBON_COUNT; r++) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        for (const now of [0, 3456, 60000]) {
          const p = auroraPoint(r, t, W, HORIZON, now);
          expect(p.x).toBeGreaterThanOrEqual(-60);
          expect(p.x).toBeLessThanOrEqual(W + 60);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(HORIZON);
          expect(p.thickness).toBeGreaterThan(0);
        }
      }
    }
  });

  it('shimmers over time and is deterministic', () => {
    const a = auroraPoint(0, 0.5, W, HORIZON, 100);
    const b = auroraPoint(0, 0.5, W, HORIZON, 2100);
    expect(Math.abs(b.y - a.y)).toBeGreaterThan(0.5);
    expect(auroraPoint(1, 0.3, W, HORIZON, 777)).toEqual(auroraPoint(1, 0.3, W, HORIZON, 777));
  });
});

describe('Village life: woman with buckets and kids on the pond', () => {
  it('walks the woman with a yoke between the well and the church', () => {
    const lo = Math.min(VILLAGE_WELL_X, VILLAGE_CHURCH_X);
    const hi = Math.max(VILLAGE_WELL_X, VILLAGE_CHURCH_X);
    let sawWell = false;
    let sawChurch = false;
    const facings = new Set<number>();
    for (let t = 0; t <= 20000; t += 250) {
      const w = womanWalk(t);
      expect(w.t).toBeGreaterThanOrEqual(0);
      expect(w.t).toBeLessThanOrEqual(1);
      expect(w.xNorm).toBeGreaterThanOrEqual(lo - 1e-6);
      expect(w.xNorm).toBeLessThanOrEqual(hi + 1e-6);
      expect(Math.abs(w.facing)).toBe(1);
      expect(Math.abs(w.bob)).toBeLessThanOrEqual(1);
      if (Math.abs(w.xNorm - VILLAGE_WELL_X) < 0.005) sawWell = true;
      if (Math.abs(w.xNorm - VILLAGE_CHURCH_X) < 0.005) sawChurch = true;
      facings.add(w.facing);
    }
    expect(sawWell).toBe(true);
    expect(sawChurch).toBe(true);
    expect(facings.size).toBe(2);
    expect(womanWalk(1234)).toEqual(womanWalk(1234));
  });

  it('keeps child skaters on the frozen pond ellipse', () => {
    for (let i = 0; i < 4; i++) {
      for (const now of [0, 800, 5000, 30000]) {
        const s = skaterOnPond(i, now);
        expect(s.dx).toBeGreaterThanOrEqual(-1);
        expect(s.dx).toBeLessThanOrEqual(1);
        expect(s.dy).toBeGreaterThanOrEqual(-1);
        expect(s.dy).toBeLessThanOrEqual(1);
        expect(s.dx * s.dx + s.dy * s.dy).toBeLessThanOrEqual(1.05);
        expect(s.speed).toBeGreaterThan(0);
      }
      const a = skaterOnPond(i, 0);
      const b = skaterOnPond(i, 700);
      expect(Math.hypot(b.dx - a.dx, b.dy - a.dy)).toBeGreaterThan(0.001);
    }
    expect(skaterOnPond(1, 500)).toEqual(skaterOnPond(1, 500));
  });
});
