import { describe, it, expect } from 'vitest';
import { reindeerBlink } from '../src/winterActors';
import { usesNewYearObstacles } from '../src/skins';

describe('Christmas reindeer obstacle', () => {
  it('keeps eyelid openness within 0..1 for any moment', () => {
    for (let t = 0; t < 6000; t += 53) {
      const v = reindeerBlink(t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('is mostly wide-eyed but blinks to fully closed once per cycle', () => {
    let open = 0;
    let closed = 0;
    let prev = reindeerBlink(0);
    let closures = 0;
    for (let t = 0; t <= 2600; t += 5) {
      const v = reindeerBlink(t);
      if (v > 0.95) open++;
      if (v < 0.1) closed++;
      if (prev > 0.5 && v <= 0.5) closures++;
      prev = v;
    }
    expect(open).toBeGreaterThan(closed * 5);
    expect(closed).toBeGreaterThan(0);
    expect(closures).toBe(1);
  });

  it('is deterministic and seed-shifts the blink moment', () => {
    expect(reindeerBlink(1234, 2)).toBe(reindeerBlink(1234, 2));
    let differs = false;
    for (let t = 0; t <= 2600; t += 25) {
      if (Math.abs(reindeerBlink(t, 0) - reindeerBlink(t, 1)) > 0.2) differs = true;
    }
    expect(differs).toBe(true);
  });
});

describe('obstacle set per skin', () => {
  it('keeps the old garland arch and gift mound for the Christmas skin', () => {
    expect(usesNewYearObstacles('christmas')).toBe(false);
    expect(usesNewYearObstacles('classic')).toBe(false);
  });

  it('uses the reindeer and sleigh only for the New Year skin', () => {
    expect(usesNewYearObstacles('newyear')).toBe(true);
  });
});
