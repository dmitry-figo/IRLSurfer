import { describe, it, expect } from 'vitest';
import {
  SWIPE_AXIS_DOMINANCE,
  SWIPE_LONG_DISTANCE_MULTIPLIER,
  SWIPE_MAX_DURATION_MS,
  SWIPE_MIN_DISTANCE_PX,
  SWIPE_MIN_DISTANCE_RATIO,
  SwipeRecognizer,
  classifySwipe,
  classifySwipeGesture,
  swipeThreshold,
} from '../src/swipeInput';

const T0 = 10_000;

describe('swipeInput: thresholds', () => {
  it('uses a pixel floor on small screens and a viewport ratio on large ones', () => {
    expect(SWIPE_MIN_DISTANCE_PX).toBe(19);
    expect(SWIPE_MIN_DISTANCE_RATIO).toBeCloseTo(0.04, 5);
    expect(swipeThreshold(300)).toBe(SWIPE_MIN_DISTANCE_PX);
    expect(swipeThreshold(400)).toBe(SWIPE_MIN_DISTANCE_PX);
    expect(swipeThreshold(800)).toBeCloseTo(32, 5);
  });

  it('classifies the four gameplay directions by dominant axis', () => {
    expect(classifySwipe({ x: 200, y: 200, t: T0 }, { x: 130, y: 205, t: T0 + 120 }, { minDistance: 40 })).toBe('left');
    expect(classifySwipe({ x: 200, y: 200, t: T0 }, { x: 270, y: 195, t: T0 + 120 }, { minDistance: 40 })).toBe('right');
    expect(classifySwipe({ x: 200, y: 200, t: T0 }, { x: 205, y: 130, t: T0 + 120 }, { minDistance: 40 })).toBe('jump');
    expect(classifySwipe({ x: 200, y: 200, t: T0 }, { x: 195, y: 270, t: T0 + 120 }, { minDistance: 40 })).toBe('duck');
  });

  it('accepts a moderately diagonal swipe when one axis clearly dominates', () => {
    expect(classifySwipe({ x: 100, y: 100, t: T0 }, { x: 180, y: 140, t: T0 + 150 }, { minDistance: 40 })).toBe('right');
    expect(classifySwipe({ x: 100, y: 100, t: T0 }, { x: 140, y: 180, t: T0 + 150 }, { minDistance: 40 })).toBe('duck');
    expect(SWIPE_AXIS_DOMINANCE).toBeGreaterThan(1);
  });

  it('rejects off-axis swipes where the weaker axis is too short and slow drags', () => {
    expect(
      classifySwipe({ x: 100, y: 100, t: T0 }, { x: 145, y: 136, t: T0 + 120 }, { minDistance: 40 }),
    ).toBeNull();
    expect(classifySwipe({ x: 100, y: 100, t: T0 }, { x: 120, y: 100, t: T0 + 80 }, { minDistance: 40 })).toBeNull();
    expect(classifySwipe({ x: 100, y: 100, t: T0 }, { x: 30, y: 100, t: T0 + SWIPE_MAX_DURATION_MS + 1 }, { minDistance: 40 })).toBeNull();
  });

  it('rejects non-finite samples and backwards time', () => {
    expect(classifySwipe({ x: Number.NaN, y: 0, t: T0 }, { x: 0, y: 0, t: T0 + 50 }, { minDistance: 20 })).toBeNull();
    expect(classifySwipe({ x: 0, y: 0, t: T0 + 200 }, { x: 100, y: 0, t: T0 }, { minDistance: 20 })).toBeNull();
  });
});

describe('swipeInput: long swipes', () => {
  it('treats a swipe of at least twice the threshold as two swipes in a row', () => {
    expect(SWIPE_LONG_DISTANCE_MULTIPLIER).toBe(2);
    const delta = (x: number, y: number) =>
      classifySwipeGesture({ x: 200, y: 200, t: T0 }, { x: 200 + x, y: 200 + y, t: T0 + 150 }, { minDistance: 30 });
    expect(delta(60, 0)).toEqual({ command: 'right', count: 2 });
    expect(delta(-60, 0)).toEqual({ command: 'left', count: 2 });
    expect(delta(0, -60)).toEqual({ command: 'jump', count: 2 });
    expect(delta(0, 60)).toEqual({ command: 'duck', count: 2 });
  });

  it('keeps a normal swipe as a single command just below the long threshold', () => {
    const short = classifySwipeGesture(
      { x: 200, y: 200, t: T0 },
      { x: 141, y: 200, t: T0 + 150 },
      { minDistance: 30 },
    );
    expect(short).toEqual({ command: 'left', count: 1 });
    expect(
      classifySwipeGesture({ x: 200, y: 200, t: T0 }, { x: 229, y: 200, t: T0 + 150 }, { minDistance: 30 }),
    ).toBeNull();
  });

  it('rejects off-axis swipes where the weaker axis is too short and slow long swipes', () => {
    expect(
      classifySwipeGesture({ x: 100, y: 100, t: T0 }, { x: 145, y: 136, t: T0 + 150 }, { minDistance: 40 }),
    ).toBeNull();
    expect(
      classifySwipeGesture(
        { x: 100, y: 100, t: T0 },
        { x: 300, y: 100, t: T0 + SWIPE_MAX_DURATION_MS + 1 },
        { minDistance: 30 },
      ),
    ).toBeNull();
  });
});

