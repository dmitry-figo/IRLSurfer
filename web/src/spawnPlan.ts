/**
 * Deterministic spawn planning for obstacle rows: how many obstacles share a
 * row, which lanes they take, how the dodge cap is enforced and whether the
 * art is drawn mirrored. DOM-free so the ramp can be unit-tested in Node.
 */

export type SpawnLane = -1 | 0 | 1;
export type SpawnObstacleKind = 'HIGH_BEAM' | 'LOW_HURDLE' | 'TALL_BLOCK';

export interface PlannedObstacle {
  lane: SpawnLane;
  type: SpawnObstacleKind;
  /** Randomly mirrored art: the same obstacle drawn flipped horizontally. */
  mirrored: boolean;
}

export type Rng = () => number;

/** A row may be fully blocked, but never by more than two dodge obstacles. */
export const MAX_DODGE_PER_ROW = 2;

/** Score thresholds where a row grows from 1 to 2 and from 2 to 3 obstacles. */
export const ROW_TWO_SCORE = 150;
export const ROW_THREE_SCORE = 600;

const LANES: readonly SpawnLane[] = [-1, 0, 1];
const KINDS: readonly SpawnObstacleKind[] = ['HIGH_BEAM', 'LOW_HURDLE', 'TALL_BLOCK'];
const NON_DODGE: readonly SpawnObstacleKind[] = ['HIGH_BEAM', 'LOW_HURDLE'];

/** How many obstacles share one row at the given score: 1 → 2 → 3. */
export function obstaclesPerRow(score: number): number {
  if (score >= ROW_THREE_SCORE) return 3;
  if (score >= ROW_TWO_SCORE) return 2;
  return 1;
}

function pick<T>(items: readonly T[], rng: Rng): T {
  const i = Math.max(0, Math.min(items.length - 1, Math.floor(rng() * items.length)));
  return items[i];
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(rng() * (i + 1))));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Plans one obstacle row for the given score: distinct lanes, random kinds,
 * random left/right mirroring, and at most `MAX_DODGE_PER_ROW` dodge blocks so
 * the row always keeps a jump/duck lane.
 */
export function planObstacleRow(score: number, rng: Rng = Math.random): PlannedObstacle[] {
  const count = Math.max(1, Math.min(LANES.length, obstaclesPerRow(score)));
  const lanes = shuffled(LANES, rng).slice(0, count);
  const row: PlannedObstacle[] = lanes.map((lane) => ({
    lane,
    type: pick(KINDS, rng),
    mirrored: rng() < 0.5,
  }));

  let dodges = row.filter((o) => o.type === 'TALL_BLOCK').length;
  for (const obs of row) {
    if (dodges <= MAX_DODGE_PER_ROW) break;
    if (obs.type !== 'TALL_BLOCK') continue;
    obs.type = pick(NON_DODGE, rng);
    dodges--;
  }
  return row;
}
