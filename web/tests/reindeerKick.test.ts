import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GameState, ObstacleType } from '../src/game';
import { reindeerHitMotion } from '../src/winterActors';

/**
 * In the New Year winter skin only the reindeer the player actually crashed
 * into may kick and bite; all other reindeer on the scene keep grazing.
 */
describe('Reindeer kick: only the crashed-into reindeer reacts', () => {
  it('applies the motion to the hit obstacle only', () => {
    expect(reindeerHitMotion(7, 7, 0.8)).toBe(0.8);
    expect(reindeerHitMotion(8, 7, 0.8)).toBe(0);
    expect(reindeerHitMotion(7, null, 0.8)).toBe(0);
    expect(reindeerHitMotion(7, 7, 0)).toBe(0);
  });

  it('remembers exactly which obstacle caused the defeat', () => {
    const state = new GameState();
    state.skin = 'newyear';
    state.obstacles = [
      { id: 11, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.88, cleared: false, mirrored: false },
      { id: 12, lane: 1, type: ObstacleType.HIGH_BEAM, z: 0.5, cleared: false, mirrored: true },
    ];
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(true);
    expect(state.defeatKind).toBe('reindeer-throw');
    expect(state.defeatObstacleId).toBe(11);
    expect(state.defeatMirrored).toBe(false);
  });

  it('keeps one crash cause when two obstacles share the collision frame', () => {
    const state = new GameState();
    state.skin = 'newyear';
    state.obstacles = [
      { id: 21, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.87, cleared: false, mirrored: true },
      { id: 22, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.92, cleared: false, mirrored: false },
    ];
    state.update(0.001);
    // Obstacles are updated from the nearest to the farthest, so the front one hits first.
    expect(state.defeatObstacleId).toBe(22);
    expect(state.defeatMirrored).toBe(false);
  });

  it('resets the hit obstacle id on restart', () => {
    const state = new GameState();
    state.skin = 'newyear';
    state.obstacles = [
      { id: 31, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.88, cleared: false },
    ];
    state.update(0.001);
    expect(state.defeatObstacleId).toBe(31);
    state.restart();
    expect(state.defeatObstacleId).toBeNull();
  });

  it('wires the hit id through the renderer', () => {
    const read = (rel: string): string =>
      readFileSync(path.resolve(__dirname, '../src', rel), 'utf-8');
    const gameSrc = read('game.ts');
    const actorsSrc = read('winterActors.ts');
    expect(gameSrc).toContain('this.state.defeatObstacleId');
    expect((gameSrc.match(/reindeerHitId/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(actorsSrc).toMatch(/reindeerHitMotion\(\s*obs\.id,\s*reindeerHitId,\s*reindeerKick\s*\)/);
    expect(actorsSrc).toMatch(/reindeerHitMotion\(\s*obs\.id,\s*reindeerHitId,\s*reindeerBite\s*\)/);
  });
});
