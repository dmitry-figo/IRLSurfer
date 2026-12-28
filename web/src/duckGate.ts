import { GestureEvent } from './detector';

/**
 * Tells a deliberate duck from the half-crouch that starts a jump by depth.
 *
 * A jump begins with a shallow countermovement crouch: the shoulders dip past
 * `duck_dy_thresh` (0.22 shoulder widths) and immediately shoot up again. As
 * far as the detector is concerned that dip *is* a duck — same displacement,
 * same downward velocity — so it reports DUCK and then JUMP 0.18-0.29 s later
 * (journal 14.38.log: 6 such pairs, the crouch always first). In the game that
 * meant a duck banner, sound and tuck before every jump.
 *
 * A real tuck goes much deeper: the user's own squat reads ~0.8 shoulder
 * widths in the pose stream (`web/15.44-distilled.log`), while the half-crouch
 * before a jump stays around 0.3. So `DuckGate` only lets a DUCK through once
 * the pose is actually that deep:
 *
 *  - the DUCK frame is already deep → reported at once, no delay;
 *  - it is still shallow → the gate waits while the pose keeps going down and
 *    reports the moment it reaches the depth (the rest of the same squat, no
 *    artificial hold);
 *  - the pose comes back up, a JUMP arrives, or the window expires first → the
 *    dip was a jump's wind-up, the DUCK is dropped.
 */
export const DUCK_DEEP_SW = 0.8;
/** Back above this (shallow) depth means the crouch is over. */
export const DUCK_ROLLBACK_SW = 0.22;
/** How long the pose may still reach the depth after the detector fired. */
export const DUCK_DEPTH_WINDOW_MS = 600;

export class DuckGate {
  private pendingAt: number | null = null;

  /**
   * Feed the events of one detector frame with the pose that produced them.
   * `nowMs` is a monotonic clock (milliseconds) and `dy` is the vertical
   * displacement in shoulder widths (negative = shoulders down), as reported
   * by the detector for this frame. Returns the events to apply to the game.
   */
  push(events: GestureEvent[], nowMs: number, dy = 0): GestureEvent[] {
    const out: GestureEvent[] = [];
    const hasJump = events.includes(GestureEvent.JUMP);

    if (this.pendingAt !== null) {
      const deep = dy <= -DUCK_DEEP_SW;
      const rolledBack = dy > -DUCK_ROLLBACK_SW;
      if (hasJump || rolledBack) {
        // Came back up (or leapt) before reaching the depth: not a duck.
        this.pendingAt = null;
      } else if (deep) {
        this.pendingAt = null;
        out.push(GestureEvent.DUCK);
      } else if (nowMs - this.pendingAt >= DUCK_DEPTH_WINDOW_MS) {
        this.pendingAt = null;
      }
    }

    for (const ev of events) {
      if (ev === GestureEvent.DUCK) {
        if (hasJump) continue;
        if (dy <= -DUCK_DEEP_SW) {
          out.push(GestureEvent.DUCK);
        } else if (this.pendingAt === null) {
          this.pendingAt = nowMs;
        }
        continue;
      }
      out.push(ev);
    }

    return out;
  }

  /** Drop a pending duck (game restarted, recalibrated, tracking paused). */
  reset(): void {
    this.pendingAt = null;
  }

  /** True while a duck has fired but the pose is still too shallow. */
  get pending(): boolean {
    return this.pendingAt !== null;
  }
}
