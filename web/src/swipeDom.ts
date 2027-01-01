/**
 * DOM binding for touch/pen swipes on the game canvas.
 *
 * The pure recognition lives in `swipeInput.ts`; this adapter only translates
 * pointer events into recognizer samples, enforces UI guards and applies the
 * resulting gameplay command through a caller-provided sink.
 */

import { SwipeCommand, SwipePointerSample, SwipeRecognizer } from './swipeInput';

export interface SwipeBindingOptions {
  target: HTMLElement;
  /** Apply a recognized swipe (same path as the keyboard command). */
  onCommand(command: SwipeCommand): void;
  /** Swipes are ignored while false (modals, minigame, game over, …). */
  isEnabled(): boolean;
  /** Interactive HUD controls drawn on the canvas: a swipe starting there is a click. */
  isBlockedPoint?(clientX: number, clientY: number): boolean;
  /** Monotonic clock in ms (defaults to performance.now). */
  now?(): number;
  /** Smaller viewport side in CSS px (defaults to min(innerWidth, innerHeight)). */
  viewportMin?(): number;
}

/** How long a recognized swipe suppresses the trailing synthetic click. */
export const SWIPE_CLICK_SUPPRESS_MS = 400;

const SWIPE_POINTER_TYPES = new Set(['touch', 'pen']);

export function attachSwipeInput(options: SwipeBindingOptions): () => void {
  const { target } = options;
  const recognizer = new SwipeRecognizer();
  const now = options.now ?? (() => performance.now());
  const viewportMin =
    options.viewportMin ??
    (() => Math.min(window.innerWidth || 0, window.innerHeight || 0));

  let suppressNextClick = false;
  let suppressTimer: ReturnType<typeof setTimeout> | null = null;

  const clearSuppress = (): void => {
    suppressNextClick = false;
    if (suppressTimer !== null) {
      clearTimeout(suppressTimer);
      suppressTimer = null;
    }
  };

  const sampleOf = (ev: PointerEvent): SwipePointerSample => ({
    pointerId: ev.pointerId,
    x: ev.clientX,
    y: ev.clientY,
    t: now(),
    viewportMin: viewportMin(),
  });

  const onPointerDown = (ev: PointerEvent): void => {
    clearSuppress();
    if (!SWIPE_POINTER_TYPES.has(ev.pointerType)) return;
    if (!options.isEnabled()) {
      recognizer.cancel();
      return;
    }
    const blocked = options.isBlockedPoint?.(ev.clientX, ev.clientY) ?? false;
    if (blocked) {
      // A second finger on a HUD control still cancels an active swipe.
      if (recognizer.isTracking()) recognizer.down(sampleOf(ev));
      return;
    }
    recognizer.down(sampleOf(ev));
    try {
      target.setPointerCapture?.(ev.pointerId);
    } catch {
      // Pointer capture is best-effort (older Safari, synthetic events).
    }
  };

  const onPointerUp = (ev: PointerEvent): void => {
    if (!SWIPE_POINTER_TYPES.has(ev.pointerType)) return;
    if (target.hasPointerCapture?.(ev.pointerId)) {
      try {
        target.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
    }
    if (!options.isEnabled()) {
      recognizer.cancel(ev.pointerId);
      return;
    }
    const gesture = recognizer.up(sampleOf(ev));
    if (!gesture) return;
    // A swipe must not also trigger the canvas click handler (HUD/restart).
    suppressNextClick = true;
    if (suppressTimer !== null) clearTimeout(suppressTimer);
    suppressTimer = setTimeout(() => {
      suppressNextClick = false;
      suppressTimer = null;
    }, SWIPE_CLICK_SUPPRESS_MS);
    // A long swipe repeats the gesture (two swipes in a row); a diagonal fires
    // its horizontal + vertical pair each time.
    for (let i = 0; i < gesture.count; i++) {
      options.onCommand(gesture.command);
      if (gesture.diagonal) options.onCommand(gesture.diagonal);
    }
  };

  const onPointerCancel = (ev: PointerEvent): void => {
    if (!SWIPE_POINTER_TYPES.has(ev.pointerType)) return;
    recognizer.cancel(ev.pointerId);
  };

  const onClickCapture = (ev: MouseEvent): void => {
    if (!suppressNextClick) return;
    clearSuppress();
    ev.stopPropagation();
    ev.preventDefault();
  };

  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointerup', onPointerUp);
  target.addEventListener('pointercancel', onPointerCancel);
  target.addEventListener('click', onClickCapture, true);

  return () => {
    target.removeEventListener('pointerdown', onPointerDown);
    target.removeEventListener('pointerup', onPointerUp);
    target.removeEventListener('pointercancel', onPointerCancel);
    target.removeEventListener('click', onClickCapture, true);
    clearSuppress();
    recognizer.reset();
  };
}
