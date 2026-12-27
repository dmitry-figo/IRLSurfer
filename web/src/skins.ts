/**
 * Game visual skins (classic beach vs. Christmas winter).
 * Pure logic, no DOM: persisted choice + toggle, unit-testable in Node.
 */

import { StorageLike } from './startupFlow';

export type Skin = 'classic' | 'christmas';

export const SKIN_KEY = 'irlsurfer_skin';
export const ALL_SKINS: Skin[] = ['classic', 'christmas'];

export function isSkin(value: unknown): value is Skin {
  return value === 'classic' || value === 'christmas';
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

export function nextSkin(skin: Skin): Skin {
  return skin === 'classic' ? 'christmas' : 'classic';
}
