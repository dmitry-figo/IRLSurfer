import { describe, it, expect } from 'vitest';
import {
  SKIN_KEY,
  Skin,
  isSkin,
  loadSkin,
  nextSkin,
  saveSkin,
  skinIcon,
} from '../src/skins';
import { StorageLike } from '../src/startupFlow';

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

describe('Skins', () => {
  it('defaults to the classic beach skin', () => {
    expect(loadSkin(memoryStorage())).toBe('classic');
  });

  it('loads a persisted christmas skin', () => {
    expect(loadSkin(memoryStorage({ [SKIN_KEY]: 'christmas' }))).toBe('christmas');
  });

  it('treats garbage and broken storage as classic', () => {
    expect(loadSkin(memoryStorage({ [SKIN_KEY]: 'neon' }))).toBe('classic');
    const throwing: StorageLike = {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    };
    expect(loadSkin(throwing)).toBe('classic');
    expect(() => saveSkin('christmas', throwing)).not.toThrow();
    expect(loadSkin(null)).toBe('classic');
  });

  it('persists the chosen skin', () => {
    const store = memoryStorage();
    saveSkin('christmas', store);
    expect(store.data[SKIN_KEY]).toBe('christmas');
    expect(loadSkin(store)).toBe('christmas');
    saveSkin('classic', store);
    expect(loadSkin(store)).toBe('classic');
  });

  it('cycles classic -> christmas -> newyear -> winter -> classic', () => {
    expect(nextSkin('classic')).toBe('christmas');
    expect(nextSkin('christmas')).toBe('newyear');
    expect(nextSkin('newyear')).toBe('winter');
    expect(nextSkin('winter')).toBe('classic');
  });

  it('loads and persists the Russian New Year skin', () => {
    expect(loadSkin(memoryStorage({ [SKIN_KEY]: 'newyear' }))).toBe('newyear');
    const store = memoryStorage();
    saveSkin('newyear', store);
    expect(store.data[SKIN_KEY]).toBe('newyear');
    expect(loadSkin(store)).toBe('newyear');
  });

  it('loads and persists the Winter snowman skin', () => {
    expect(loadSkin(memoryStorage({ [SKIN_KEY]: 'winter' }))).toBe('winter');
    const store = memoryStorage();
    saveSkin('winter', store);
    expect(store.data[SKIN_KEY]).toBe('winter');
    expect(loadSkin(store)).toBe('winter');
  });

  it('maps each skin to its badge emoji', () => {
    expect(skinIcon('classic')).toBe('🏖️');
    expect(skinIcon('christmas')).toBe('🎄');
    expect(skinIcon('newyear')).toBe('🎆');
    expect(skinIcon('winter')).toBe('⛄');
  });

  it('validates skin ids', () => {
    const valid: Skin[] = ['classic', 'christmas', 'newyear', 'winter'];
    expect(valid.every(isSkin)).toBe(true);
    expect(isSkin('summer')).toBe(false);
    expect(isSkin(null)).toBe(false);
  });
});
