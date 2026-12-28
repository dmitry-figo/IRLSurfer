import { describe, it, expect } from 'vitest';
import {
  TRACK_DEPTH_POWER,
  depthScale,
  reedLateralOffset,
  reedSize,
  trackProjectX,
  trackProjectY,
  trackScale,
  treeLateralOffset,
  treeSize,
} from '../src/winter';
import { collectibleKind } from '../src/snowmanActors';
import { garlandHouseIndexes, villageHouses } from '../src/winterVillage';
import { drawSnowmanCollectibles } from '../src/snowmanActors';

describe('Perspective track projection', () => {
  const W = 800;
  const H = 600;
  const HY = 180;
  const VX = 400;

  it('keeps a fixed lane on a straight screen line from horizon to camera', () => {
    for (const lane of [-1, 0, 1]) {
      const xTop = trackProjectX(lane, 0, W, VX);
      const xBottom = trackProjectX(lane, 1, W, VX);
      for (const z of [0.05, 0.2, 0.45, 0.7, 0.9, 1]) {
        const x = trackProjectX(lane, z, W, VX);
        const y = trackProjectY(z, H, HY);
        const frac = (y - HY) / (H - HY);
        expect(x).toBeCloseTo(xTop + (xBottom - xTop) * frac, 6);
      }
    }
  });

  it('grows objects together with the lane width at any depth', () => {
    const baseLaneWidth =
      trackProjectX(0.5, 1, W, VX) - trackProjectX(-0.5, 1, W, VX);
    for (const z of [0, 0.1, 0.35, 0.65, 1]) {
      const s = trackScale(z);
      const laneWidth =
        trackProjectX(0.5, z, W, VX) - trackProjectX(-0.5, z, W, VX);
      expect(laneWidth).toBeCloseTo(baseLaneWidth * s, 6);
      expect(depthScale({ x: trackProjectX, y: trackProjectY, scale: trackScale }, z)).toBeCloseTo(s, 6);
    }
  });

  it('does not drift an obstacle toward its lane centre while approaching', () => {
    const lane = 1;
    // Lateral offset from the centre lane vs lane width is constant at any
    // depth and equal to the lane index: the path is straight and linear.
    for (const z of [0.1, 0.3, 0.6, 0.95]) {
      const x = trackProjectX(lane, z, W, VX);
      const width = trackProjectX(1.5, z, W, VX) - trackProjectX(0.5, z, W, VX);
      expect((x - trackProjectX(0, z, W, VX)) / width).toBeCloseTo(1, 6);
    }
    expect(TRACK_DEPTH_POWER).toBeGreaterThan(1);
    expect(depthScale({ x: trackProjectX, y: trackProjectY }, 0.5)).toBeCloseTo(0.5, 6);
  });
});

describe('Winter wilds placement', () => {
  it('keeps reeds smaller than trees and set farther outside the tree rows', () => {
    for (const w of [640, 800, 1280]) {
      for (const z of [0.06, 0.25, 0.5, 0.8, 1]) {
        expect(reedSize(z)).toBeLessThan(treeSize(z, true));
        expect(reedSize(z)).toBeLessThan(treeSize(z, false));
        expect(reedLateralOffset(z, w)).toBeGreaterThan(treeLateralOffset(z, w, true));
        expect(reedLateralOffset(z, w)).toBeGreaterThan(treeLateralOffset(z, w, false));
      }
    }
  });
});

describe('Winter village garlands', () => {
  it('decorates exactly a couple of valid houses', () => {
    const count = villageHouses().length;
    const idx = garlandHouseIndexes(count);
    expect(idx.length).toBe(2);
    expect(new Set(idx).size).toBe(2);
    for (const i of idx) {
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(count);
    }
    expect(garlandHouseIndexes(0)).toEqual([]);
    expect(garlandHouseIndexes(1)).toEqual([0]);
  });
});

describe('Snowman collectibles', () => {
  it('cycles mitten -> pom-pom beanie -> sock', () => {
    expect(collectibleKind(0)).toBe('mitten');
    expect(collectibleKind(1)).toBe('hat');
    expect(collectibleKind(2)).toBe('sock');
    expect(collectibleKind(3)).toBe('mitten');
    expect(collectibleKind(5)).toBe('sock');
  });

  it('draws all three collectible kinds without throwing', () => {
    const gradient = { addColorStop() {} };
    const target: Record<string, unknown> = {};
    const ctx = new Proxy(target, {
      get(obj, prop) {
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
          return () => gradient;
        }
        if (prop === 'canvas') return { width: 800, height: 600 };
        if (prop in obj) return obj[prop as string];
        return () => {};
      },
      set(obj, prop, value) {
        obj[prop as string] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    const proj = {
      x: trackProjectX,
      y: trackProjectY,
      scale: trackScale,
    };
    const coins = [
      { id: 0, lane: -1, z: 0.3, collected: false },
      { id: 1, lane: 0, z: 0.55, collected: false },
      { id: 2, lane: 1, z: 0.85, collected: false },
    ];
    expect(() => {
      drawSnowmanCollectibles(ctx, 800, 600, 180, 400, 1000, coins, proj);
    }).not.toThrow();
  });
});
