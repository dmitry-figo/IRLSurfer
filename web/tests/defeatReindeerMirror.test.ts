import { describe, it, expect } from 'vitest';
import {
  BIG_ARC_X,
  DEFEAT_IMPACT_SEC,
  DEFEAT_PAUSE_SEC,
  DRAG_X,
  reindeerThrowDirection,
  reindeerThrowPose,
  defeatPose,
} from '../src/defeat';
import { GameState, ObstacleType } from '../src/game';

describe('Mirrored reindeer throws the hero to the right', () => {
  it('maps mirrored art to the rightward throw direction', () => {
    expect(reindeerThrowDirection(false)).toBe(-1);
    expect(reindeerThrowDirection(true)).toBe(1);
  });

  it('is an exact horizontal mirror of the direct throw', () => {
    for (let t = 0; t <= DEFEAT_PAUSE_SEC + 1e-9; t += 0.05) {
      const left = reindeerThrowPose(t, -1);
      const right = reindeerThrowPose(t, 1);
      expect(right.x).toBeCloseTo(-left.x, 9);
      expect(right.rotation).toBeCloseTo(-left.rotation, 9);
      expect(right.y).toBeCloseTo(left.y, 9);
      expect(right.phase).toBe(left.phase);
      expect(right.buried).toBeCloseTo(left.buried, 9);
    }
  });

  it('drags him toward the mirrored head then kicks him across to the right', () => {
    // dragged toward the head, which sits on the left in mirrored art
    const dragEnd = reindeerThrowPose(0.89, 1);
    expect(dragEnd.phase).toBe('drag');
    expect(dragEnd.x).toBeCloseTo(-DRAG_X, 2);
    expect(dragEnd.x).toBeLessThan(0);

    // kicked across the whole road to the right, ending head-first on the right
    const end = reindeerThrowPose(DEFEAT_PAUSE_SEC, 1);
    expect(end.phase).toBe('buried');
    expect(end.x).toBeCloseTo(-BIG_ARC_X, 6);
    expect(end.x).toBeGreaterThan(0.3);
    expect(Math.abs(end.rotation)).toBeGreaterThan(Math.PI - 0.3);
  });

  it('matches the mirrored reindeer on a New Year reindeer crash', () => {
    const crash = (mirrored: boolean) => {
      const state = new GameState();
      state.skin = 'newyear';
      state.obstacles = [
        { id: 1, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.88, cleared: false, mirrored },
      ];
      const outcome = state.update(0.016);
      expect(outcome.collision).toBe(true);
      expect(state.isGameOver).toBe(true);
      expect(state.defeatKind).toBe('reindeer-throw');
      expect(state.defeatMirrored).toBe(mirrored);
      return defeatPose(
        state.defeatKind,
        DEFEAT_PAUSE_SEC,
        reindeerThrowDirection(state.defeatMirrored),
      );
    };

    expect(crash(true).x).toBeGreaterThan(0.3);
    expect(crash(false).x).toBeLessThan(-0.3);

    // direction is reset on restart
    const state = new GameState();
    state.skin = 'newyear';
    state.obstacles = [
      { id: 2, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.88, cleared: false, mirrored: true },
    ];
    state.update(0.016);
    expect(state.defeatMirrored).toBe(true);
    state.restart();
    expect(state.defeatMirrored).toBe(false);
    // impact slide poses still start at the hit point
    expect(reindeerThrowPose(DEFEAT_IMPACT_SEC * 0.5, 1).x).toBeCloseTo(0, 4);
  });
});
