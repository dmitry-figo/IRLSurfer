import { describe, it, expect } from 'vitest';
import {
  REED_SWAY_SPEED,
  moundLateralOffset,
  reedLateralOffset,
  treeLateralOffset,
} from '../src/winter';
import {
  collectibleRadius,
  iceArchClearance,
  iceArchHalfSpan,
  iceArchPillarHeight,
  iceArchRing,
  iceArchTotalHeight,
  iceArchVaultRadius,
  iceBrickRows,
  SNOWMAN_DUCKED_TOP,
  SNOWMAN_STANDING_TOP,
  snowWildKind,
} from '../src/snowmanActors';
import { AURORA_RIBBON_COUNT, auroraPoint } from '../src/winterVillage';

describe('Winter skin polish: snowdrifts and wilds', () => {
  it('sets snowdrifts beyond reeds, towards the frame edges', () => {
    for (const w of [640, 800, 1280]) {
      for (const z of [0.06, 0.2, 0.4, 0.7, 1]) {
        expect(moundLateralOffset(z, w)).toBeGreaterThan(reedLateralOffset(z, w));
        expect(reedLateralOffset(z, w)).toBeGreaterThan(treeLateralOffset(z, w, false));
      }
    }
  });

  it('spawns few snowdrifts, reeds and no windfall / plume reeds', () => {
    const kinds: string[] = [];
    for (let row = 0; row < 6; row++) {
      for (const side of [-1, 1]) kinds.push(snowWildKind(row, side));
    }
    const mounds = kinds.filter((k) => k === 'mound').length;
    expect(mounds).toBeGreaterThan(0);
    expect(mounds).toBeLessThanOrEqual(3);
    expect(kinds).toContain('cattail');
    expect(kinds).not.toContain('windfall');
    expect(kinds).not.toContain('plume');
  });
});

describe('Winter skin polish: reeds', () => {
  it('keeps cattail sway slow', () => {
    expect(REED_SWAY_SPEED).toBeGreaterThan(0);
    expect(REED_SWAY_SPEED).toBeLessThan(0.0018);
  });
});

describe('Winter skin polish: collectibles', () => {
  it('makes collectibles bigger than the old radius', () => {
    for (const sz of [0.2, 0.5, 0.8, 1]) {
      expect(collectibleRadius(sz)).toBeGreaterThan(16 * sz);
      expect(collectibleRadius(sz)).toBeGreaterThanOrEqual(6);
    }
  });
});

describe('Winter skin polish: ice arches', () => {
  it('builds semicircular ice-brick duck gates like the Christmas obstacle', () => {
    for (const z of [0.2, 0.5, 1]) {
      const pillar = iceArchPillarHeight(z);
      const halfW = 60;
      expect(pillar).toBeGreaterThan(0);
      expect(iceArchRing(z)).toBeGreaterThan(0);
      expect(iceArchRing(z)).toBeLessThan(pillar * 2);
      expect(iceBrickRows(z)).toBeGreaterThanOrEqual(4);
      // the vault is an exact semicircle spanning the pillars
      expect(iceArchVaultRadius(halfW)).toBe(halfW);
      expect(iceArchTotalHeight(z, halfW)).toBeCloseTo(pillar + halfW, 6);
    }
    expect(iceArchPillarHeight(1)).toBeGreaterThan(iceArchPillarHeight(0.3));
  });

  it('lowers the ice gates so a standing snowman barely cannot pass under', () => {
    for (const w of [640, 800, 1280]) {
      const z = 0.88;
      const width = Math.max(10, w * 0.24 * z);
      const clearance = iceArchClearance(z, width);
      // standing snowman no longer fits...
      expect(clearance).toBeLessThan(SNOWMAN_STANDING_TOP);
      // ...but only just: the crown pokes a few pixels into the vault
      expect(SNOWMAN_STANDING_TOP - clearance).toBeLessThan(14);
      // and a ducked snowman still clears it
      expect(clearance).toBeGreaterThan(SNOWMAN_DUCKED_TOP);
      expect(iceArchHalfSpan(width)).toBeLessThanOrEqual(62);
    }
  });
});

describe('Winter skin polish: aurora lowered to the church domes', () => {
  it('hangs the aurora ribbons well below the old sky-top band', () => {
    const W = 800;
    const HORIZON = 180;
    for (let r = 0; r < AURORA_RIBBON_COUNT; r++) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        for (const now of [0, 3456, 60000]) {
          const p = auroraPoint(r, t, W, HORIZON, now);
          expect(p.y).toBeGreaterThan(HORIZON * 0.3);
          expect(p.y).toBeLessThanOrEqual(HORIZON);
        }
      }
    }
  });
});
