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

  it('divides the final report score by 100 and prints max series as prizes-in-trail x trail count', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain("t('gameOver.finalScore', { score: Math.floor(this.state.score / 100) })");
    expect(t('gameOver.maxCombo', { prizes: 3, trails: 3 })).toBe('МАКС. СЕРИЯ: 3x3');
    setLang('en');
    expect(t('gameOver.maxCombo', { prizes: 3, trails: 3 })).toBe('MAX SWELL STREAK: 3x3');
    setLang('ru');
    expect(src).toContain('prizes: COIN_TRAIL_SIZE');
    expect(src).toContain('trails: this.state.maxCombo');
  });
});
