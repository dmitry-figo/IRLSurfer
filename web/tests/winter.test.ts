import { describe, it, expect } from 'vitest';
import { SNOWFLAKE_COUNT, snowflake } from '../src/winter';

describe('Winter skin snowfall', () => {
  it('keeps every flake inside the viewport with sane size and alpha', () => {
    expect(SNOWFLAKE_COUNT).toBeGreaterThan(30);
    for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
      for (const now of [0, 1234.5, 50000]) {
        const f = snowflake(i, 800, 600, now);
        expect(f.x).toBeGreaterThanOrEqual(-45);
        expect(f.x).toBeLessThanOrEqual(845);
        expect(f.y).toBeGreaterThanOrEqual(-25);
        expect(f.y).toBeLessThanOrEqual(625);
        expect(f.r).toBeGreaterThanOrEqual(0.8);
        expect(f.r).toBeLessThanOrEqual(3.4);
        expect(f.alpha).toBeGreaterThan(0.2);
        expect(f.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('animates flakes over time', () => {
    const a = snowflake(3, 800, 600, 0);
    const b = snowflake(3, 800, 600, 800);
    expect(Math.abs(b.y - a.y)).toBeGreaterThan(0.5);
  });

  it('is deterministic for identical inputs', () => {
    expect(snowflake(7, 800, 600, 999)).toEqual(snowflake(7, 800, 600, 999));
  });
});
