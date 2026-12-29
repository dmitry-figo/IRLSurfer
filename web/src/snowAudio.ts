/**
 * Snow audio cue logic: which carving sound fits the skin and when a defeat
 * animation lands the hero in the snow. Pure logic, no DOM, unit-testable.
 */

import { Skin } from './skins';
import {
  BIG_ARC_END,
  BOUNCE_END,
  DefeatAnimation,
  GENERIC_SPEED,
  KICK_PEAK,
  TUMBLE_END,
} from './defeat';
import { isWinterFxSkin } from './skinFx';

export type CarveSound = 'snow' | 'whoosh';

/** Winter skins carve on squeaky snow; the classic beach skin keeps the breeze whoosh. */
export function carveSoundForSkin(skin: Skin): CarveSound {
  return isWinterFxSkin(skin) ? 'snow' : 'whoosh';
}

/**
 * Real seconds since the hit when the hero lands in the snow, or null when
 * the skin has no snow or the choreography never reaches the ground.
 */
export function snowLandingTime(skin: Skin, kind: DefeatAnimation): number | null {
  if (!isWinterFxSkin(skin)) return null;
  if (kind === 'tumble-snow') return TUMBLE_END / GENERIC_SPEED;
  if (kind === 'reindeer-throw') return BIG_ARC_END;
  if (kind === 'bounce-back') return BOUNCE_END / GENERIC_SPEED;
  return null;
}

/** True on the single frame where defeatElapsed crosses the snow landing moment. */
export function defeatSnowCrunchDue(
  skin: Skin,
  kind: DefeatAnimation,
  prevElapsed: number,
  elapsed: number,
): boolean {
  const at = snowLandingTime(skin, kind);
  if (at === null) return false;
  return prevElapsed < at && elapsed >= at;
}

export type SnowImpactSound = 'short' | 'long';

/**
 * Sample choice for a snow impact: a short hit (bounce-back landing) or a
 * long one (head-first fall into the snowdrift). Classic beach has no snow.
 */
export function snowImpactSound(skin: Skin, kind: DefeatAnimation): SnowImpactSound | null {
  if (!isWinterFxSkin(skin)) return null;
  if (kind === 'tumble-snow' || kind === 'reindeer-throw') return 'long';
  if (kind === 'bounce-back') return 'short';
  return null;
}

/** True on the single frame where the reindeer's hind-leg kick lands on the hero. */
export function reindeerKickDue(
  kind: DefeatAnimation,
  prevElapsed: number,
  elapsed: number,
): boolean {
  if (kind !== 'reindeer-throw') return false;
  return prevElapsed < KICK_PEAK && elapsed >= KICK_PEAK;
}
