import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../src/game';
import { levelForCoins } from '../src/difficulty';
import { WALLET_KEY, saveWallet } from '../src/shop';
import { StorageLike } from '../src/startupFlow';

const HIGH_SCORE_KEY = 'irlsurfer_high_score';

function installStorage(
  balance: number,
  highScore?: number,
): StorageLike & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  const store: StorageLike & { data: Record<string, string> } = {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
  saveWallet(balance, store);
  if (highScore !== undefined) store.setItem(HIGH_SCORE_KEY, String(highScore));
  vi.stubGlobal('localStorage', store);
  return store;
}

describe('GameState · Masterclass demo scoring is not persisted', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows earned surfcoins in the HUD but never writes them to storage', () => {
    const store = installStorage(10);
    const state = new GameState();
    state.beginUnpersistedRun();

    state.coins += 1;
    state.persistWallet();
    state.coins += 2;
    state.persistWallet();

    expect(state.coins).toBe(13);
    expect(store.data[WALLET_KEY]).toBe('10');
  });

  it('rolls the wallet and level back to saved values on exit', () => {
    const store = installStorage(10);
    const state = new GameState();
    expect(state.level).toBe(levelForCoins(10));

    state.beginUnpersistedRun();
    state.coins = 205;
    state.level = levelForCoins(state.coins);
    state.persistWallet();
    expect(state.level).toBe(11);

    state.endUnpersistedRun();
    expect(state.coins).toBe(10);
    expect(state.level).toBe(levelForCoins(10));
    expect(store.data[WALLET_KEY]).toBe('10');
  });

  it('updates the HUD high score for show without overwriting the saved record', () => {
    const store = installStorage(5, 100);
    const state = new GameState();
    state.beginUnpersistedRun();

    state.score = 999;
    state.saveHighScore();
    expect(state.highScore).toBe(999);
    expect(store.data[HIGH_SCORE_KEY]).toBe('100');

    state.endUnpersistedRun();
    expect(state.highScore).toBe(100);
    expect(state.score).toBe(0);
    expect(state.isNewHighScore).toBe(false);
  });

  it('restores the pre-Masterclass score on exit', () => {
    installStorage(40);
    const state = new GameState();
    state.score = 120;

    state.beginUnpersistedRun();
    state.score = 500;
    state.coins = 180;
    state.persistWallet();

    state.endUnpersistedRun();
    expect(state.score).toBe(120);
    expect(state.coins).toBe(40);
    expect(state.level).toBe(levelForCoins(40));
  });

  it('does not survive a reload while the run is still unpersisted', () => {
    const store = installStorage(7, 50);
    const state = new GameState();
    state.beginUnpersistedRun();
    state.score = 400;
    state.saveHighScore();
    state.coins = 77;
    state.persistWallet();

    const reloaded = new GameState();
    expect(reloaded.coins).toBe(7);
    expect(reloaded.highScore).toBe(50);
    expect(store.data[WALLET_KEY]).toBe('7');
  });

  it('keeps the original snapshot when begin is called twice and end is a no-op outside the mode', () => {
    installStorage(0);
    const state = new GameState();
    state.score = 80;

    state.endUnpersistedRun();
    expect(state.score).toBe(80);

    state.beginUnpersistedRun();
    state.score = 300;
    state.beginUnpersistedRun();
    state.endUnpersistedRun();
    expect(state.score).toBe(80);
  });

  it('cancels a fake level-up insert that paused the run during Masterclass', () => {
    installStorage(0);
    const state = new GameState();
    state.beginUnpersistedRun();
    state.level = 3;
    state.celebrationLevel = 3;
    state.celebrationRemaining = 4;
    state.isPaused = true;

    state.endUnpersistedRun();
    expect(state.celebrationRemaining).toBe(0);
    expect(state.celebrationLevel).toBe(0);
    expect(state.isPaused).toBe(false);
  });
});
