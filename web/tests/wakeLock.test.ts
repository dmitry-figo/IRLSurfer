import { describe, expect, it, vi } from 'vitest';
import {
  ScreenWakeKeeper,
  WakeLockPort,
  WakeLockSentinelLike,
} from '../src/wakeLock';

interface FakeSentinel extends WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
  removeEventListener(type: 'release', listener: () => void): void;
  /** Simulates the OS/browser dropping the lock (tab hidden, battery saver). */
  fireRelease(): void;
}

function makeSentinel(): FakeSentinel {
  const listeners = new Set<() => void>();
  const sentinel: FakeSentinel = {
    released: false,
    release: vi.fn(async () => {
      sentinel.released = true;
    }),
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
    fireRelease: () => {
      sentinel.released = true;
      for (const l of [...listeners]) l();
    },
  };
  return sentinel;
}

function makePort(
  options: { supported?: boolean; request?: () => Promise<WakeLockSentinelLike | null> } = {},
): WakeLockPort & { request: ReturnType<typeof vi.fn> } {
  const supported = options.supported ?? true;
  const request = vi.fn(
    options.request ?? (async () => makeSentinel()),
  );
  return {
    request,
    isSupported: () => supported,
  };
}

describe('ScreenWakeKeeper · keep the screen awake during play', () => {
  it('requests a screen wake lock when awake mode is wanted', async () => {
    const port = makePort();
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    expect(port.request).toHaveBeenCalledTimes(1);
    expect(keeper.isHeld).toBe(true);
  });

  it('releases the lock when awake mode is no longer wanted', async () => {
    const sentinel = makeSentinel();
    const port = makePort({ request: async () => sentinel });
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    await keeper.setWanted(false);
    expect(sentinel.release).toHaveBeenCalledTimes(1);
    expect(keeper.isHeld).toBe(false);
  });

  it('is a no-op where the Screen Wake Lock API is unsupported', async () => {
    const port = makePort({ supported: false });
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    expect(port.request).not.toHaveBeenCalled();
    expect(keeper.isHeld).toBe(false);
  });

  it('does not request a second lock while one is already held', async () => {
    const port = makePort();
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    await keeper.setWanted(true);
    await keeper.setWanted(true);
    expect(port.request).toHaveBeenCalledTimes(1);
  });

  it('releases a lock that arrives after awake mode was already turned off', async () => {
    let resolveRequest: (s: WakeLockSentinelLike) => void = () => {};
    const pending = new Promise<WakeLockSentinelLike>((resolve) => {
      resolveRequest = resolve;
    });
    const sentinel = makeSentinel();
    const port = makePort({ request: () => pending });
    const keeper = new ScreenWakeKeeper(port);

    const acquire = keeper.setWanted(true);
    await keeper.setWanted(false);
    resolveRequest(sentinel);
    await acquire;

    expect(sentinel.release).toHaveBeenCalledTimes(1);
    expect(keeper.isHeld).toBe(false);
  });

  it('re-acquires after the browser drops the lock on tab hide/show', async () => {
    const first = makeSentinel();
    const second = makeSentinel();
    const queue = [first, second];
    const port = makePort({ request: async () => queue.shift() ?? makeSentinel() });
    const keeper = new ScreenWakeKeeper(port);

    await keeper.setWanted(true);
    first.fireRelease();
    expect(keeper.isHeld).toBe(false);

    await keeper.setWanted(true);
    expect(port.request).toHaveBeenCalledTimes(2);
    expect(keeper.isHeld).toBe(true);
  });

  it('tolerates a rejected request and retries on the next sync', async () => {
    const port = makePort({
      request: vi
        .fn()
        .mockRejectedValueOnce(new Error('NotAllowedError'))
        .mockResolvedValueOnce(makeSentinel()),
    });
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    expect(keeper.isHeld).toBe(false);
    await keeper.setWanted(true);
    expect(port.request).toHaveBeenCalledTimes(2);
    expect(keeper.isHeld).toBe(true);
  });

  it('ignores a rejected release but still forgets the lock', async () => {
    const sentinel = makeSentinel();
    sentinel.release = vi.fn(async () => {
      throw new Error('InvalidStateError');
    });
    const port = makePort({ request: async () => sentinel });
    const keeper = new ScreenWakeKeeper(port);
    await keeper.setWanted(true);
    await expect(keeper.setWanted(false)).resolves.toBeUndefined();
    expect(keeper.isHeld).toBe(false);
  });
});
