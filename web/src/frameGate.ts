/**
 * Adaptive frame pacing for pose inference.
 *
 * On weak GPUs (e.g. integrated Intel) one detectForVideo call costs ~35-45 ms,
 * which saturates the main thread at the 30 Hz camera rate and starves the game
 * render loop. Above a cost threshold we process every other camera frame so
 * the game loop keeps its budget; on fast GPUs every frame is processed.
 */

export const SLOW_INFERENCE_MS = 25;
export const THROTTLED_INTERVAL_MS = 55;

export class FrameGate {
  private lastProcessedMs = -Infinity;
  private minIntervalMs = 0;

  /** Choose pacing from the measured average inference cost (ms/frame). */
  setCostEstimate(avgDetectMs: number): void {
    this.minIntervalMs = avgDetectMs > SLOW_INFERENCE_MS ? THROTTLED_INTERVAL_MS : 0;
  }

  get intervalMs(): number {
    return this.minIntervalMs;
  }

  shouldProcess(nowMs: number): boolean {
    if (nowMs - this.lastProcessedMs < this.minIntervalMs) return false;
    this.lastProcessedMs = nowMs;
    return true;
  }

  reset(): void {
    this.lastProcessedMs = -Infinity;
  }
}
