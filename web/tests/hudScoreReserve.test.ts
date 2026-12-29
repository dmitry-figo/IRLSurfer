import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { setLang, t } from '../src/i18n';
import { HUD_SCORE_MIN_DIGITS, hudScoreSlots, hudLevelSlots, HUD_LEVEL_MIN_DIGITS } from '../src/hudLayout';

describe('HUD score reservation and counter labels', () => {
  beforeEach(() => setLang('ru'));

  it('reserves at least 4 digit slots for the score width', () => {
    expect(HUD_SCORE_MIN_DIGITS).toBe(4);
    expect(hudScoreSlots(0)).toBe(4);
    expect(hudScoreSlots(7)).toBe(4);
    expect(hudScoreSlots(1234)).toBe(4);
    expect(hudScoreSlots(12345)).toBe(5);
    expect(hudScoreSlots(123456)).toBe(6);
  });

  it('reserves at least 3 digit slots for the level width', () => {
    expect(HUD_LEVEL_MIN_DIGITS).toBe(3);
    expect(hudLevelSlots(1)).toBe(3);
    expect(hudLevelSlots(10)).toBe(3);
    expect(hudLevelSlots(999)).toBe(3);
    expect(hudLevelSlots(1000)).toBe(4);
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('hudLevelSlots(');
  });

  it('shows surfcoins as a star with "монет: N" and level as lightning with "уровень: M"', () => {
    expect(t('hud.prizes', { coins: 7 })).toBe('★ МОНЕТ: 7');
    expect(t('hud.level', { level: 3 })).toBe('⚡ УРОВЕНЬ: 3');
    setLang('en');
    expect(t('hud.prizes', { coins: 7 })).toBe('★ COINS: 7');
    expect(t('hud.level', { level: 3 })).toBe('⚡ LEVEL: 3');
    setLang('ru');
  });

  it('reports earned surfcoins as "Заработано монет: N серфкоинов"', () => {
    expect(t('gameOver.starfish', { coins: 7 })).toBe('Заработано монет: 7 серфкоинов');
    setLang('en');
    expect(t('gameOver.starfish', { coins: 7 })).toBe('Coins earned: 7 surfcoins');
    setLang('ru');
  });

  it('reserves the score width in the HUD layout using the reserved digit slots', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('hudScoreSlots(');
    expect(src).toContain('scoreReserveText');
  });
});
