import { describe, it, expect } from 'vitest';
import {
  BIG_ARC_X,
  DEFEAT_IMPACT_SEC,
  DEFEAT_PAUSE_SEC,
  DRAG_X,
  DRAG_Y,
  IMPACT_SLIDE_Z,
  SMALL_ARC_END,
  SMALL_ARC_X,
  defeatAnimationFor,
  defeatPose,
  impactLean,
  impactSlideZ,
  reindeerBiteAmount,
  reindeerKickAmount,
  reindeerThrowPose,
  sceneStillMoving,
  showsScorePanel,
} from '../src/defeat';
import { GameState, ObstacleType } from '../src/game';

describe('Defeat pause before score panel', () => {
  it('keeps the scene paused for ~3 seconds before the summary panel', () => {
    expect(DEFEAT_PAUSE_SEC).toBeGreaterThanOrEqual(2.8);
    expect(DEFEAT_PAUSE_SEC).toBeLessThanOrEqual(3.2);
    expect(showsScorePanel(0)).toBe(false);
    expect(showsScorePanel(DEFEAT_PAUSE_SEC - 0.01)).toBe(false);
    expect(showsScorePanel(DEFEAT_PAUSE_SEC)).toBe(true);
    expect(showsScorePanel(DEFEAT_PAUSE_SEC + 1)).toBe(true);
  });

  it('picks the reindeer throw only for the New Year reindeer collision', () => {
    expect(defeatAnimationFor('newyear', ObstacleType.HIGH_BEAM)).toBe('reindeer-throw');
    expect(defeatAnimationFor('newyear', ObstacleType.LOW_HURDLE)).toBe('none');
    expect(defeatAnimationFor('newyear', ObstacleType.TALL_BLOCK)).toBe('none');
    for (const skin of ['classic', 'christmas', 'winter'] as const) {
      expect(defeatAnimationFor(skin, ObstacleType.HIGH_BEAM)).toBe('none');
    }
    expect(defeatPose('none', 1).phase).toBe('none');
  });
});

describe('New Year reindeer throw choreography', () => {
  const sample = (from: number, to: number, step = 0.01) => {
    const out = [];
    for (let t = from; t <= to + 1e-9; t += step) out.push(reindeerThrowPose(t));
    return out;
  };

  it('starts at the impact point and ends head-first in a snowdrift', () => {
    const start = reindeerThrowPose(0);
    expect(start.x).toBe(0);
    expect(start.y).toBe(0);
    expect(start.buried).toBe(0);

    const end = reindeerThrowPose(DEFEAT_PAUSE_SEC);
    expect(end.phase).toBe('buried');
    expect(end.x).toBeCloseTo(BIG_ARC_X, 6);
    expect(end.y).toBeLessThan(0.01);
    expect(Math.abs(end.rotation)).toBeGreaterThan(Math.PI - 0.3);
    expect(Math.abs(end.rotation)).toBeLessThan(Math.PI + 0.3);
    expect(end.buried).toBe(1);
  });

  it('drags Ded Moroz forward by the muzzle, flings him back to the tail, then kicks him across the road', () => {
    const poses = sample(0, DEFEAT_PAUSE_SEC);
    // 1. The reindeer drags him forward (up the track) while biting.
    const dragged = poses.filter((p) => p.phase === 'drag');
    expect(dragged.length).toBeGreaterThan(0);
    const dragEnd = dragged[dragged.length - 1];
    expect(dragEnd.x).toBeGreaterThan(0);
    expect(dragEnd.x).toBeCloseTo(DRAG_X, 3);
    expect(dragEnd.y).toBeGreaterThan(DRAG_Y * 0.9);
    expect(dragged[dragged.length - 1].x).toBeGreaterThan(dragged[0].x);

    // 2. Small arc: thrown backwards from the dragged point to the tail.
    const small = poses.filter((p) => p.phase === 'smallArc');
    expect(small.length).toBeGreaterThan(0);
    for (let i = 1; i < small.length; i++) {
      expect(small[i].x).toBeLessThanOrEqual(small[i - 1].x + 1e-9);
    }
    const atTail = poses.find((p) => p.phase === 'bigArc')!;
    expect(atTail.x).toBeCloseTo(SMALL_ARC_X, 6);
    expect(atTail.y).toBeLessThan(0.01);

    // 3. Big arc: kicked further back across the whole road, flipping head-first.
    for (let i = 1; i < poses.length; i++) {
      if (poses[i].phase === 'bigArc') {
        expect(poses[i].x).toBeLessThanOrEqual(poses[i - 1].x + 1e-9);
      }
    }
    const smallPeak = Math.max(...small.map((p) => p.y));
    const bigPeak = Math.max(...poses.filter((p) => p.phase === 'bigArc').map((p) => p.y));
    expect(smallPeak).toBeGreaterThan(0);
    expect(bigPeak).toBeGreaterThan(smallPeak * 2);
    expect(BIG_ARC_X).toBeLessThan(SMALL_ARC_X);
    expect(SMALL_ARC_X - BIG_ARC_X).toBeGreaterThan(0.25);
    expect(Math.abs(atTail.rotation)).toBeLessThan(0.2);
    expect(Math.abs(poses[poses.length - 1].rotation)).toBeGreaterThan(Math.PI - 0.3);
  });

  it('flails only the legs with the board once buried in the snow', () => {
    const buried = sample(DEFEAT_PAUSE_SEC - 0.28, DEFEAT_PAUSE_SEC, 0.02).filter(
      (p) => p.phase === 'buried',
    );
    expect(buried.length).toBeGreaterThan(2);
    const rotations = buried.map((p) => p.rotation);
    expect(Math.max(...rotations) - Math.min(...rotations)).toBeGreaterThan(0.05);
    for (const p of buried) expect(p.x).toBeCloseTo(BIG_ARC_X, 6);
  });

  it('moves continuously without teleporting between frames', () => {
    const poses = sample(0, DEFEAT_PAUSE_SEC);
    for (let i = 1; i < poses.length; i++) {
      expect(Math.abs(poses[i].x - poses[i - 1].x)).toBeLessThan(0.02);
      expect(Math.abs(poses[i].y - poses[i - 1].y)).toBeLessThan(0.03);
    }
  });

  it('kicks with the hind legs right when Ded Moroz reaches the tail', () => {
    expect(reindeerKickAmount(0.3)).toBe(0);
    expect(reindeerKickAmount(SMALL_ARC_END - 0.1)).toBe(0);
    expect(reindeerKickAmount(SMALL_ARC_END + 0.1)).toBeGreaterThan(0.8);
    expect(reindeerKickAmount(2.4)).toBe(0);
  });

  it('bites and drags with the muzzle, then lets go during the throw', () => {
    expect(reindeerBiteAmount(0)).toBe(0);
    expect(reindeerBiteAmount(0.5)).toBe(1);
    expect(reindeerBiteAmount(0.8)).toBe(1);
    expect(reindeerBiteAmount(1.25)).toBe(0);
  });
});

