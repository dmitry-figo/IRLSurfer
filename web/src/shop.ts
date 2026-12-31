/**
 * In-game shop «Игривый сёрфер»: single surfcoin currency, wallet persistence,
 * skin prices, ownership statuses (not bought / bought / gifted) and the
 * acquisition date/time of every item.
 *
 * Pure logic, no DOM: storage is injected (StorageLike) so the whole lifecycle
 * is unit-testable in Node.
 */

import { StorageLike } from './startupFlow';
import { Skin, isSkin } from './skins';
import { Lang, t } from './i18n';

export const WALLET_KEY = 'irlsurfer_wallet';
export const SHOP_ITEMS_KEY = 'irlsurfer_shop_items';
export const FIRST_LAUNCH_KEY = 'irlsurfer_first_launch';

export type ShopStatus = 'unowned' | 'bought' | 'gifted';

export type ShopEntrySource = 'hud' | 'skinMenu' | 'gameOver';

export interface ShopItemDef {
  skin: Skin;
  /** Price in surfcoins (the one and only in-game currency). */
  price: number;
  /** Card artwork hint: emoji badge shown next to the hat preview. */
  icon: string;
  /** Card gradient accent colors. */
  accent: string;
  accent2: string;
  nameKey: string;
  descKey: string;
}

/** First showcase window of the shop. */
export const SHOP_CATALOG: ShopItemDef[] = [
  {
    skin: 'classic',
    price: 0,
    icon: '🏖️',
    accent: '#fb923c',
    accent2: '#f43f5e',
    nameKey: 'shop.name.classic',
    descKey: 'shop.desc.classic',
  },
  {
    skin: 'winter',
    price: 100,
    icon: '⛄',
    accent: '#38bdf8',
    accent2: '#2563eb',
    nameKey: 'shop.name.winter',
    descKey: 'shop.desc.winter',
  },
  {
    skin: 'christmas',
    price: 200,
    icon: '🎄',
    accent: '#f87171',
    accent2: '#b91c1c',
    nameKey: 'shop.name.christmas',
    descKey: 'shop.desc.christmas',
  },
  {
    skin: 'newyear',
    price: 300,
    icon: '❄️',
    accent: '#a78bfa',
    accent2: '#4338ca',
    nameKey: 'shop.name.newyear',
    descKey: 'shop.desc.newyear',
  },
];

export function shopItem(skin: Skin): ShopItemDef | undefined {
  return SHOP_CATALOG.find((item) => item.skin === skin);
}

export function shopPrice(skin: Skin): number {
  return shopItem(skin)?.price ?? 0;
}

export interface ItemOwnership {
  status: 'bought' | 'gifted';
  /** ISO date/time when the item was bought or gifted. */
  acquiredAt: string;
}

export interface ShopState {
  /** Wallet balance in surfcoins (persisted). */
  wallet: number;
  /** ISO date/time of the very first launch of the game. */
  firstLaunchAt: string;
  items: Partial<Record<Skin, ItemOwnership>>;
}

function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function storeOf(storage?: StorageLike | null): StorageLike | null {
  return storage === undefined ? safeLocalStorage() : storage;
}

function toIso(now?: Date | string | number): string {
  const date =
    now === undefined
      ? new Date()
      : now instanceof Date
        ? now
        : new Date(now);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

export function loadWallet(storage?: StorageLike | null): number {
  const store = storeOf(storage);
  if (!store) return 0;
  try {
    const raw = store.getItem(WALLET_KEY);
    if (raw === null) return 0;
    const value = Number.parseInt(raw, 10);
    if (!Number.isFinite(value) || value < 0) return 0;
    return Math.floor(value);
  } catch {
    return 0;
  }
}

export function saveWallet(balance: number, storage?: StorageLike | null): void {
  const store = storeOf(storage);
  if (!store) return;
  const safe = Number.isFinite(balance) ? Math.max(0, Math.floor(balance)) : 0;
  try {
    store.setItem(WALLET_KEY, String(safe));
  } catch {
    // Storage unavailable — the wallet still lives for this session.
  }
}

/** Records the first launch timestamp (gift date of the classic skin) once. */
export function ensureFirstLaunch(
  storage?: StorageLike | null,
  now?: Date | string | number,
): string {
  const store = storeOf(storage);
  if (!store) return toIso(now);
  try {
    const saved = store.getItem(FIRST_LAUNCH_KEY);
    if (saved && !Number.isNaN(new Date(saved).getTime())) return saved;
    const stamp = toIso(now);
    store.setItem(FIRST_LAUNCH_KEY, stamp);
    return stamp;
  } catch {
    return toIso(now);
  }
}

function parseItems(raw: string | null): Partial<Record<Skin, ItemOwnership>> {
  if (!raw) return {};
  const items: Partial<Record<Skin, ItemOwnership>> = {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return items;
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isSkin(key)) continue;
      if (!value || typeof value !== 'object') continue;
      const entry = value as { status?: unknown; acquiredAt?: unknown };
      if (entry.status !== 'bought' && entry.status !== 'gifted') continue;
      const acquiredAt =
        typeof entry.acquiredAt === 'string' &&
        !Number.isNaN(new Date(entry.acquiredAt).getTime())
          ? entry.acquiredAt
          : null;
      if (!acquiredAt) continue;
      items[key] = { status: entry.status, acquiredAt };
    }
  } catch {
    return {};
  }
  return items;
}

