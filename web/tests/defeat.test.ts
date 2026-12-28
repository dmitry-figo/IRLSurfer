import { describe, it, expect } from 'vitest';
import {
  BIG_ARC_X,
  BOUNCE_END,
  BOUNCE_Y,
  CLASSIC_LAND_END,
  CLASSIC_ROTATION,
  CLASSIC_Y,
  DEFEAT_IMPACT_SEC,
  DEFEAT_PAUSE_SEC,
  DIZZY_STAR_COUNT,
  DRAG_X,
  DRAG_Y,
  GENERIC_SPEED,
  IMPACT_SLIDE_Z,
  LEAN_Y,
  SMALL_ARC_END,
  SMALL_ARC_X,
  TUMBLE_END,
  TUMBLE_SPINS,
  TUMBLE_Y,
  bounceBackPose,
  defeatAnimationFor,
  defeatPose,
  defeatSpeed,
  dizzyStars,
  impactLean,
  impactSlideZ,
  reindeerBiteAmount,
  reindeerKickAmount,
  reindeerThrowPose,
  sceneStillMoving,
  showsScorePanel,
  tumbleClassicPose,
  tumbleSnowPose,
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

  it('picks the defeat animation from the skin and the obstacle height', () => {
    // New Year reindeer stays as is
    expect(defeatAnimationFor('newyear', ObstacleType.HIGH_BEAM)).toBe('reindeer-throw');
    // Low hurdle: tumble into the snow, or onto the back on the snowless classic beach
    expect(defeatAnimationFor('newyear', ObstacleType.LOW_HURDLE)).toBe('tumble-snow');
    expect(defeatAnimationFor('christmas', ObstacleType.LOW_HURDLE)).toBe('tumble-snow');
    expect(defeatAnimationFor('winter', ObstacleType.LOW_HURDLE)).toBe('tumble-snow');
    expect(defeatAnimationFor('classic', ObstacleType.LOW_HURDLE)).toBe('tumble-classic');
    // High obstacles: bounce back onto the back (all skins, incl. New Year tree)
    for (const skin of ['classic', 'christmas', 'winter', 'newyear'] as const) {
      expect(defeatAnimationFor(skin, ObstacleType.TALL_BLOCK)).toBe('bounce-back');
    }
    for (const skin of ['classic', 'christmas', 'winter'] as const) {
      expect(defeatAnimationFor(skin, ObstacleType.HIGH_BEAM)).toBe('bounce-back');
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

describe('Low hurdle defeat: tumble over the obstacle', () => {
  const sample = (fn: (t: number) => { x: number; y: number; rotation: number; buried: number; stars: number; phase: string }, from: number, to: number, step = 0.01) => {
    const out = [];
    for (let t = from; t <= to + 1e-9; t += step) out.push(fn(t));
    return out;
  };

  it('snowy skins: tumbles forward over the hurdle and lands head-first in the snow', () => {
    const poses = sample(tumbleSnowPose, 0, DEFEAT_PAUSE_SEC);
    // impact lean first
    expect(tumbleSnowPose(0).phase).toBe('lean');
    expect(tumbleSnowPose(0.1).y).toBeGreaterThan(0);
    // flies forward (up the track) past the hurdle
    const peak = Math.max(...poses.map((p) => p.y));
    expect(peak).toBeGreaterThan(TUMBLE_Y);
    const tumble = poses.filter((p) => p.phase === 'tumble');
    expect(tumble[tumble.length - 1].y).toBeGreaterThan(LEAN_Y);
    // spinning clockwise (positive rotation, same direction as the impact lean),
    // ending head-down
    expect(tumble[0].rotation).toBeGreaterThan(0);
    for (let i = 1; i < tumble.length; i++) {
      expect(tumble[i].rotation).toBeGreaterThanOrEqual(tumble[i - 1].rotation - 1e-9);
    }
    expect(Math.max(...tumble.map((p) => p.rotation))).toBeGreaterThan(Math.PI * 2);
    const end = poses[poses.length - 1];
    expect(end.phase).toBe('buried');
    expect(end.buried).toBeCloseTo(1, 3);
    expect(end.stars).toBe(0);
    // upside down: +PI * TUMBLE_SPINS is an odd multiple of PI
    expect(Math.abs(end.rotation - Math.PI * TUMBLE_SPINS)).toBeLessThan(0.3);
    expect(Math.abs(Math.cos(end.rotation))).toBeCloseTo(1, 1);
    // head-first means the pose y settles ahead of the impact point
    expect(end.y).toBeGreaterThanOrEqual(TUMBLE_Y - 0.001);
    // legs/board keep flailing while buried
    const buried = poses.filter((p) => p.phase === 'buried');
    const rots = buried.map((p) => p.rotation);
    expect(Math.max(...rots) - Math.min(...rots)).toBeGreaterThan(0.05);
  });

  it('classic beach skin (no snow): flies over the hurdle and lands flat on the back with stars', () => {
    const poses = sample(tumbleClassicPose, 0, DEFEAT_PAUSE_SEC);
    const peak = Math.max(...poses.map((p) => p.y));
    expect(peak).toBeGreaterThan(CLASSIC_Y);
    const end = poses[poses.length - 1];
    expect(end.buried).toBe(0); // no snow to bury him
    expect(end.stars).toBe(1);
    expect(end.phase).toBe('down');
    expect(end.y).toBeCloseTo(CLASSIC_Y, 2);
    expect(Math.abs(end.rotation - CLASSIC_ROTATION)).toBeLessThan(0.15);
    // also rotates clockwise (positive), no reversal after the lean
    const tumble = poses.filter((p) => p.phase === 'tumble');
    for (let i = 1; i < tumble.length; i++) {
      expect(tumble[i].rotation).toBeGreaterThanOrEqual(tumble[i - 1].rotation - 1e-9);
    }
    // on his back with the head lower than the feet: cos(rotation) < 0
    expect(Math.cos(end.rotation)).toBeLessThan(-0.5);
    // stars only appear after landing
    expect(poses.filter((p) => p.phase !== 'down').every((p) => p.stars === 0)).toBe(true);
  });
});

describe('High obstacle defeat: bounce back and fall on the back', () => {
  it('bounces back towards the camera, ends supine with head lower and stars flying', () => {
    const start = bounceBackPose(0);
    expect(start.phase).toBe('lean');
    const poses = [];
    for (let t = 0; t <= DEFEAT_PAUSE_SEC + 1e-9; t += 0.01) poses.push(bounceBackPose(t));
    const bounced = poses.filter((p) => p.phase === 'bounce');
    expect(bounced.length).toBeGreaterThan(0);
    // moves back/down (towards the camera)
    for (let i = 1; i < bounced.length; i++) {
      expect(bounced[i].y).toBeLessThanOrEqual(bounced[i - 1].y + 0.01);
    }
    const end = poses[poses.length - 1];
    expect(end.phase).toBe('down');
    expect(end.buried).toBe(0);
    expect(end.stars).toBe(1);
    expect(end.y).toBeCloseTo(BOUNCE_Y, 2);
    expect(end.y).toBeLessThan(0); // lower on screen = closer to the camera
    // head lower than the pivot: cos(rotation) < 0
    expect(Math.cos(end.rotation)).toBeLessThan(-0.5);
    // near ground before landing, bounce arc is brief
    expect(Math.min(...bounced.map((p) => p.y))).toBeGreaterThanOrEqual(BOUNCE_Y - 0.01);
  });
});

describe('Fall speed: generic crashes 5x faster, reindeer untouched', () => {
  it('scales only generic falls and leaves the reindeer choreography at 1x', () => {
    expect(GENERIC_SPEED).toBe(5);
    expect(defeatSpeed('tumble-snow')).toBe(5);
    expect(defeatSpeed('tumble-classic')).toBe(5);
    expect(defeatSpeed('bounce-back')).toBe(5);
    expect(defeatSpeed('reindeer-throw')).toBe(1);
    expect(defeatSpeed('none')).toBe(1);
    // the reindeer pose is identical to its base timeline
    for (const t of [0.1, 0.5, 1.2, 2.0, 2.9]) {
      expect(defeatPose('reindeer-throw', t)).toEqual(reindeerThrowPose(t));
    }
  });

  it('generic contact and falls complete in ~1/5 of the base time', () => {
    // contact lean is done at DEFEAT_IMPACT_SEC / 5 = 0.06 s
    expect(defeatPose('tumble-snow', 0.03).phase).toBe('lean');
    expect(defeatPose('tumble-snow', 0.061).phase).toBe('tumble');
    // falls finished 5x earlier
    expect(defeatPose('tumble-snow', TUMBLE_END / 5 + 0.01).phase).toBe('buried');
    expect(defeatPose('tumble-classic', CLASSIC_LAND_END / 5 + 0.01).phase).toBe('down');
    expect(defeatPose('bounce-back', BOUNCE_END / 5 + 0.01).phase).toBe('down');
    // equals the base timeline sampled 5x faster
    expect(defeatPose('tumble-snow', 0.1)).toEqual(tumbleSnowPose(0.5));
    expect(defeatPose('tumble-classic', 0.1)).toEqual(tumbleClassicPose(0.5));
    expect(defeatPose('bounce-back', 0.1)).toEqual(bounceBackPose(0.5));
  });
});

describe('Dizzy stars', () => {
  it('orbits several stars around the head in a flattened ellipse, moving over time', () => {
    const a = dizzyStars(0);
    expect(a).toHaveLength(DIZZY_STAR_COUNT);
    const b = dizzyStars(0.4);
    for (let i = 0; i < a.length; i++) {
      expect(Math.hypot(a[i].x, a[i].y)).toBeGreaterThan(0.4);
      expect(Math.abs(a[i].y)).toBeLessThanOrEqual(Math.abs(a[i].x) + 0.5);
      expect(a[i].angle).not.toBeCloseTo(b[i].angle, 3);
    }
    // stars are spread around the orbit, not stacked
    const angles = a.map((s) => s.angle % (Math.PI * 2)).sort((x, y) => x - y);
    for (let i = 1; i < angles.length; i++) {
      expect(angles[i] - angles[i - 1]).toBeGreaterThan(0.4);
    }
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

  it('finishes the contact slide 5x faster for generic crashes', () => {
    const state = new GameState();
    state.skin = 'winter';
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.88, cleared: false },
    ];
    expect(state.update(0.016).collision).toBe(true);
    expect(state.defeatKind).toBe('tumble-snow');
    const afterHit = state.obstacles[0].z;
    state.update(0.07); // contact (0.3 / 5 = 0.06 s) is already done
    const slid = state.obstacles[0].z;
    expect(slid).toBeGreaterThan(afterHit);
    state.update(0.1);
    expect(state.obstacles[0].z).toBe(slid); // frozen afterwards
  });

  it('selects the obstacle-specific defeat animation on collision', () => {
    const runInto = (skin: 'classic' | 'christmas' | 'winter' | 'newyear', type: ObstacleType) => {
      const state = new GameState();
      state.skin = skin;
      state.obstacles = [{ id: 1, lane: 0, type, z: 0.88, cleared: false }];
      const outcome = state.update(0.016);
      expect(outcome.collision).toBe(true);
      return state.defeatKind;
    };
    expect(runInto('classic', ObstacleType.LOW_HURDLE)).toBe('tumble-classic');
    expect(runInto('winter', ObstacleType.LOW_HURDLE)).toBe('tumble-snow');
    expect(runInto('christmas', ObstacleType.LOW_HURDLE)).toBe('tumble-snow');
    expect(runInto('classic', ObstacleType.HIGH_BEAM)).toBe('bounce-back');
    expect(runInto('winter', ObstacleType.TALL_BLOCK)).toBe('bounce-back');
    expect(runInto('newyear', ObstacleType.HIGH_BEAM)).toBe('reindeer-throw');
    expect(runInto('newyear', ObstacleType.TALL_BLOCK)).toBe('bounce-back');
  });
});
