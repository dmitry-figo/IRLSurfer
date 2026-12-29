import { describe, it, expect, beforeEach } from 'vitest';
import {
  FIRST_LAUNCH_KEY,
  SHOP_CATALOG,
  SHOP_ITEMS_KEY,
  WALLET_KEY,
  buyShopItem,
  ensureFirstLaunch,
  formatAcquiredAt,
  isItemOwned,
  itemOwnership,
  itemStatus,
  loadShopState,
  loadWallet,
  saveWallet,
  shopButtonState,
  shopItem,
  shopPrice,
  shopReturnPlan,
  SHOP_RESUME_DELAY_MS,
} from '../src/shop';
import { StorageLike } from '../src/startupFlow';
import { setLang, t } from '../src/i18n';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string): void {
      data[key] = value;
    },
  };
}

const T0 = new Date('2025-01-02T03:04:05.000Z');
const T1 = new Date('2025-06-07T08:09:10.000Z');

function richState() {
  const store = memoryStorage({ [WALLET_KEY]: '250' });
  return { store, state: loadShopState(store, T0) };
}

describe('Shop catalogue (Игривый сёрфер)', () => {
  beforeEach(() => setLang('ru'));

  it('lists the first showcase with surfcoin prices and one currency', () => {
    expect(SHOP_CATALOG.map((i) => i.skin)).toEqual([
      'classic',
      'winter',
      'christmas',
      'newyear',
    ]);
    expect(shopPrice('classic')).toBe(0);
    expect(shopPrice('winter')).toBe(100);
    expect(shopPrice('christmas')).toBe(200);
    expect(shopPrice('newyear')).toBe(300);
    expect(shopItem('winter')?.price).toBe(100);
  });

  it('has witty localized descriptions for every showcase card', () => {
    for (const def of SHOP_CATALOG) {
      const ru = t(def.descKey);
      expect(ru).not.toBe(def.descKey);
      expect(ru.length).toBeGreaterThan(15);
      expect(t(def.nameKey)).not.toBe(def.nameKey);
    }
    setLang('en');
    for (const def of SHOP_CATALOG) {
      expect(t(def.descKey)).not.toBe(def.descKey);
    }
    setLang('ru');
  });
});

describe('Shop wallet and ownership persistence', () => {
  it('starts with an empty wallet and the classic skin gifted on first launch', () => {
    const store = memoryStorage();
    const state = loadShopState(store, T0);
    expect(state.wallet).toBe(0);
    expect(itemStatus(state, 'classic')).toBe('gifted');
    expect(state.items.classic?.acquiredAt).toBe(T0.toISOString());
    expect(state.firstLaunchAt).toBe(T0.toISOString());
    expect(store.data[FIRST_LAUNCH_KEY]).toBe(T0.toISOString());
    expect(itemStatus(state, 'winter')).toBe('unowned');
    expect(itemStatus(state, 'christmas')).toBe('unowned');
    expect(itemStatus(state, 'newyear')).toBe('unowned');
    expect(isItemOwned(state, 'classic')).toBe(true);
    expect(isItemOwned(state, 'winter')).toBe(false);
  });

  it('keeps the first launch date/time of the gift across reloads', () => {
    const store = memoryStorage();
    const first = loadShopState(store, T0);
    const again = loadShopState(store, T1);
    expect(itemOwnership(again, 'classic')).toEqual({
      status: 'gifted',
      acquiredAt: T0.toISOString(),
    });
    expect(again.firstLaunchAt).toBe(first.firstLaunchAt);
    expect(ensureFirstLaunch(store, T1)).toBe(T0.toISOString());
  });

  it('persists the wallet balance and survives reload', () => {
    const store = memoryStorage();
    expect(loadWallet(store)).toBe(0);
    saveWallet(245, store);
    expect(store.data[WALLET_KEY]).toBe('245');
    expect(loadWallet(store)).toBe(245);
    expect(loadShopState(store, T0).wallet).toBe(245);
  });

  it('treats garbage wallet data and broken storage as zero', () => {
    expect(loadWallet(memoryStorage({ [WALLET_KEY]: 'abc' }))).toBe(0);
    expect(loadWallet(memoryStorage({ [WALLET_KEY]: '-50' }))).toBe(0);
    const throwing: StorageLike = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(loadWallet(throwing)).toBe(0);
    expect(() => saveWallet(10, throwing)).not.toThrow();
    const state = loadShopState(throwing, T0);
    expect(state.wallet).toBe(0);
    expect(isItemOwned(state, 'classic')).toBe(true);
  });

  it('treats garbage stored items as not owned but always gifts classic', () => {
    const store = memoryStorage({
      [SHOP_ITEMS_KEY]: JSON.stringify({
        winter: { status: 'nonsense', acquiredAt: 'x' },
        christmas: { status: 'bought', acquiredAt: T0.toISOString() },
        newyear: 'oops',
      }),
    });
    const state = loadShopState(store, T1);
    expect(itemStatus(state, 'classic')).toBe('gifted');
    expect(itemStatus(state, 'winter')).toBe('unowned');
    expect(itemStatus(state, 'christmas')).toBe('bought');
    expect(itemStatus(state, 'newyear')).toBe('unowned');
  });
});