export function saveShopState(state: ShopState, storage?: StorageLike | null): void {
  const store = storeOf(storage);
  if (!store) return;
  saveWallet(state.wallet, store);
  try {
    store.setItem(SHOP_ITEMS_KEY, JSON.stringify(state.items));
  } catch {
    // Ignore storage failures; the session keeps its state.
  }
}

/**
 * Loads the whole shop state from storage. On the very first launch the
 * classic California skin is gifted with the first-launch date/time, so it is
 * already owned and shown as «Куплено».
 */
export function loadShopState(
  storage?: StorageLike | null,
  now?: Date | string | number,
): ShopState {
  const store = storeOf(storage);
  const firstLaunchAt = ensureFirstLaunch(store, now);
  const wallet = loadWallet(store);
  let items: Partial<Record<Skin, ItemOwnership>> = {};
  if (store) {
    try {
      items = parseItems(store.getItem(SHOP_ITEMS_KEY));
    } catch {
      items = {};
    }
  }
  let changed = false;
  if (!items.classic) {
    items = {
      ...items,
      classic: { status: 'gifted', acquiredAt: firstLaunchAt },
    };
    changed = true;
  }
  const state: ShopState = { wallet, firstLaunchAt, items };
  if (changed) {
    try {
      store?.setItem(SHOP_ITEMS_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }
  return state;
}

export function itemOwnership(state: ShopState, skin: Skin): ItemOwnership | null {
  return state.items[skin] ?? null;
}

export function itemStatus(state: ShopState, skin: Skin): ShopStatus {
  return itemOwnership(state, skin)?.status ?? 'unowned';
}

/** Availability rule: only bought or gifted items may be selected in the UI. */
export function isItemOwned(state: ShopState, skin: Skin): boolean {
  const ownership = itemOwnership(state, skin);
  return ownership?.status === 'bought' || ownership?.status === 'gifted';
}

export type ShopButtonKind = 'owned' | 'insufficient' | 'buy';

export interface ShopButtonState {
  kind: ShopButtonKind;
  label: string;
  enabled: boolean;
}

/** [Куплено | Не хватает | Купить]: only «Купить» is enabled. */
export function shopButtonState(state: ShopState, skin: Skin): ShopButtonState {
  if (isItemOwned(state, skin)) {
    return { kind: 'owned', label: t('shop.btnOwned'), enabled: false };
  }
  const price = shopPrice(skin);
  if (state.wallet < price) {
    return { kind: 'insufficient', label: t('shop.btnInsufficient'), enabled: false };
  }
  return { kind: 'buy', label: t('shop.btnBuy'), enabled: true };
}

export interface BuyResult {
  ok: boolean;
  reason?: 'unknown' | 'owned' | 'insufficient';
  state: ShopState;
}

/**
 * Click on «Купить»: item becomes bought with the current date/time, its price
 * is deducted from the wallet, and both survive a reload.
 */
export function buyShopItem(
  state: ShopState,
  skin: Skin,
  now?: Date | string | number,
  storage?: StorageLike | null,
): BuyResult {
  const def = shopItem(skin);
  if (!def) return { ok: false, reason: 'unknown', state };
  if (isItemOwned(state, skin)) return { ok: false, reason: 'owned', state };
  if (state.wallet < def.price) return { ok: false, reason: 'insufficient', state };

  const next: ShopState = {
    ...state,
    wallet: state.wallet - def.price,
    items: {
      ...state.items,
      [skin]: { status: 'bought', acquiredAt: toIso(now) },
    },
  };
  saveShopState(next, storage);
  return { ok: true, state: next };
}

/** Delay before the run unpauses after a purchase is applied on return. */
export const SHOP_RESUME_DELAY_MS = 2000;

export interface ShopReturnPlan {
  /** Skin to equip immediately on return (bought during this shop visit). */
  applySkin: Skin | null;
  /** How the paused run should be resumed. */
  resume: 'now' | 'delayed' | 'none';
  resumeDelayMs: number;
  /** Return to the skin menu instead of straight to the run. */
  reopenSkinMenu: boolean;
}

/**
 * Decides what happens when the shop closes: a bought skin is applied and the
 * run is unpaused after 2 seconds (so the player sees the new look), while a
 * visit without a purchase keeps the previous behaviour.
 */
export function shopReturnPlan(
  source: ShopEntrySource,
  purchased: Skin | null,
): ShopReturnPlan {
  if (source === 'gameOver') {
    // The run is already over: apply a bought skin and return to the summary.
    return { applySkin: purchased, resume: 'none', resumeDelayMs: 0, reopenSkinMenu: false };
  }
  if (purchased) {
    return {
      applySkin: purchased,
      resume: 'delayed',
      resumeDelayMs: SHOP_RESUME_DELAY_MS,
      reopenSkinMenu: source === 'skinMenu',
    };
  }
  if (source === 'hud') {
    return { applySkin: null, resume: 'now', resumeDelayMs: 0, reopenSkinMenu: false };
  }
  return { applySkin: null, resume: 'none', resumeDelayMs: 0, reopenSkinMenu: true };
}

/** Localized DD.MM.YYYY, HH:MM stamp of the acquisition date/time. */
export function formatAcquiredAt(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const p = (n: number): string => String(n).padStart(2, '0');
  const day = p(date.getDate());
  const month = p(date.getMonth() + 1);
  const year = date.getFullYear();
  const hours = p(date.getHours());
  const minutes = p(date.getMinutes());
  void lang;
  return `${day}.${month}.${year}, ${hours}:${minutes}`;
}
