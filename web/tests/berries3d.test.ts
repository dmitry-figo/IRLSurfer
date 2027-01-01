import { describe, it, expect } from 'vitest';
import {
  BERRIES_MIN_SQUAT_GAP_MS,
  COINS_PER_SQUAT,
  SQUAT_DEEP_SW,
  SquatSession,
  berriesTexts,
  formatSquatCount,
  isDeepSquat,
  squatDepth,
  squatHintKind,
  squatHintText,
  type CoinWalletPort,
} from '../minigames/berries3d/logic';
import { WALLET_KEY, loadWallet, saveWallet } from '../src/shop';
import type { StorageLike } from '../src/startupFlow';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = String(value);
    },
  };
}

function walletPort(initialCoins: number): CoinWalletPort & { saves: number[] } {
  let wallet = initialCoins;
  const saves: number[] = [];
  return {
    saves,
    load: () => wallet,
    save: (balance: number) => {
      wallet = balance;
      saves.push(balance);
    },
  };
}

describe('Ягодки-3D: only deep squats are counted', () => {
  it('treats the DuckGate deep threshold as the boundary of a deep squat', () => {
    expect(SQUAT_DEEP_SW).toBe(0.8);
    expect(isDeepSquat(-0.8)).toBe(true);
    expect(isDeepSquat(-1.2)).toBe(true);
    expect(isDeepSquat(-0.79)).toBe(false);
    expect(isDeepSquat(-0.3)).toBe(false);
    expect(isDeepSquat(0)).toBe(false);
    expect(isDeepSquat(0.4)).toBe(false);
  });

  it('never awards coins for a squat that is not deep enough (no manual credits)', () => {
    const port = walletPort(10);
    const session = new SquatSession(port);

    const shallow = session.registerDeepSquat(-0.35, 1000);
    expect(shallow.counted).toBe(false);
    expect(shallow.coinsAdded).toBe(0);
    expect(shallow.balance).toBe(10);
    expect(session.count).toBe(0);
    expect(session.coinsEarned).toBe(0);
    expect(port.saves).toEqual([]);

    const deep = session.registerDeepSquat(-0.86, 1400);
    expect(deep.counted).toBe(true);
    expect(deep.coinsAdded).toBe(COINS_PER_SQUAT);
    expect(deep.balance).toBe(10 + COINS_PER_SQUAT);
    expect(session.count).toBe(1);
    expect(port.saves).toEqual([10 + COINS_PER_SQUAT]);
  });

  it('credits one coin per confirmed deep squat and increments the session counter', () => {
    const port = walletPort(0);
    const session = new SquatSession(port);
    session.registerDeepSquat(-0.9, 1000);
    session.registerDeepSquat(-0.95, 2000);
    session.registerDeepSquat(-0.81, 3000);
    expect(session.count).toBe(3);
    expect(session.coinsEarned).toBe(3 * COINS_PER_SQUAT);
    expect(session.balance).toBe(3 * COINS_PER_SQUAT);
    expect(port.saves).toEqual([1, 2, 3]);
  });

  it('ignores duplicate triggers that arrive faster than a real squat cycle', () => {
    const port = walletPort(5);
    const session = new SquatSession(port);
    expect(session.registerDeepSquat(-0.9, 1000).counted).toBe(true);
    expect(session.registerDeepSquat(-0.9, 1000 + BERRIES_MIN_SQUAT_GAP_MS - 1).counted).toBe(false);
    expect(session.count).toBe(1);
    expect(session.registerDeepSquat(-0.9, 1000 + BERRIES_MIN_SQUAT_GAP_MS).counted).toBe(true);
    expect(session.count).toBe(2);
    expect(session.balance).toBe(5 + 2 * COINS_PER_SQUAT);
  });

  it('credits the shared shop wallet (irlsurfer_wallet) without duplicating storage logic', () => {
    const storage = memoryStorage({ [WALLET_KEY]: '120' });
    const session = new SquatSession({
      load: () => loadWallet(storage),
      save: (balance) => saveWallet(balance, storage),
    });
    session.registerDeepSquat(-0.9, 1000);
    expect(loadWallet(storage)).toBe(120 + COINS_PER_SQUAT);
    expect(JSON.parse(storage.data[WALLET_KEY])).toBe(120 + COINS_PER_SQUAT);
    expect(session.balance).toBe(120 + COINS_PER_SQUAT);
  });
});

describe('Ягодки-3D: squat technique hints', () => {
  it('measures depth as a fraction of the deep squat threshold', () => {
    expect(squatDepth(0)).toBe(0);
    expect(squatDepth(0.5)).toBe(0);
    expect(squatDepth(-0.4)).toBeCloseTo(0.5, 5);
    expect(squatDepth(-0.8)).toBe(1);
    expect(squatDepth(-1.6)).toBe(1);
  });

  it('tells the user «ещё чуть-чуть» when the squat is close but not deep enough', () => {
    const texts = berriesTexts('ru');
    expect(texts.hintAlmost).toContain('Ещё чуть-чуть');
    expect(texts.hintAlmost).toContain('засчитаю');

    expect(squatHintKind({ poseValid: false, calibrating: false, dy: 0, duckPending: false, nowMs: 0, lastCountedAtMs: null })).toBe('noPose');
    expect(squatHintKind({ poseValid: true, calibrating: true, dy: 0, duckPending: false, nowMs: 0, lastCountedAtMs: null })).toBe('calibrating');
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: -0.1, duckPending: false, nowMs: 0, lastCountedAtMs: null })).toBe('ready');
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: -0.4, duckPending: false, nowMs: 0, lastCountedAtMs: null })).toBe('almost');
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: -0.2, duckPending: true, nowMs: 0, lastCountedAtMs: null })).toBe('almost');
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: -0.8, duckPending: false, nowMs: 0, lastCountedAtMs: null })).toBe('deep');
    expect(squatHintText('almost', 'ru')).toBe(texts.hintAlmost);
  });

  it('celebrates a counted squat briefly, then returns to the live hint', () => {
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: -0.9, duckPending: false, nowMs: 1500, lastCountedAtMs: 1000 })).toBe('counted');
    expect(squatHintKind({ poseValid: true, calibrating: false, dy: 0, duckPending: false, nowMs: 4000, lastCountedAtMs: 1000 })).toBe('ready');
    expect(squatHintText('counted', 'ru')).toContain(`+${COINS_PER_SQUAT}`);
  });

  it('formats the HUD counter as «× N» and provides the shop announcement strings', () => {
    expect(formatSquatCount(0)).toBe('× 0');
    expect(formatSquatCount(7)).toBe('× 7');

    const ru = berriesTexts('ru');
    expect(ru.title).toBe('Ягодки-3D');
    expect(ru.back).toBe('Вернуться');
    expect(ru.shopCardTitle).toBe('Как ещё поднять монеты');
    expect(ru.shopCardBtn).toBe('Наприседать');
    expect(ru.shopCardBtnTitle).toBe('Приседай реально - зарабатывай технично!');
    expect(ru.technique.length).toBeGreaterThan(2);

    const en = berriesTexts('en');
    expect(en.title).toBe('Berries 3D');
    expect(en.shopCardBtnTitle.length).toBeGreaterThan(0);
  });
});
