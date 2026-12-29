import { describe, it, expect } from 'vitest';
import {
  drawSnowmanObstacles,
  drawSnowmanPlayer,
  drawSnowWilds,
} from '../src/snowmanActors';
import { drawAuroraSky, drawNorthernVillage } from '../src/winterVillage';
import { ObstacleType } from '../src/game';

function mockCtx(): CanvasRenderingContext2D {
  const gradient = { addColorStop() {} };
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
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
}

const proj = {
  x: (lane: number, z: number, _w: number, vx: number) => vx + lane * 120 * z,
  y: (z: number, h: number, hy: number) => hy + (h - hy) * z,
};

describe('Winter snowman scene rendering smoke', () => {
  it('draws the aurora sky and northern village without throwing', () => {
    const ctx = mockCtx();
    expect(() => {
      for (const now of [0, 1500, 9500]) {
        drawAuroraSky(ctx, 800, 180, now, -15);
        drawNorthernVillage(ctx, 800, 180, now, -15);
      }
    }).not.toThrow();
  });

  it('draws the snowman in jump and duck states without throwing', () => {
    const ctx = mockCtx();
    const player = {
      currentLaneX: 0,
      targetLane: 1,
      jumpY: 0,
      jumpVelocity: 0,
      isDucking: false,
    };
    expect(() => {
      drawSnowmanPlayer(ctx, 800, 600, 180, 400, 0, player, proj);
      drawSnowmanPlayer(ctx, 800, 600, 180, 400, 500, { ...player, jumpY: 0.8, jumpVelocity: -2 }, proj);
      drawSnowmanPlayer(ctx, 800, 600, 180, 400, 900, { ...player, isDucking: true }, proj);
    }).not.toThrow();
  });

  it('draws every winter obstacle type and the snowy wilderness without throwing', () => {
    const ctx = mockCtx();
    const obstacles = [
      { id: 1, lane: -1, z: 0.4, type: ObstacleType.HIGH_BEAM, cleared: false },
      { id: 2, lane: 0, z: 0.6, type: ObstacleType.LOW_HURDLE, cleared: false },
      { id: 3, lane: 1, z: 0.9, type: ObstacleType.TALL_BLOCK, cleared: false },
    ];
    expect(() => {
      drawSnowmanObstacles(ctx, 800, 600, 180, 400, 1200, obstacles, proj);
      drawSnowWilds(ctx, 800, 600, 180, 400, 1200, 0.35, proj);
    }).not.toThrow();
  });
});
