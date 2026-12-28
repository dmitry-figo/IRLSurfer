/**
 * Defeat choreography: on a crash the run stops, the current scene stays
 * frozen (the road does not move) while ambient animation keeps playing for a
 * short pause; only then the score panel appears. Skins with their own defeat
 * animation play it during that pause. Pure logic, no DOM, unit-testable.
 */

import { Skin } from './skins';

/** Seconds the scene stays visible (paused) before the score panel appears. */
export const DEFEAT_PAUSE_SEC = 3.0;

/**
 * Impact slide-in: right after the hit the scene keeps gliding a tiny bit
 * further into the obstacle so the hero visibly leans onto it before the
 * road freezes for the defeat pause.
 */
export const DEFEAT_IMPACT_SEC = 0.3;
/** How far obstacles/coins may still advance (in track depth z) during the impact. */
export const IMPACT_SLIDE_Z = 0.08;

export type DefeatAnimation = 'none' | 'reindeer-throw';
export type DefeatPhase = 'none' | 'lean' | 'drag' | 'smallArc' | 'bigArc' | 'buried';

export interface DefeatPose {
  /** Horizontal offset from the impact point, fraction of scene width (negative = backwards). */
  x: number;
  /** Height above the snow, fraction of scene height (positive = up). */
  y: number;
  /** Body rotation in radians (|PI| = head-first upside down). */
  rotation: number;
  /** 0..1 how deep the player is buried in the snowdrift. */
  buried: number;
  phase: DefeatPhase;
}

/** Reindeer-throw timeline keyframes (seconds from the hit). */
export const DRAG_END = 0.9;
export const SMALL_ARC_END = 1.5;
export const BIG_ARC_END = 2.7;

/** Leaning onto the reindeer during the impact slide. */
export const LEAN_Y = 0.045;
export const LEAN_ROTATION = 0.3;

/** Muzzle/teeth drag: the reindeer pulls Ded Moroz forward (into the track). */
export const DRAG_X = 0.03;
export const DRAG_Y = 0.13;

/** Small teeth throw: from the dragged point back to the reindeer's tail. */
export const SMALL_ARC_X = -0.1;
export const SMALL_ARC_HEIGHT = 0.04;

/** Big kick arc: across the whole road, head-first into the far snowdrift. */
export const BIG_ARC_X = -0.42;
export const BIG_ARC_HEIGHT = 0.36;

/** Hind-leg kick stroke window around the moment Ded Moroz reaches the tail. */
export const KICK_START = 1.45;
export const KICK_PEAK = 1.6;
export const KICK_END = 1.95;

/** Muzzle bite window: clamps during the drag, lets go during the small arc. */
export const BITE_START = 0.12;
export const BITE_GRAB = 0.4;
export const BITE_RELEASE_START = DRAG_END;
export const BITE_RELEASE_END = DRAG_END + 0.2;

/**
 * Which defeat animation fits this skin + obstacle.
 * Russian New Year: crashing into the reindeer (duck gate) triggers the
 * teeth-throw / hind-leg-kick scene.
 */
export function defeatAnimationFor(skin: Skin, obstacleType: string): DefeatAnimation {
  if (skin === 'newyear' && obstacleType === 'HIGH_BEAM') return 'reindeer-throw';
  return 'none';
}

/** True once the defeat pause has fully elapsed and the score panel may show. */
export function showsScorePanel(defeatElapsed: number): boolean {
  return defeatElapsed >= DEFEAT_PAUSE_SEC;
}

/** True while the scene still glides into the impact (road keeps moving). */
export function sceneStillMoving(defeatElapsed: number): boolean {
  return defeatElapsed < DEFEAT_IMPACT_SEC;
}

/**
 * 0..1 how strongly the hero leans onto the obstacle: eases in during the
 * impact slide and stays leaned for the rest of the frozen pause (so the
 * contact stays readable for every skin, not only the New Year one).
 */
export function impactLean(defeatElapsed: number): number {
  if (defeatElapsed <= 0) return 0;
  if (defeatElapsed >= DEFEAT_IMPACT_SEC) return 1;
  const u = defeatElapsed / DEFEAT_IMPACT_SEC;
  return 1 - (1 - u) * (1 - u);
}

/** Depth (z) by which obstacles/coins advance during one update of the impact. */
export function impactSlideZ(prevElapsed: number, elapsed: number): number {
  const p0 = Math.max(0, Math.min(1, prevElapsed / DEFEAT_IMPACT_SEC));
  const p1 = Math.max(0, Math.min(1, elapsed / DEFEAT_IMPACT_SEC));
  return (p1 - p0) * IMPACT_SLIDE_Z;
}

