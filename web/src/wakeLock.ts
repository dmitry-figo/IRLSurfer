/**
 * Screen Wake Lock keeper (pure logic, no DOM).
 *
 * Keeps the display from sleeping during an active run / Masterclass. The
 * browser drops the lock automatically when the tab is hidden, so the keeper
 * forgets such a lock and re-acquires it on the next sync once the player is
 * back. All API access goes through an injectable port for Node tests.
 */

export interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
  removeEventListener?(type: 'release', listener: () => void): void;
}

export interface WakeLockPort {
  isSupported(): boolean;
  request(): Promise<WakeLockSentinelLike | null>;
}

async function safeRelease(sentinel: WakeLockSentinelLike): Promise<void> {
  try {
    if (!sentinel.released) await sentinel.release();
  } catch {
    // Already released / invalid state: nothing left to do.
  }
}

export class ScreenWakeKeeper {
  private wanted = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private acquiring: Promise<void> | null = null;

  constructor(private readonly port: WakeLockPort) {}

  /** True while a live wake-lock sentinel is held. */
  get isHeld(): boolean {
    return this.sentinel !== null && !this.sentinel.released;
  }

  /** Declares whether the screen must stay awake; idempotent. */
  setWanted(wanted: boolean): Promise<void> {
    this.wanted = wanted;
    return wanted ? this.acquire() : this.release();
  }

  private acquire(): Promise<void> {
    if (this.isHeld) return Promise.resolve();
    if (this.acquiring) return this.acquiring;
    if (!this.port.isSupported()) return Promise.resolve();

    const run = (async () => {
      let sentinel: WakeLockSentinelLike | null = null;
      try {
        sentinel = await this.port.request();
      } catch {
        return; // Denied (permissions policy, battery saver): try next sync.
      }
      if (!sentinel) return;
      if (!this.wanted) {
        await safeRelease(sentinel);
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (this.sentinel === sentinel) this.sentinel = null;
      });
    })();

    this.acquiring = run;
    return run.finally(() => {
      if (this.acquiring === run) this.acquiring = null;
    });
  }

  private async release(): Promise<void> {
    // An in-flight request is not awaited: once it settles it sees
    // `wanted === false` and releases itself.
    const sentinel = this.sentinel;
    this.sentinel = null;
    if (sentinel) await safeRelease(sentinel);
  }
}
