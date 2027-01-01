/**
 * «Мастеркласс» — auto-pilot for the runner.
 *
 * Pure logic module (no DOM): observes a snapshot of the live game state —
 * lanes, speed, spawned obstacles and prizes — picks the most profitable safe
 * path (survive AND collect) and returns the next control command. The runtime
 * (main.ts) turns those commands into real keyboard key presses.
 */

import { ObstacleType, type GameState, type Lane } from './game';

export type MasterclassCommand = 'left' | 'right' | 'jump' | 'duck';

export interface MasterclassObstacle {
  lane: Lane;
  type: ObstacleType;
  z: number;
}

export interface MasterclassCoin {
  lane: Lane;
  z: number;
}

export interface MasterclassSnapshot {
  speed: number;
  speedMultiplier: number;
  targetLane: Lane;
  currentLaneX: number;
  isJumping: boolean;
  isDucking: boolean;
  isGameOver: boolean;
  isPaused: boolean;
  isHoverboardActive: boolean;
  obstacles: MasterclassObstacle[];
  coins: MasterclassCoin[];
}

/** Depth Z where the collision corridor starts (see GameState.COLLISION_Z_MIN). */
export const COLLISION_Z_START = 0.86;
/** Depth Z where the collision corridor ends (see GameState.COLLISION_Z_MAX). */
export const COLLISION_Z_END = 0.95;
/** Obstacles at or beyond this depth have already been dealt with. */
const TRACK_Z_LIMIT = 0.96;
/** Lead time (s) before the collision corridor to leap a hurdle. */
export const JUMP_LEAD_SEC = 0.28;
/** Lead time (s) before the collision corridor to tuck under a beam. */
export const DUCK_LEAD_SEC = 0.22;
/** Below this lead time a carve block in the lane can no longer be dodged. */
export const LANE_CLEAR_LEAD_SEC = 0.12;

const LANES: Lane[] = [-1, 0, 1];
/** Float tolerance for lead-time comparisons. */
const EPS = 1e-6;
const TALL_BLOCK_PENALTY = -80;
const TALL_BLOCK_DEADLY_PENALTY = -5000;
const PASSABLE_PENALTY = -8;
const STAY_BONUS = 30;

/** Build the pilot's view of the game state (only what still matters). */
export function masterclassSnapshot(state: GameState): MasterclassSnapshot {
  return {
    speed: state.speed,
    speedMultiplier: state.speedMultiplier,
    targetLane: state.targetLane,
    currentLaneX: state.currentLaneX,
    isJumping: state.isJumping,
    isDucking: state.isDucking,
    isGameOver: state.isGameOver,
    isPaused: state.isPaused,
    isHoverboardActive: state.isHoverboardActive,
    obstacles: state.obstacles
      .filter((o) => !o.cleared && !o.absorbed && o.z <= TRACK_Z_LIMIT)
      .map((o) => ({ lane: o.lane, type: o.type, z: o.z })),
    coins: state.coinsList
      .filter((c) => !c.collected && c.z <= TRACK_Z_LIMIT)
      .map((c) => ({ lane: c.lane, z: c.z })),
  };
}

/** Forward speed of obstacles/coins in Z per second (mirrors GameState.update). */
export function trackZSpeed(snapshot: Pick<MasterclassSnapshot, 'speed' | 'speedMultiplier'>): number {
  return (0.45 + snapshot.speed * 0.4) * snapshot.speedMultiplier;
}

function leadSeconds(z: number, vz: number): number {
  return (COLLISION_Z_START - z) / vz;
}

function laneScore(lane: Lane, snap: MasterclassSnapshot, vz: number): number {
  let score = lane === snap.targetLane ? STAY_BONUS : 0;

  for (const coin of snap.coins) {
    if (coin.lane !== lane) continue;
    // Nearer prizes are worth a bit more: collect before they slip past.
    score += 40 + 30 * Math.min(1, Math.max(0, coin.z));
  }

  for (const obs of snap.obstacles) {
    if (obs.lane !== lane) continue;
    const lead = leadSeconds(obs.z, vz);
    if (obs.type === ObstacleType.TALL_BLOCK) {
      if (lead <= LANE_CLEAR_LEAD_SEC + EPS) {
        score += TALL_BLOCK_DEADLY_PENALTY;
      } else {
        // The closer the block, the more urgent leaving this lane becomes.
        const urgency = Math.max(0, 1 - lead);
        score += TALL_BLOCK_PENALTY - 600 * urgency;
      }
    } else {
      // A hurdle or a beam can be passed with a jump / tuck.
      score += PASSABLE_PENALTY;
    }
  }
  return score;
}

function bestLane(snap: MasterclassSnapshot, vz: number, exclude?: Lane): Lane {
  let best: Lane = exclude === -1 ? 0 : -1;
  let bestScore = -Infinity;
  for (const lane of LANES) {
    if (exclude !== undefined && lane === exclude) continue;
    const score = laneScore(lane, snap, vz);
    if (score > bestScore) {
      bestScore = score;
      best = lane;
    }
  }
  return best;
}

function stepToward(from: Lane, to: Lane): MasterclassCommand | null {
  if (to === from) return null;
  return to > from ? 'right' : 'left';
}

/**
 * Decide the next control command for the current snapshot.
 * Returns null when nothing needs to be pressed right now.
 */
export function decideMasterclassAction(snap: MasterclassSnapshot): MasterclassCommand | null {
  if (snap.isGameOver || snap.isPaused) return null;
  const vz = trackZSpeed(snap);
  if (vz <= 0) return null;

  // 1. Pick the most profitable safe lane (prizes weight in, carve blocks out).
  const wanted = bestLane(snap, vz);
  const laneStep = stepToward(snap.targetLane, wanted);
  if (laneStep !== null) return laneStep;

  // 2. In the current lane: an imminent carve block must be dodged sideways.
  const inLane = snap.obstacles.filter((o) => o.lane === snap.targetLane);
  const imminentBlock = inLane.find(
    (o) =>
      o.type === ObstacleType.TALL_BLOCK &&
      leadSeconds(o.z, vz) <= LANE_CLEAR_LEAD_SEC + EPS,
  );
  if (imminentBlock) {
    const escape = bestLane(snap, vz, snap.targetLane);
    const dodge = stepToward(snap.targetLane, escape);
    if (dodge !== null) return dodge;
  }

  // 3. Beams first: tucking also fast-falls from a jump.
  const beam = inLane.find(
    (o) =>
      o.type === ObstacleType.HIGH_BEAM &&
      leadSeconds(o.z, vz) <= DUCK_LEAD_SEC + EPS &&
      o.z <= COLLISION_Z_END,
  );
  if (beam && !snap.isDucking) return 'duck';

  // 4. Hurdles: leap so the clearance window covers the collision corridor.
  const hurdle = inLane.find(
    (o) =>
      o.type === ObstacleType.LOW_HURDLE &&
      leadSeconds(o.z, vz) <= JUMP_LEAD_SEC + EPS &&
      o.z <= COLLISION_Z_END,
  );
  if (hurdle && !snap.isJumping) return 'jump';

  return null;
}
