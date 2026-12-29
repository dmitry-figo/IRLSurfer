import { describe, it, expect } from 'vitest';
import { GameState, ObstacleType } from '../src/game';
import {
  COINS_PER_LEVEL,
  MAX_LEVEL,
  levelForCoins,
  planRowForCoins,
  rowKindsForLevel,
  type RowKind,
} from '../src/difficulty';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rngFor = (level: number, i: number) => mulberry32(level * 100003 + i * 7919 + 13);

describe('Difficulty level from surfcoins', () => {
  it('maps every threshold band to its level (start inclusive)', () => {
    expect(COINS_PER_LEVEL).toBe(20);
    expect(MAX_LEVEL).toBe(11);
    const expected: Array<[number, number]> = [
      [0, 1],
      [1, 1],
      [19, 1],
      [20, 2],
      [39, 2],
      [40, 3],
      [59, 3],
      [60, 4],
      [79, 4],
      [80, 5],
      [99, 5],
      [100, 6],
      [119, 6],
      [120, 7],
      [139, 7],
      [140, 8],
      [159, 8],
      [160, 9],
      [179, 9],
      [180, 10],
      [199, 10],
      [200, 11],
      [260, 11],
      [5000, 11],
    ];
    for (const [coins, level] of expected) {
      expect(levelForCoins(coins)).toBe(level);
    }
  });

  it('falls back to level 1 for nonsense coin counts', () => {
    expect(levelForCoins(-5)).toBe(1);
    expect(levelForCoins(Number.NaN)).toBe(1);
    expect(levelForCoins(Number.POSITIVE_INFINITY)).toBe(MAX_LEVEL);
  });
});

describe('Per-level obstacle row generation', () => {
  const validKinds: RowKind[] = ['Leap', 'Duck', 'Carve'];

  it('level 1: exactly one obstacle, only Leap or Duck, random lane', () => {
    const seen = new Set<RowKind>();
    const lanes = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const row = rowKindsForLevel(1, rngFor(1, i));
      expect(row.length).toBe(1);
      expect(['Leap', 'Duck']).toContain(row[0]);
      expect(row).not.toContain('Carve');
      seen.add(row[0]);
      const planned = planRowForCoins(0, rngFor(1, i));
      lanes.add(planned[0].lane);
    }
    expect(seen.has('Leap')).toBe(true);
    expect(seen.has('Duck')).toBe(true);
    expect([...lanes].sort()).toEqual([-1, 0, 1]);
  });

  it('level 2: exactly one obstacle of any of the three kinds', () => {
    const seen = new Set<RowKind>();
    for (let i = 0; i < 300; i++) {
      const row = rowKindsForLevel(2, rngFor(2, i));
      expect(row.length).toBe(1);
      expect(validKinds).toContain(row[0]);
      seen.add(row[0]);
    }
    expect(seen.size).toBe(3);
  });

  it('level 3: either one random kind or two non-Carve obstacles', () => {
    const lengths = new Set<number>();
    const singletons = new Set<RowKind>();
    for (let i = 0; i < 400; i++) {
      const row = rowKindsForLevel(3, rngFor(3, i));
      lengths.add(row.length);
      expect([1, 2]).toContain(row.length);
      if (row.length === 1) {
        expect(validKinds).toContain(row[0]);
        singletons.add(row[0]);
      } else {
        for (const k of row) expect(['Leap', 'Duck']).toContain(k);
      }
    }
    expect(lengths).toEqual(new Set([1, 2]));
    expect(singletons.has('Carve')).toBe(true);
  });

  it('level 4: one to three obstacles, only singleton rows may start with Carve', () => {
    const lengths = new Set<number>();
    for (let i = 0; i < 500; i++) {
      const row = rowKindsForLevel(4, rngFor(4, i));
      lengths.add(row.length);
      expect([1, 2, 3]).toContain(row.length);
      if (row.length === 1) {
        expect(validKinds).toContain(row[0]);
      } else {
        for (const k of row) expect(['Leap', 'Duck']).toContain(k);
      }
    }
    expect(lengths).toEqual(new Set([1, 2, 3]));
  });

  it('level 5: Carve only leads a row, later slots are Leap/Duck', () => {
    const lengths = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const row = rowKindsForLevel(5, rngFor(5, i));
      lengths.add(row.length);
      expect([1, 2, 3]).toContain(row.length);
      for (let j = 0; j < row.length; j++) {
        if (j === 0) expect(validKinds).toContain(row[j]);
        else expect(['Leap', 'Duck']).toContain(row[j]);
      }
    }
    expect(lengths).toEqual(new Set([1, 2, 3]));
  });

  it('level 6: two leading slots may be Carve, last slot is Leap/Duck', () => {
    const lengths = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const row = rowKindsForLevel(6, rngFor(6, i));
      lengths.add(row.length);
      expect([1, 2, 3]).toContain(row.length);
      if (row.length === 1) {
        expect(validKinds).toContain(row[0]);
      } else {
        const last = row[row.length - 1];
        expect(['Leap', 'Duck']).toContain(last);
        for (let j = 0; j < row.length - 1; j++) expect(validKinds).toContain(row[j]);
      }
    }
    expect(lengths).toEqual(new Set([1, 2, 3]));
  });

  it('level 7: rows of two or three, last slot is Leap/Duck', () => {
    const lengths = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const row = rowKindsForLevel(7, rngFor(7, i));
      lengths.add(row.length);
      expect([2, 3]).toContain(row.length);
      expect(['Leap', 'Duck']).toContain(row[row.length - 1]);
      for (let j = 0; j < row.length - 1; j++) expect(validKinds).toContain(row[j]);
    }
    expect(lengths).toEqual(new Set([2, 3]));
  });

  it('level 8: always three obstacles, last one Leap/Duck', () => {
    for (let i = 0; i < 300; i++) {
      const row = rowKindsForLevel(8, rngFor(8, i));
      expect(row.length).toBe(3);
      expect(['Leap', 'Duck']).toContain(row[2]);
      expect(validKinds).toContain(row[0]);
      expect(validKinds).toContain(row[1]);
    }
  });

  it('level 9: Carve + any + Leap/Duck, never more than two Carve', () => {
    for (let i = 0; i < 300; i++) {
      const row = rowKindsForLevel(9, rngFor(9, i));
      expect(row.length).toBe(3);
      expect(row[0]).toBe('Carve');
      expect(validKinds).toContain(row[1]);
      expect(['Leap', 'Duck']).toContain(row[2]);
      expect(row.filter((k) => k === 'Carve').length).toBeLessThanOrEqual(2);
    }
  });

  it('levels 10 and 11 generate the same row: Carve, Carve, Leap/Duck', () => {
    const lastSeen10 = new Set<RowKind>();
    const lastSeen11 = new Set<RowKind>();
    for (let i = 0; i < 300; i++) {
      for (const level of [10, 11]) {
        const row = rowKindsForLevel(level, rngFor(level, i));
        expect(row.length).toBe(3);
        expect(row[0]).toBe('Carve');
        expect(row[1]).toBe('Carve');
        expect(['Leap', 'Duck']).toContain(row[2]);
        (level === 10 ? lastSeen10 : lastSeen11).add(row[2]);
      }
    }
    expect(lastSeen10).toEqual(new Set(['Leap', 'Duck']));
    expect(lastSeen11).toEqual(new Set(['Leap', 'Duck']));
  });

  it('levels above 11 behave like level 11; levels below 1 behave like level 1', () => {
    for (let i = 0; i < 50; i++) {
      expect(rowKindsForLevel(12, rngFor(11, i))).toEqual(rowKindsForLevel(11, rngFor(11, i)));
      expect(rowKindsForLevel(0, rngFor(1, i))).toEqual(rowKindsForLevel(1, rngFor(1, i)));
    }
  });
});

