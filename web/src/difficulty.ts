/**
 * Difficulty ramp driven by earned surfcoins (prizes collected, 1 prize = 1
 * surfcoin). Level 1 is the tutorial row (a single Leap or Duck); every 20
 * coins open the next level up to 11 at 200+ coins. Each level defines a small
 * recipe of row shapes; the row's obstacles are then spread randomly over the
 * three lanes. DOM-free so the whole ramp is unit-testable in Node.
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

/**
 * Row obstacle kinds:
 * - Leap  — low hurdle, jump over it;
 * - Duck  — high beam, tuck/duck under it;
 * - Carve — lane-filling block, cannot be jumped or ducked, must carve (switch
 *           lane) around it.
 */
export type RowKind = 'Leap' | 'Duck' | 'Carve';

export const COINS_PER_LEVEL = 20;
export const MAX_LEVEL = 11;

const LANES: readonly SpawnLane[] = [-1, 0, 1];

const KIND_TO_SPAWN: Record<RowKind, SpawnObstacleKind> = {
  Leap: 'LOW_HURDLE',
  Duck: 'HIGH_BEAM',
  Carve: 'TALL_BLOCK',
};

/** Level for the earned surfcoins: 0-19 → 1, 20-39 → 2, …, 200+ → 11. */
export function levelForCoins(coins: number): number {
  if (Number.isNaN(coins) || coins <= 0) return 1;
  if (!Number.isFinite(coins)) return MAX_LEVEL;
  return Math.min(MAX_LEVEL, Math.floor(coins / COINS_PER_LEVEL) + 1);
}

function pick<T>(items: readonly T[], rng: Rng): T {
  const i = Math.max(0, Math.min(items.length - 1, Math.floor(rng() * items.length)));
  return items[i];
}

const rndLeapDuck = (rng: Rng): RowKind => pick<RowKind>(['Leap', 'Duck'], rng);
const rndAny = (rng: Rng): RowKind => pick<RowKind>(['Leap', 'Duck', 'Carve'], rng);

/** Builds the obstacle kinds of one row for the given difficulty level. */
export function rowKindsForLevel(level: number, rng: Rng = Math.random): RowKind[] {
  const lvl = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  switch (lvl) {
    case 1:
      return [rndLeapDuck(rng)];
    case 2:
      return [rndAny(rng)];
    case 3:
      return pick<() => RowKind[]>(
        [() => [rndAny(rng)], () => [rndLeapDuck(rng), rndLeapDuck(rng)]],
        rng,
      )();
    case 4:
      return pick<() => RowKind[]>(
        [
          () => [rndAny(rng)],
          () => [rndLeapDuck(rng), rndLeapDuck(rng)],
          () => [rndLeapDuck(rng), rndLeapDuck(rng), rndLeapDuck(rng)],
        ],
        rng,
      )();
    case 5:
      return pick<() => RowKind[]>(
        [
          () => [rndAny(rng)],
          () => [rndAny(rng), rndLeapDuck(rng)],
          () => [rndAny(rng), rndLeapDuck(rng), rndLeapDuck(rng)],
        ],
        rng,
      )();
    case 6:
      return pick<() => RowKind[]>(
        [
          () => [rndAny(rng)],
          () => [rndAny(rng), rndLeapDuck(rng)],
          () => [rndAny(rng), rndAny(rng), rndLeapDuck(rng)],
        ],
        rng,
      )();
    case 7:
      return pick<() => RowKind[]>(
        [
          () => [rndAny(rng), rndLeapDuck(rng)],
          () => [rndAny(rng), rndAny(rng), rndLeapDuck(rng)],
        ],
        rng,
      )();
    case 8:
      return [rndAny(rng), rndAny(rng), rndLeapDuck(rng)];
    case 9:
      return ['Carve', rndAny(rng), rndLeapDuck(rng)];
    default:
      // Levels 10 and 11 are intentionally identical.
      return ['Carve', 'Carve', rndLeapDuck(rng)];
  }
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

/** Plans one obstacle row for the earned surfcoins, spreading obstacles over distinct lanes. */
export function planRowForCoins(coins: number, rng: Rng = Math.random): PlannedObstacle[] {
  const kinds = rowKindsForLevel(levelForCoins(coins), rng);
  const lanes = shuffled(LANES, rng).slice(0, kinds.length);
  return lanes.map((lane, i) => ({
    lane,
    type: KIND_TO_SPAWN[kinds[i]],
    mirrored: rng() < 0.5,
  }));
}
