import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../src/game';
import { WALLET_KEY, saveWallet } from '../src/shop';
import { StorageLike } from '../src/startupFlow';

function installLocalStorage(balance: number): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  const store: StorageLike & { data: Record<string, string> } = {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
  saveWallet(balance, store);
  vi.stubGlobal('localStorage', store);
  return store;
}

describe('GameState · persistent surfcoin wallet', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts a new run with the wallet balance read from storage', () => {
    installLocalStorage(137);
    const state = new GameState();
    expect(state.coins).toBe(137);
  });

  it('falls back to zero when storage is not available', () => {
    vi.stubGlobal('localStorage', undefined);
    const state = new GameState();
    expect(state.coins).toBe(0);
  });

  it('syncs the HUD wallet after a shop purchase', () => {
    installLocalStorage(250);
    const state = new GameState();
    state.coins -= 100;
    saveWallet(state.coins);
    expect(state.coins).toBe(150);
    state.syncWallet();
    expect(state.coins).toBe(150);
    state.syncWallet(42);
    expect(state.coins).toBe(42);
    state.syncWallet(-5);
    expect(state.coins).toBe(0);
  });

  it('keeps the wallet across restarts instead of resetting it to zero', () => {
    const store = installLocalStorage(250);
    const state = new GameState();
    store.setItem(WALLET_KEY, '90');
    state.restart();
    expect(state.coins).toBe(90);
  });
});
