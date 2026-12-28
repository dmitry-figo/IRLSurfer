/**
 * Game visual skins: California beach, Catholic Christmas and Russian New Year.
 * Pure logic, no DOM: persisted choice + cycling, unit-testable in Node.
 */

import { StorageLike } from './startupFlow';

export type Skin = 'classic' | 'christmas' | 'newyear' | 'winter';

export const SKIN_KEY = 'irlsurfer_skin';
export const ALL_SKINS: Skin[] = ['classic', 'christmas', 'newyear', 'winter'];

export function isSkin(value: unknown): value is Skin {
  return value === 'classic' || value === 'christmas' || value === 'newyear' || value === 'winter';
}

function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/** Default skin is the classic beach look; garbage falls back to it. */
export function loadSkin(storage?: StorageLike | null): Skin {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return 'classic';
  try {
    const raw = store.getItem(SKIN_KEY);
    return isSkin(raw) ? raw : 'classic';
  } catch {
    return 'classic';
  }
}

export function saveSkin(skin: Skin, storage?: StorageLike | null): void {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return;
  try {
    store.setItem(SKIN_KEY, skin);
  } catch {
    // Storage unavailable — the skin still applies for this session.
  }
}

/** Cycles classic → christmas → newyear → winter → classic. */
export function nextSkin(skin: Skin): Skin {
  const index = ALL_SKINS.indexOf(skin);
  return ALL_SKINS[(index + 1) % ALL_SKINS.length];
}

/** Badge emoji shown on the skin toggle button. */
export function skinIcon(skin: Skin): string {
  if (skin === 'christmas') return '🎄';
  if (skin === 'newyear') return '🎆';
  if (skin === 'winter') return '⛄';
  return '🏖️';
}

/**
 * Obstacle set for the winter skins: only the Russian New Year skin shows the
 * reindeer / sleigh-with-Snow-Maiden pair; Christmas keeps the garland arch
 * and the gift mound.
 */
export function usesNewYearObstacles(skin: Skin): boolean {
  return skin === 'newyear';
}
