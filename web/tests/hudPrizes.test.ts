import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DICTIONARY, setLang, t } from '../src/i18n';

describe('HUD counter uses a universal word for all collectibles', () => {
  beforeEach(() => setLang('ru'));

  it('labels the counter as ПРИЗЫ / PRIZES instead of starfish/звёзды', () => {
    expect(DICTIONARY['hud.starfish']).toBeUndefined();
    expect(t('hud.prizes', { coins: 7 })).toBe('★ ПРИЗЫ: 7');
    setLang('en');
    expect(t('hud.prizes', { coins: 7 })).toBe('★ PRIZES: 7');
    setLang('ru');
  });

  it('is what the in-game top bar actually renders', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain("t('hud.prizes', { coins: this.state.coins })");
    expect(src).not.toContain("t('hud.starfish'");
  });
});