/** 0..1 muzzle bite strength (used to dip the reindeer head while it drags). */
export function reindeerBiteAmount(elapsed: number): number {
  if (elapsed <= BITE_START || elapsed >= BITE_RELEASE_END) return 0;
  if (elapsed < BITE_GRAB) return (elapsed - BITE_START) / (BITE_GRAB - BITE_START);
  if (elapsed <= BITE_RELEASE_START) return 1;
  return 1 - (elapsed - BITE_RELEASE_START) / (BITE_RELEASE_END - BITE_RELEASE_START);
}

/** Pose of Ded Moroz during the New Year reindeer defeat. */
export function reindeerThrowPose(elapsed: number): DefeatPose {
  const t = Math.max(0, Math.min(elapsed, DEFEAT_PAUSE_SEC));

  if (t < DEFEAT_IMPACT_SEC) {
    // 1. He crashes and leans onto the reindeer (impact slide-in).
    const u = t / DEFEAT_IMPACT_SEC;
    const e = 1 - (1 - u) * (1 - u);
    return {
      x: 0,
      y: LEAN_Y * e,
      rotation: LEAN_ROTATION * e,
      buried: 0,
      phase: 'lean',
    };
  }
  if (t < DRAG_END) {
    // 2. The reindeer grabs him by the coat/teeth and drags him forward
    //    (further into the track) while still moving itself.
    const u = (t - DEFEAT_IMPACT_SEC) / (DRAG_END - DEFEAT_IMPACT_SEC);
    const e = u * u * (3 - 2 * u);
    return {
      x: DRAG_X * e,
      y: LEAN_Y + (DRAG_Y - LEAN_Y) * e + 0.012 * Math.sin(u * Math.PI),
      rotation: LEAN_ROTATION + (0.12 - LEAN_ROTATION) * e,
      buried: 0,
      phase: 'drag',
    };
  }
  if (t < SMALL_ARC_END) {
    // 3. Still moving, it flings him backwards along a small arc until he
    //    levels with the fluffy tail.
    const u = (t - DRAG_END) / (SMALL_ARC_END - DRAG_END);
    return {
      x: DRAG_X + (SMALL_ARC_X - DRAG_X) * u,
      y: DRAG_Y * (1 - u) + 4 * SMALL_ARC_HEIGHT * u * (1 - u),
      rotation: 0.12 * (1 - u) - 0.45 * Math.sin(u * Math.PI),
      buried: 0,
      phase: 'smallArc',
    };
  }
  if (t < BIG_ARC_END) {
    // 4. The hind legs kick right away: he sails in a big arc across the
    //    whole road, turning over to fall head-first.
    const u = (t - SMALL_ARC_END) / (BIG_ARC_END - SMALL_ARC_END);
    return {
      x: SMALL_ARC_X + (BIG_ARC_X - SMALL_ARC_X) * u,
      y: 4 * BIG_ARC_HEIGHT * u * (1 - u),
      rotation: -Math.PI * u,
      buried: 0,
      phase: 'bigArc',
    };
  }
  // 5. Sunk head-first: head and torso are hidden in the snow, only the legs
  //    with the board stick out and keep flailing until the score panel shows.
  const v = (t - BIG_ARC_END) / Math.max(1e-6, DEFEAT_PAUSE_SEC - BIG_ARC_END);
  const w = Math.max(0, t - BIG_ARC_END);
  return {
    x: BIG_ARC_X,
    y: 0.006 * Math.abs(Math.sin(w * 22)),
    rotation: -Math.PI + 0.16 * Math.sin(w * 26),
    buried: Math.min(1, 0.6 + 0.4 * v),
    phase: 'buried',
  };
}

/** Pose for an arbitrary defeat animation kind. */
export function defeatPose(kind: DefeatAnimation, elapsed: number): DefeatPose {
  if (kind === 'reindeer-throw') return reindeerThrowPose(elapsed);
  // Other skins have no choreography: the hero just stays leaned onto the obstacle.
  return { x: 0, y: 0, rotation: 0, buried: 0, phase: 'none' };
}

/** 0..1 strength of the reindeer hind-leg kick stroke (0 = planted). */
export function reindeerKickAmount(elapsed: number): number {
  if (elapsed <= KICK_START || elapsed >= KICK_END) return 0;
  if (elapsed <= KICK_PEAK) {
    return (elapsed - KICK_START) / (KICK_PEAK - KICK_START);
  }
  return 1 - (elapsed - KICK_PEAK) / (KICK_END - KICK_PEAK);
}
