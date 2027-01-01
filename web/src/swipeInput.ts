/**
 * Pure swipe-gesture recognition for touch/pen screens (no DOM).
 *
 * Maps a single-finger swipe on the game canvas to the gameplay commands the
 * keyboard already produces:
 *   swipe left  → moveLeft
 *   swipe right → moveRight
 *   swipe up    → jump
 *   swipe down  → duck
 * A diagonal swipe (neither axis dominates, both clear the threshold) fires a
 * paired event: the horizontal command plus the perpendicular vertical one,
 * e.g. up-left → moveLeft + jump. A long swipe repeats its command(s) twice.
 *
 * Taps (short movement) return null so normal canvas clicks (HUD shop, pause,
 * skin menu, restart on the report) keep working. A second finger joining the
 * gesture cancels it: multi-touch (hoverboard) is deliberately not mapped yet.
 */

export type SwipeCommand = 'left' | 'right' | 'jump' | 'duck';

/** One recognized swipe: command(s) plus how many times they repeat (1 or 2). */
export interface SwipeGesture {
  command: SwipeCommand;
  /** Perpendicular command of a diagonal swipe (horizontal goes first). */
  diagonal?: SwipeCommand;
  /** 1 for a normal swipe, 2 for a long swipe (acts as two swipes in a row). */
  count: 1 | 2;
}

/** Smallest distance (px) that counts as a swipe on compact screens. */
export const SWIPE_MIN_DISTANCE_PX = 19;
/** Share of the smaller viewport side that counts as a swipe on big screens. */
export const SWIPE_MIN_DISTANCE_RATIO = 0.04;
/** A swipe twice the normal threshold or longer counts as two swipes in a row. */
export const SWIPE_LONG_DISTANCE_MULTIPLIER = 2;
/** A swipe slower than this (ms) is a drag, not a gesture. */
export const SWIPE_MAX_DURATION_MS = 600;
/** Dominant axis must exceed the other axis by at least this factor. */
export const SWIPE_AXIS_DOMINANCE = 1.3;

export interface SwipePoint {
  x: number;
  y: number;
  t: number;
}

export interface SwipeClassifyOptions {
  minDistance?: number;
  maxDurationMs?: number;
  dominance?: number;
  longMultiplier?: number;
}

/** Minimum travel distance for a swipe on a screen with this smaller side. */
export function swipeThreshold(viewportMinPx: number): number {
  const viewport = Number.isFinite(viewportMinPx) ? Math.max(0, viewportMinPx) : 0;
  return Math.max(SWIPE_MIN_DISTANCE_PX, viewport * SWIPE_MIN_DISTANCE_RATIO);
}

/** Classify one finished gesture; null for taps, diagonals and slow drags. */
export function classifySwipeGesture(
  start: SwipePoint,
  end: SwipePoint,
  options: SwipeClassifyOptions = {},
): SwipeGesture | null {
  const minDistance = options.minDistance ?? SWIPE_MIN_DISTANCE_PX;
  const maxDurationMs = options.maxDurationMs ?? SWIPE_MAX_DURATION_MS;
  const dominance = options.dominance ?? SWIPE_AXIS_DOMINANCE;
  const longMultiplier = options.longMultiplier ?? SWIPE_LONG_DISTANCE_MULTIPLIER;

  if (
    !Number.isFinite(start.x) ||
    !Number.isFinite(start.y) ||
    !Number.isFinite(start.t) ||
    !Number.isFinite(end.x) ||
    !Number.isFinite(end.y) ||
    !Number.isFinite(end.t)
  ) {
    return null;
  }
  const duration = end.t - start.t;
  if (duration < 0 || duration > maxDurationMs) return null;

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < minDistance) return null;

  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  const horizontal: SwipeCommand = dx < 0 ? 'left' : 'right';
  const vertical: SwipeCommand = dy < 0 ? 'jump' : 'duck';
  let command: SwipeCommand;
  let diagonal: SwipeCommand | undefined;
  if (adx >= ady * dominance) {
    command = horizontal;
  } else if (ady >= adx * dominance) {
    command = vertical;
  } else {
    // Diagonal: both axes must independently clear the swipe threshold,
    // otherwise a sloppy mostly-horizontal gesture would fire a stray jump/duck.
    if (adx < minDistance || ady < minDistance) return null;
    command = horizontal;
    diagonal = vertical;
  }

  const count: 1 | 2 = distance >= minDistance * longMultiplier ? 2 : 1;
  return diagonal ? { command, diagonal, count } : { command, count };
}

/** Classify one finished gesture from its start and end samples. */
export function classifySwipe(
  start: SwipePoint,
  end: SwipePoint,
  options: SwipeClassifyOptions = {},
): SwipeCommand | null {
  return classifySwipeGesture(start, end, options)?.command ?? null;
}

export interface SwipePointerSample extends SwipePoint {
  pointerId: number;
  /** Smaller viewport side in CSS px at the moment of pointer down. */
  viewportMin: number;
}

/**
 * Tracks a single active pointer from down to up. Coordinates are CSS pixels
 * (clientX/clientY), timestamps are milliseconds from any monotonic clock.
 */
export class SwipeRecognizer {
  private active: {
    pointerId: number;
    start: SwipePoint;
    minDistance: number;
  } | null = null;
  private multiTouch = false;

  /** A first pointer went down; a second simultaneous pointer cancels. */
  down(sample: SwipePointerSample): void {
    if (this.active !== null && this.active.pointerId !== sample.pointerId) {
      this.multiTouch = true;
      return;
    }
    this.multiTouch = false;
    this.active = {
      pointerId: sample.pointerId,
      start: { x: sample.x, y: sample.y, t: sample.t },
      minDistance: swipeThreshold(sample.viewportMin),
    };
  }

  /** Pointer released: returns the swipe gesture or null for taps/cancels. */
  up(sample: SwipePointerSample): SwipeGesture | null {
    if (this.active === null || sample.pointerId !== this.active.pointerId) {
      return null;
    }
    const { start, minDistance } = this.active;
    const wasMulti = this.multiTouch;
    this.active = null;
    this.multiTouch = false;
    if (wasMulti) return null;
    return classifySwipeGesture(start, { x: sample.x, y: sample.y, t: sample.t }, { minDistance });
  }

  /** Pointer was cancelled by the browser (scroll, palm rejection, …). */
  cancel(pointerId?: number): void {
    if (pointerId !== undefined && this.active && this.active.pointerId !== pointerId) {
      return;
    }
    this.active = null;
    this.multiTouch = false;
  }

  reset(): void {
    this.active = null;
    this.multiTouch = false;
  }

  isTracking(): boolean {
    return this.active !== null;
  }
}