describe('planRowForCoins places obstacles on distinct lanes', () => {
  const typeOf: Record<RowKind, string> = {
    Leap: 'LOW_HURDLE',
    Duck: 'HIGH_BEAM',
    Carve: 'TALL_BLOCK',
  };

  it('never repeats a lane and never exceeds the three lanes', () => {
    for (const coins of [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 2000]) {
      for (let i = 0; i < 80; i++) {
        const kinds = rowKindsForLevel(levelForCoins(coins), rngFor(levelForCoins(coins), i));
        const row = planRowForCoins(coins, rngFor(levelForCoins(coins), i));
        expect(row.length).toBe(kinds.length);
        expect(row.length).toBeGreaterThanOrEqual(1);
        expect(row.length).toBeLessThanOrEqual(3);
        expect(new Set(row.map((o) => o.lane)).size).toBe(row.length);
        for (const o of row) {
          expect([-1, 0, 1]).toContain(o.lane);
          expect(Object.values(typeOf)).toContain(o.type);
          expect(typeof o.mirrored).toBe('boolean');
        }
        // kinds map deterministically to the game obstacle types
        expect(row.map((o) => o.type)).toEqual(kinds.map((k) => typeOf[k]));
      }
    }
  });

  it('is deterministic for the same seed', () => {
    expect(planRowForCoins(120, mulberry32(9))).toEqual(planRowForCoins(120, mulberry32(9)));
  });

  it('uses all three lanes across rows at max level', () => {
    const lanes = new Set<number>();
    for (let i = 0; i < 120; i++) {
      for (const o of planRowForCoins(200, rngFor(11, i))) lanes.add(o.lane);
    }
    expect([...lanes].sort()).toEqual([-1, 0, 1]);
  });
});

describe('GameState.spawnWave follows the surfcoin level', () => {
  it('spawns the novices single Leap/Duck row at 0 coins', () => {
    const state = new GameState();
    state.coins = 0;
    state.spawnWave();
    expect(state.obstacles.length).toBe(1);
    expect([ObstacleType.LOW_HURDLE, ObstacleType.HIGH_BEAM]).toContain(state.obstacles[0].type);
  });

  it('spawns Carve, Carve, Leap/Duck across three lanes at 200 coins', () => {
    const state = new GameState();
    state.coins = 200;
    for (let i = 0; i < 30; i++) {
      state.obstacles = [];
      state.spawnWave();
      expect(state.obstacles.length).toBe(3);
      expect(new Set(state.obstacles.map((o) => o.lane)).size).toBe(3);
      const carves = state.obstacles.filter((o) => o.type === ObstacleType.TALL_BLOCK);
      expect(carves.length).toBe(2);
      expect(state.obstacles.some((o) => o.type !== ObstacleType.TALL_BLOCK)).toBe(true);
    }
  });
});
