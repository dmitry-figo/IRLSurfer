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
export const IMPACT_SLIDE_Z = 0.1;

export type DefeatAnimation =
  | 'none'
  | 'reindeer-throw'
  | 'tumble-snow'
  | 'tumble-classic'
  | 'bounce-back';

export type DefeatPhase =
  | 'none'
  | 'lean'
  | 'drag'
  | 'smallArc'
  | 'bigArc'
  | 'buried'
  | 'tumble'
  | 'bounce'
  | 'down';

export interface DefeatPose {
  /** Horizontal offset from the impact point, fraction of scene width (negative = backwards). */
  x: number;
  /** Height above the snow, fraction of scene height (positive = up). */
  y: number;
  /** Body rotation in radians (|PI| = head-first upside down). */
  rotation: number;
  /** 0..1 how deep the player is buried in the snowdrift. */
  buried: number;
  /** 0..1 how strongly the dizzy stars are shown around the head. */
  stars: number;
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

/** Low hurdle (snowy skins): tumble over the obstacle and land head-first in the snow ahead. */
export const TUMBLE_END = 1.5;
export const TUMBLE_Y = 0.16;
export const TUMBLE_ARC_HEIGHT = 0.14;
export const TUMBLE_SPINS = 3; // rotation +3*PI = 1.5 clockwise flips, ending head-down

/** Low hurdle (classic beach skin, no snow): fly over and land flat on the back. */
export const CLASSIC_LAND_END = 1.2;
export const CLASSIC_Y = 0.1;
export const CLASSIC_ARC_HEIGHT = 0.12;
export const CLASSIC_ROTATION = 2.3;

/** High obstacle: bounce back towards the camera and land on the back. */
export const BOUNCE_END = 1.0;
export const BOUNCE_Y = -0.1; // negative = down-screen = closer to the camera

export const BOUNCE_ARC_HEIGHT = 0.035;
export const BOUNCE_ROTATION = 2.35;

/** Dizzy stars orbiting the head after landing on the back. */
export const DIZZY_STAR_COUNT = 5;
export const DIZZY_STAR_SPEED = 4.6;

/**
 * Generic crashes (contact slide + tumble/bounce fall) play 5x faster than the
 * base timeline. The New Year reindeer choreography is not affected.
 */
export const GENERIC_SPEED = 5;

/** Time scale of a defeat animation: 5x for generic falls, 1x for the reindeer. */
export function defeatSpeed(kind: DefeatAnimation): number {
  return kind === 'tumble-snow' || kind === 'tumble-classic' || kind === 'bounce-back'
    ? GENERIC_SPEED
    : 1;
}

/**
 * Which defeat animation fits this skin + obstacle.
 * - Russian New Year + reindeer (HIGH_BEAM): teeth-throw / hind-leg-kick scene.
 * - Low hurdle: tumble over it and fall head-first into the snow; the classic
 *   beach skin has no snow, so there he just lands flat on his back.
 * - High obstacles (and the tall block): bounce back and fall on the back.
 */
export function defeatAnimationFor(skin: Skin, obstacleType: string): DefeatAnimation {
  if (skin === 'newyear' && obstacleType === 'HIGH_BEAM') return 'reindeer-throw';
  if (obstacleType === 'LOW_HURDLE') {
    return skin === 'classic' ? 'tumble-classic' : 'tumble-snow';
  }
  return 'bounce-back';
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

/** Lean onto the obstacle during the impact slide-in. */
function leanPose(t: number): DefeatPose {
  const u = t / DEFEAT_IMPACT_SEC;
  const e = 1 - (1 - u) * (1 - u);
  return {
    x: 0,
    y: LEAN_Y * e,
    rotation: LEAN_ROTATION * e,
    buried: 0,
    stars: 0,
    phase: 'lean',
  };
}

/**
 * Direction the reindeer flings the hero: -1 = left (direct art, head on the
 * right), +1 = right (mirrored art, head on the left).
 */
export type ThrowDirection = -1 | 1;

/** Throw direction that matches the reindeer art: mirrored art kicks right. */
export function reindeerThrowDirection(mirrored: boolean): ThrowDirection {
  return mirrored ? 1 : -1;
}

/** Pose of Ded Moroz during the New Year reindeer defeat. */
export function reindeerThrowPose(elapsed: number, direction: ThrowDirection = -1): DefeatPose {
  const pose = reindeerThrowPoseDirect(elapsed);
  // Mirrored art flips the whole choreography: he flies and flips to the right.
  if (direction === 1) return { ...pose, x: -pose.x, rotation: -pose.rotation };
  return pose;
}

/** Base choreography for the direct (non-mirrored) reindeer, kicked to the left. */
function reindeerThrowPoseDirect(elapsed: number): DefeatPose {
  const t = Math.max(0, Math.min(elapsed, DEFEAT_PAUSE_SEC));

  if (t < DEFEAT_IMPACT_SEC) {
    // 1. He crashes and leans onto the reindeer (impact slide-in).
    return leanPose(t);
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
      stars: 0,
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
      stars: 0,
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
      stars: 0,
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
    stars: 0,
    phase: 'buried',
  };
}

/** Low hurdle on snowy skins: he tumbles over it and lands head-first in the snow ahead. */
export function tumbleSnowPose(elapsed: number): DefeatPose {
  const t = Math.max(0, Math.min(elapsed, DEFEAT_PAUSE_SEC));
  if (t < DEFEAT_IMPACT_SEC) return leanPose(t);
  if (t < TUMBLE_END) {
    const u = (t - DEFEAT_IMPACT_SEC) / (TUMBLE_END - DEFEAT_IMPACT_SEC);
    const e = u * u * (3 - 2 * u);
    // Clockwise (positive canvas rotation), continuing the lean direction from the hit.
    const endRotation = Math.PI * TUMBLE_SPINS;
    return {
      x: 0,
      y: LEAN_Y + (TUMBLE_Y - LEAN_Y) * u + 4 * TUMBLE_ARC_HEIGHT * u * (1 - u),
      rotation: LEAN_ROTATION + (endRotation - LEAN_ROTATION) * e,
      buried: 0,
      stars: 0,
      phase: 'tumble',
    };
  }
  const w = Math.max(0, t - TUMBLE_END);
  const v = w / Math.max(1e-6, DEFEAT_PAUSE_SEC - TUMBLE_END);
  return {
    x: 0,
    y: TUMBLE_Y + 0.006 * Math.abs(Math.sin(w * 22)),
    rotation: Math.PI * TUMBLE_SPINS + 0.16 * Math.sin(w * 26),
    buried: Math.min(1, 0.6 + 0.4 * v),
    stars: 0,
    phase: 'buried',
  };
}

/** Low hurdle on the classic beach skin (no snow): he flies over and lands flat on his back. */
export function tumbleClassicPose(elapsed: number): DefeatPose {
  const t = Math.max(0, Math.min(elapsed, DEFEAT_PAUSE_SEC));
  if (t < DEFEAT_IMPACT_SEC) return leanPose(t);
  if (t < CLASSIC_LAND_END) {
    const u = (t - DEFEAT_IMPACT_SEC) / (CLASSIC_LAND_END - DEFEAT_IMPACT_SEC);
    const e = u * u * (3 - 2 * u);
    return {
      x: 0,
      y: LEAN_Y + (CLASSIC_Y - LEAN_Y) * u + 4 * CLASSIC_ARC_HEIGHT * u * (1 - u),
      rotation: LEAN_ROTATION + (CLASSIC_ROTATION - LEAN_ROTATION) * e,
      buried: 0,
      stars: 0,
      phase: 'tumble',
    };
  }
  const w = Math.max(0, t - CLASSIC_LAND_END);
  return {
    x: 0,
    y: CLASSIC_Y,
    rotation: CLASSIC_ROTATION + 0.09 * Math.exp(-w * 5) * Math.sin(w * 16),
    buried: 0,
    stars: 1,
    phase: 'down',
  };
}

/** High obstacle: he bounces back towards the camera and falls flat on his back, head lower. */
export function bounceBackPose(elapsed: number): DefeatPose {
  const t = Math.max(0, Math.min(elapsed, DEFEAT_PAUSE_SEC));
  if (t < DEFEAT_IMPACT_SEC) return leanPose(t);
  if (t < BOUNCE_END) {
    const u = (t - DEFEAT_IMPACT_SEC) / (BOUNCE_END - DEFEAT_IMPACT_SEC);
    const e = u * u * (3 - 2 * u);
    const f = 1 - (1 - u) * (1 - u);
    return {
      x: 0,
      y: LEAN_Y + (BOUNCE_Y - LEAN_Y) * e + 4 * BOUNCE_ARC_HEIGHT * u * (1 - u),
      rotation: LEAN_ROTATION + (BOUNCE_ROTATION - LEAN_ROTATION) * f,
      buried: 0,
      stars: 0,
      phase: 'bounce',
    };
  }
  const w = Math.max(0, t - BOUNCE_END);
  return {
    x: 0,
    y: BOUNCE_Y,
    rotation: BOUNCE_ROTATION + 0.09 * Math.exp(-w * 5) * Math.sin(w * 16),
    buried: 0,
    stars: 1,
    phase: 'down',
  };
}

/** Pose for an arbitrary defeat animation kind. */
export function defeatPose(
  kind: DefeatAnimation,
  elapsed: number,
  direction: ThrowDirection = -1,
): DefeatPose {
  if (kind === 'reindeer-throw') return reindeerThrowPose(elapsed, direction);
  // Generic falls (and the lean-in contact) run 5x faster.
  const t = elapsed * defeatSpeed(kind);
  if (kind === 'tumble-snow') return tumbleSnowPose(t);
  if (kind === 'tumble-classic') return tumbleClassicPose(t);
  if (kind === 'bounce-back') return bounceBackPose(t);
  // No choreography: the hero just leans onto the obstacle.
  const clamped = Math.max(0, Math.min(t, DEFEAT_PAUSE_SEC));
  if (clamped < DEFEAT_IMPACT_SEC) return leanPose(clamped);
  return {
    x: 0,
    y: LEAN_Y,
    rotation: LEAN_ROTATION,
    buried: 0,
    stars: 0,
    phase: 'none',
  };
}

export interface DizzyStar {
  /** Angle on the orbit (radians, grows with elapsed). */
  angle: number;
  /** Unit offset on the flattened orbit ellipse around the head. */
  x: number;
  y: number;
  /** Relative star size (pulsates slightly). */
  size: number;
}

/** Dizzy stars circling the head after landing on the back. */
export function dizzyStars(elapsed: number, count = DIZZY_STAR_COUNT): DizzyStar[] {
  const out: DizzyStar[] = [];
  for (let i = 0; i < count; i++) {
    const angle = elapsed * DIZZY_STAR_SPEED + (i * Math.PI * 2) / count;
    out.push({
      angle,
      x: Math.cos(angle),
      y: Math.sin(angle) * 0.42,
      size: 0.8 + 0.2 * Math.abs(Math.sin(elapsed * 6 + i * 1.7)),
    });
  }
  return out;
}

/** 0..1 strength of the reindeer hind-leg kick stroke (0 = planted). */
export function reindeerKickAmount(elapsed: number): number {
  if (elapsed <= KICK_START || elapsed >= KICK_END) return 0;
  if (elapsed <= KICK_PEAK) {
    return (elapsed - KICK_START) / (KICK_PEAK - KICK_START);
  }
  return 1 - (elapsed - KICK_PEAK) / (KICK_END - KICK_PEAK);
}
