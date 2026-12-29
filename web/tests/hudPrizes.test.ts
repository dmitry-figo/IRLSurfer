import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DICTIONARY, setLang, t } from '../src/i18n';

describe('HUD counter labels collectibles as surfcoins', () => {
  beforeEach(() => setLang('ru'));

  it('labels the counter as СЁРФКОИНЫ / SURFCOINS instead of starfish/звёзды', () => {
    expect(DICTIONARY['hud.starfish']).toBeUndefined();
    expect(t('hud.prizes', { coins: 7 })).toBe('★ СЁРФКОИНЫ: 7');
    setLang('en');
    expect(t('hud.prizes', { coins: 7 })).toBe('★ SURFCOINS: 7');
    setLang('ru');
    expect(t('gameOver.starfish', { coins: 7 })).toBe('СОБРАНО СЁРФКОИНОВ: 7');
  });

  it('has a localized difficulty level label', () => {
    expect(t('hud.level', { level: 3 })).toBe('УР. 3');
    setLang('en');
    expect(t('hud.level', { level: 3 })).toBe('LVL 3');
    setLang('ru');
  });

  it('is what the in-game top bar actually renders', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain("t('hud.prizes', { coins: this.state.coins })");
    expect(src).toContain("t('hud.level', { level: levelForCoins(this.state.coins) })");
    expect(src).not.toContain("t('hud.starfish'");
  });
});
