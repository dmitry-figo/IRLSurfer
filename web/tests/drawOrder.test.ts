import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PLAYER_Z, splitObstaclesByPlayerDepth } from '../src/game';

const read = (rel: string): string =>
  readFileSync(path.resolve(__dirname, '../src', rel), 'utf-8');

/**
 * Depth layering of obstacles vs the hero: an obstacle closer to the camera
 * than the hero (z > PLAYER_Z) is a passed obstacle and must be painted on top
 * of the hero until it leaves its track.
 */
describe('Obstacle vs hero draw order — pure layer split', () => {
  it('keeps the hero depth at z = 0.88', () => {
    expect(PLAYER_Z).toBe(0.88);
  });

  it('splits obstacles into the far layer (behind hero) and the near layer (in front)', () => {
    const obstacles = [
      { id: 1, z: 0.05 },
      { id: 2, z: 0.87 },
      { id: 3, z: 0.88 }, // same depth as the hero -> still behind
      { id: 4, z: 0.89 }, // just passed the hero -> front
      { id: 5, z: 0.95 },
      { id: 6, z: 1.04 },
    ];
    const { behind, front } = splitObstaclesByPlayerDepth(obstacles);
    expect(behind.map((o) => o.id)).toEqual([1, 2, 3]);
    expect(front.map((o) => o.id)).toEqual([4, 5, 6]);
  });

  it('handles empty and non-finite z safely', () => {
    expect(splitObstaclesByPlayerDepth([])).toEqual({ behind: [], front: [] });
    const { behind, front } = splitObstaclesByPlayerDepth([
      { id: 1, z: Number.NaN },
      { id: 2, z: 0.9 },
    ]);
    expect(behind.map((o) => o.id)).toEqual([1]);
    expect(front.map((o) => o.id)).toEqual([2]);
  });
});

describe('Obstacle vs hero draw order — renderer wiring', () => {
  const gameSrc = read('game.ts');
  const winterActorsSrc = read('winterActors.ts');
  const snowmanActorsSrc = read('snowmanActors.ts');

  it('draws obstacles in two passes around the hero in every skin', () => {
    expect(gameSrc).toContain('splitObstaclesByPlayerDepth');
    // Classic: this.drawObstacles(..., obstaclesBehind) + (..., obstaclesFront)
    const classicCalls = gameSrc.match(/this\.drawObstacles\(/g) ?? [];
    expect(classicCalls.length).toBeGreaterThanOrEqual(2);
    // Christmas + New Year share drawWinterObstacles: 2 calls per branch -> 4
    const winterCalls = gameSrc.match(/drawWinterObstacles\(/g) ?? [];
    expect(winterCalls.length).toBeGreaterThanOrEqual(4);
    // Winter/snowman skin: 2 calls
    const snowmanCalls = gameSrc.match(/drawSnowmanObstacles\(/g) ?? [];
    expect(snowmanCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps passed (cleared) obstacles drawn until the end of their track', () => {
    // Drawers must not hide gameplay-cleared obstacles; only shield-absorbed
    // ones disappear, while z > 1.05 is the natural end of the track.
    for (const src of [gameSrc, winterActorsSrc, snowmanActorsSrc]) {
      expect(src).toMatch(/obs\.absorbed \|\| obs\.z < 0\.02 \|\| obs\.z > 1\.05/);
      expect(src).not.toMatch(/obs\.cleared \|\| obs\.z < 0\.02/);
    }
  });
});
