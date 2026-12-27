import { describe, it, expect } from 'vitest';
import { FIREWORK_COUNT, firework } from '../src/newyear';

describe('Russian New Year skin fireworks', () => {
  it('keeps every salute burst inside the sky band with sane geometry', () => {
    expect(FIREWORK_COUNT).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < FIREWORK_COUNT; i++) {
      for (const now of [0, 750, 4321.5, 90000]) {
        const f = firework(i, 800, 180, now);
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x).toBeLessThanOrEqual(800);
        expect(f.y).toBeGreaterThanOrEqual(0);
        expect(f.y).toBeLessThanOrEqual(180);
        expect(f.progress).toBeGreaterThanOrEqual(0);
        expect(f.progress).toBeLessThanOrEqual(1);
        expect(f.radius).toBeGreaterThanOrEqual(10);
        expect(f.radius).toBeLessThanOrEqual(42);
        expect(f.hue).toBeGreaterThanOrEqual(0);
        expect(f.hue).toBeLessThan(360);
      }
    }
  });

  it('animates every salute over time', () => {
    for (let i = 0; i < FIREWORK_COUNT; i++) {
      const a = firework(i, 800, 180, 0);
      const b = firework(i, 800, 180, 600);
      expect(Math.abs(b.progress - a.progress)).toBeGreaterThan(0.01);
    }
  });

  it('is deterministic for identical inputs', () => {
    expect(firework(2, 800, 180, 1234)).toEqual(firework(2, 800, 180, 1234));
  });
});