describe('Impact slide-in before the scene freezes', () => {
  it('keeps the scene moving briefly after the hit while the hero leans onto the obstacle', () => {
    expect(sceneStillMoving(0)).toBe(true);
    expect(sceneStillMoving(DEFEAT_IMPACT_SEC - 0.001)).toBe(true);
    expect(sceneStillMoving(DEFEAT_IMPACT_SEC)).toBe(false);
    expect(impactLean(0)).toBe(0);
    expect(impactLean(DEFEAT_IMPACT_SEC * 0.5)).toBeGreaterThan(0.5);
    // stays leaned onto the obstacle for the whole frozen pause
    expect(impactLean(DEFEAT_IMPACT_SEC)).toBe(1);
    expect(impactLean(DEFEAT_PAUSE_SEC)).toBe(1);
  });

  it('advances obstacles only a little during the impact, then never again', () => {
    expect(impactSlideZ(0, 0.1)).toBeGreaterThan(0);
    expect(impactSlideZ(0, DEFEAT_IMPACT_SEC)).toBeCloseTo(IMPACT_SLIDE_Z, 6);
    expect(impactSlideZ(DEFEAT_IMPACT_SEC, DEFEAT_IMPACT_SEC + 0.1)).toBe(0);
    expect(impactSlideZ(0.2, 0.25) + impactSlideZ(0.25, 0.3)).toBeLessThanOrEqual(
      IMPACT_SLIDE_Z + 1e-9,
    );
  });
});

describe('GameState defeat flow', () => {
  it('freezes the run, keeps animating and reveals the panel after the pause', () => {
    const state = new GameState();
    state.skin = 'newyear';
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.88, cleared: false },
    ];

    const outcome = state.update(0.016);
    expect(outcome.collision).toBe(true);
    expect(state.isGameOver).toBe(true);
    expect(state.defeatKind).toBe('reindeer-throw');
    expect(state.defeatElapsed).toBe(0);
    expect(showsScorePanel(state.defeatElapsed)).toBe(false);

    state.particles = [
      { x: 0, y: 0, vx: 40, vy: 0, color: '#fff', size: 3, life: 0, maxLife: 5 },
    ];
    const zAfterHit = state.obstacles[0].z;
    for (let i = 0; i < 301; i++) state.update(0.01);
    expect(state.defeatElapsed).toBeCloseTo(3.01, 2);
    expect(showsScorePanel(state.defeatElapsed)).toBe(true);
    expect(state.particles[0].x).toBeGreaterThan(0); // other animation kept going
    // the obstacle slid into the hero during the impact, then froze
    expect(state.obstacles[0].z).toBeGreaterThan(zAfterHit);
    expect(state.obstacles[0].z).toBeLessThanOrEqual(zAfterHit + IMPACT_SLIDE_Z + 1e-6);
    const frozenZ = state.obstacles[0].z;
    for (let i = 0; i < 50; i++) state.update(0.01);
    expect(state.obstacles[0].z).toBe(frozenZ);

    state.restart();
    expect(state.defeatElapsed).toBe(0);
    expect(state.defeatKind).toBe('none');
    expect(showsScorePanel(state.defeatElapsed)).toBe(false);
  });

  it('does not let a jump skip the defeat pause', () => {
    const state = new GameState();
    state.isGameOver = true;
    state.defeatElapsed = 0.5;
    state.score = 42;
    state.jump();
    expect(state.isGameOver).toBe(true);
    expect(state.score).toBe(42);

    state.defeatElapsed = DEFEAT_PAUSE_SEC;
    state.jump();
    expect(state.isGameOver).toBe(false);
    expect(state.score).toBe(0);
  });
});
