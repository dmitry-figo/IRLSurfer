import { describe, it, expect } from 'vitest';
import { drawSnowmanObstacles } from '../src/snowmanActors';
import { drawWinterObstacles } from '../src/winterActors';
import { GameState } from '../src/game';

const proj = {
  x: (lane: number, z: number, _w: number, vx: number) => vx + lane * 120 * z,
  y: (z: number, h: number, hy: number) => hy + (h - hy) * z,
  scale: (z: number) => z,
};

interface OpCtx {
  ctx: CanvasRenderingContext2D;
  ops: string[];
}

/** Records draw calls and whether the canvas is currently horizontally mirrored. */
function opCtx(): OpCtx {
  const ops: string[] = [];
  const gradient = { addColorStop() {} };
  const state: Record<string, unknown> = {};
  const stack: number[] = [];
  let flip = 0;
  const target: Record<string, unknown> = {
    save() {
      stack.push(flip);
    },
    restore() {
      flip = stack.length > 0 ? (stack.pop() as number) : flip;
    },
    translate() {},
    rotate() {},
    scale(sx: number) {
      if (sx === -1) {
        flip = 1;
        ops.push('scale(-1,1)');
      }
    },
    fillText() {
      ops.push(`fillText:flip=${flip}`);
    },
    strokeText() {
      ops.push(`strokeText:flip=${flip}`);
    },
    measureText: (text: string) => ({ width: text.length * 8 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop as string];
      if (prop in state) return state[prop as string];
      return () => {};
    },
    set(_obj, prop, value) {
      state[prop as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, ops };
}

describe('Prize trails sit between obstacle rows', () => {
  it('never shares a z row with obstacles during play', () => {
    const state = new GameState();
    const obstacleIds = new Set<number>();
    const coinIds = new Set<number>();
    let minGap = Infinity;
    for (let i = 0; i < 2400; i++) {
      state.update(0.016);
      // keep the run alive: drop obstacles before they reach the collision zone
      state.obstacles = state.obstacles.filter((o) => o.z < 0.6);
      for (const o of state.obstacles) obstacleIds.add(o.id);
      for (const c of state.coinsList) coinIds.add(c.id);
      for (const c of state.coinsList) {
        for (const o of state.obstacles) {
          const gap = Math.abs(c.z - o.z);
          if (gap < minGap) minGap = gap;
        }
      }
    }
    expect(obstacleIds.size).toBeGreaterThan(15);
    expect(coinIds.size).toBeGreaterThan(15);
    expect(minGap).toBeGreaterThan(0.2);
  });
});

describe('Mirrored obstacles keep their hint badge readable', () => {
  const winterObstacles = (type: string, mirrored: boolean) => [
    { id: 3, lane: 0 as const, z: 0.8, type, cleared: false, mirrored },
  ];

  it('flips the snowman obstacle body but draws its sign straight', () => {
    for (const mirrored of [false, true]) {
      const c = opCtx();
      drawSnowmanObstacles(c.ctx, 800, 600, 180, 400, 0, winterObstacles('LOW_HURDLE', mirrored), proj);
      const signOps = c.ops.filter((op) => op.startsWith('fillText') || op.startsWith('strokeText'));
      expect(signOps.length).toBeGreaterThan(0);
      for (const op of signOps) expect(op).toContain('flip=0');
      expect(c.ops.includes('scale(-1,1)')).toBe(mirrored);
    }
  });

  it('flips the reindeer (kick included) while the sign stays direct', () => {
    for (const mirrored of [false, true]) {
      const c = opCtx();
      drawWinterObstacles(
        c.ctx,
        800,
        600,
        180,
        400,
        0,
        winterObstacles('HIGH_BEAM', mirrored),
        proj,
        true,
        0.9,
        0,
      );
      const signOps = c.ops.filter((op) => op.startsWith('fillText') || op.startsWith('strokeText'));
      expect(signOps.length).toBeGreaterThan(0);
      for (const op of signOps) expect(op).toContain('flip=0');
      // A mirrored reindeer is drawn under scale(-1,1), so its hind-leg kick
      // (computed to the left in local space) lands to the right on screen.
      expect(c.ops.includes('scale(-1,1)')).toBe(mirrored);
    }
  });
});