describe('swipeInput: diagonal swipes', () => {
  it('emits a paired horizontal + vertical command for each diagonal direction', () => {
    const diagonal = (dx: number, dy: number) =>
      classifySwipeGesture({ x: 200, y: 200, t: T0 }, { x: 200 + dx, y: 200 + dy, t: T0 + 150 }, { minDistance: 30 });
    expect(diagonal(-30, -30)).toEqual({ command: 'left', diagonal: 'jump', count: 1 });
    expect(diagonal(30, -30)).toEqual({ command: 'right', diagonal: 'jump', count: 1 });
    expect(diagonal(-30, 30)).toEqual({ command: 'left', diagonal: 'duck', count: 1 });
    expect(diagonal(30, 30)).toEqual({ command: 'right', diagonal: 'duck', count: 1 });
  });

  it('marks a long diagonal swipe as repeating the pair twice', () => {
    const long = classifySwipeGesture(
      { x: 200, y: 200, t: T0 },
      { x: 140, y: 140, t: T0 + 180 },
      { minDistance: 30 },
    );
    expect(long).toEqual({ command: 'left', diagonal: 'jump', count: 2 });
  });

  it('recognizer carries the diagonal pair through pointer up', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    expect(rec.up({ pointerId: 1, x: 224, y: 324, t: T0 + 140, viewportMin: 390 })).toEqual({
      command: 'right',
      diagonal: 'duck',
      count: 1,
    });
  });
});

describe('swipeInput: SwipeRecognizer state machine', () => {
  it('emits a command on pointer up for a matching pointer id', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    expect(rec.isTracking()).toBe(true);
    const cmd = rec.up({ pointerId: 1, x: 172, y: 304, t: T0 + 120, viewportMin: 390 });
    expect(cmd).toEqual({ command: 'left', count: 1 });
    expect(rec.isTracking()).toBe(false);
  });

  it('returns a double command for a long swipe', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 300, y: 300, t: T0, viewportMin: 390 });
    // Threshold on a 390px viewport is 19px, long threshold is 38px.
    expect(rec.up({ pointerId: 1, x: 150, y: 304, t: T0 + 180, viewportMin: 390 })).toEqual({
      command: 'left',
      count: 2,
    });
  });

  it('returns null for a tap and clears tracking', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    expect(rec.up({ pointerId: 1, x: 203, y: 302, t: T0 + 90, viewportMin: 390 })).toBeNull();
    expect(rec.isTracking()).toBe(false);
  });

  it('ignores pointer events from unrelated ids and stray pointer up', () => {
    const rec = new SwipeRecognizer();
    expect(rec.up({ pointerId: 9, x: 0, y: 0, t: T0, viewportMin: 390 })).toBeNull();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    expect(rec.up({ pointerId: 2, x: 100, y: 300, t: T0 + 100, viewportMin: 390 })).toBeNull();
    expect(rec.isTracking()).toBe(true);
    expect(rec.up({ pointerId: 1, x: 170, y: 300, t: T0 + 140, viewportMin: 390 })).toEqual({
      command: 'left',
      count: 1,
    });
  });

  it('cancels the gesture on pointercancel or reset', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    rec.cancel(1);
    expect(rec.isTracking()).toBe(false);
    expect(rec.up({ pointerId: 1, x: 100, y: 300, t: T0 + 120, viewportMin: 390 })).toBeNull();

    rec.down({ pointerId: 3, x: 200, y: 300, t: T0, viewportMin: 390 });
    rec.reset();
    expect(rec.isTracking()).toBe(false);
  });

  it('drops the swipe when a second finger joins (multi-touch is not a swipe)', () => {
    const rec = new SwipeRecognizer();
    rec.down({ pointerId: 1, x: 200, y: 300, t: T0, viewportMin: 390 });
    rec.down({ pointerId: 2, x: 240, y: 320, t: T0 + 20, viewportMin: 390 });
    expect(rec.up({ pointerId: 1, x: 100, y: 300, t: T0 + 120, viewportMin: 390 })).toBeNull();
    expect(rec.up({ pointerId: 2, x: 300, y: 320, t: T0 + 140, viewportMin: 390 })).toBeNull();
    expect(rec.isTracking()).toBe(false);

    // The next single-finger swipe works again.
    rec.down({ pointerId: 4, x: 200, y: 300, t: T0 + 500, viewportMin: 390 });
    expect(rec.up({ pointerId: 4, x: 205, y: 270, t: T0 + 620, viewportMin: 390 })).toEqual({
      command: 'jump',
      count: 1,
    });
  });

  it('captures the threshold from the viewport at pointer down', () => {
    const small = new SwipeRecognizer();
    small.down({ pointerId: 1, x: 200, y: 200, t: T0, viewportMin: 400 });
    expect(small.up({ pointerId: 1, x: 180, y: 200, t: T0 + 100, viewportMin: 400 })).toEqual({
      command: 'left',
      count: 1,
    });

    const big = new SwipeRecognizer();
    big.down({ pointerId: 1, x: 200, y: 200, t: T0, viewportMin: 1200 });
    expect(big.up({ pointerId: 1, x: 160, y: 200, t: T0 + 100, viewportMin: 1200 })).toBeNull();
    big.down({ pointerId: 2, x: 200, y: 200, t: T0, viewportMin: 1200 });
    expect(big.up({ pointerId: 2, x: 100, y: 200, t: T0 + 100, viewportMin: 1200 })).toEqual({
      command: 'left',
      count: 2,
    });
  });
});