describe('Shop button states and purchases', () => {
  it('offers [Купить] only when unowned and the wallet is enough', () => {
    const { state } = richState();
    expect(shopButtonState(state, 'classic')).toEqual({
      kind: 'owned',
      label: 'Куплено',
      enabled: false,
    });
    expect(shopButtonState(state, 'winter')).toEqual({
      kind: 'buy',
      label: 'Купить',
      enabled: true,
    });
    expect(shopButtonState(state, 'newyear')).toEqual({
      kind: 'insufficient',
      label: 'Не хватает',
      enabled: false,
    });
    setLang('en');
    expect(shopButtonState(state, 'winter').label).toBe('Buy');
    expect(shopButtonState(state, 'newyear').label).toBe('Not enough');
    expect(shopButtonState(state, 'classic').label).toBe('Owned');
    setLang('ru');
  });

  it('shows a gifted item with the [Куплено] status in the shop', () => {
    const { state } = richState();
    expect(shopButtonState(state, 'classic').label).toBe('Куплено');
    expect(itemStatus(state, 'classic')).toBe('gifted');
  });

  it('buying deducts the price, records the date/time and makes the skin available', () => {
    const { store, state } = richState();
    const result = buyShopItem(state, 'winter', T1, store);
    expect(result.ok).toBe(true);
    expect(result.state.wallet).toBe(150);
    expect(itemOwnership(result.state, 'winter')).toEqual({
      status: 'bought',
      acquiredAt: T1.toISOString(),
    });
    expect(isItemOwned(result.state, 'winter')).toBe(true);
    expect(shopButtonState(result.state, 'winter')).toEqual({
      kind: 'owned',
      label: 'Куплено',
      enabled: false,
    });

    // Survives a reload from storage.
    const reloaded = loadShopState(store, new Date('2025-07-01T00:00:00.000Z'));
    expect(reloaded.wallet).toBe(150);
    expect(itemOwnership(reloaded, 'winter')).toEqual({
      status: 'bought',
      acquiredAt: T1.toISOString(),
    });
    expect(isItemOwned(reloaded, 'winter')).toBe(true);
  });

  it('refuses purchases without enough coins, of owned items and twice', () => {
    const { store, state } = richState();
    const poor = buyShopItem(state, 'newyear', T1, store);
    expect(poor.ok).toBe(false);
    expect(poor.reason).toBe('insufficient');
    expect(poor.state.wallet).toBe(250);
    expect(isItemOwned(poor.state, 'newyear')).toBe(false);

    const gift = buyShopItem(state, 'classic', T1, store);
    expect(gift.ok).toBe(false);
    expect(gift.reason).toBe('owned');

    const first = buyShopItem(state, 'winter', T1, store);
    expect(first.ok).toBe(true);
    const second = buyShopItem(first.state, 'winter', T0, store);
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('owned');
    expect(second.state.wallet).toBe(150);

    const unknown = buyShopItem(state, 'summer' as never, T1, store);
    expect(unknown.ok).toBe(false);
    expect(unknown.reason).toBe('unknown');
  });

  it('formats the acquisition date and time', () => {
    const iso = T1.toISOString();
    const ru = formatAcquiredAt(iso, 'ru');
    expect(ru).toMatch(/\d{2}\.\d{2}\.\d{4}/);
    expect(ru).toMatch(/\d{2}:\d{2}/);
    expect(formatAcquiredAt('not-a-date', 'ru')).toBe('—');
  });
});

describe('Shop return plan and winter slogan', () => {
  it('uses the SPORT slogan on the winter card', () => {
    expect(t('shop.desc.winter')).toBe('Снеговик в шапке SPORT: мороз злее - стиль крепче.');
    setLang('en');
    expect(t('shop.desc.winter')).toContain('SPORT');
    setLang('ru');
  });

  it('applies the bought skin and unpauses the run after 2 seconds', () => {
    expect(SHOP_RESUME_DELAY_MS).toBe(2000);
    expect(shopReturnPlan('hud', 'winter')).toEqual({
      applySkin: 'winter',
      resume: 'delayed',
      resumeDelayMs: 2000,
      reopenSkinMenu: false,
    });
    expect(shopReturnPlan('skinMenu', 'newyear')).toEqual({
      applySkin: 'newyear',
      resume: 'delayed',
      resumeDelayMs: 2000,
      reopenSkinMenu: true,
    });
  });

  it('keeps the old return behaviour when nothing was bought', () => {
    expect(shopReturnPlan('hud', null)).toEqual({
      applySkin: null,
      resume: 'now',
      resumeDelayMs: 0,
      reopenSkinMenu: false,
    });
    expect(shopReturnPlan('skinMenu', null)).toEqual({
      applySkin: null,
      resume: 'none',
      resumeDelayMs: 0,
      reopenSkinMenu: true,
    });
  });
});
