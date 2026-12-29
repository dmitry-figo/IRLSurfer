import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { HUD_CRUISE_W, hudCruiseWidth, layoutHud, speedPillRect, speedHintRect, hoverSpeedHint } from '../src/hudLayout';
import { setLang, t } from '../src/i18n';

describe('HUD speed pill shows the game\'s own warming pace', () => {
  it('formats the speed from GameState.speed, not the external adaptation multiplier', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('const speedCaption = this.state.speed.toFixed(2)');
    expect(src).toContain("t('hud.cruise', { speed: speedCaption })");
    expect(src).not.toContain("t('hud.cruise', { speed: this.state.speedMultiplier");
    expect(src).not.toContain("t('hud.cruise', { speed: this.speedMultiplier");
  });

  it('keeps the speed pill compact without free character slots on the right', () => {
    expect(HUD_CRUISE_W).toBeLessThanOrEqual(54);
    expect(hudCruiseWidth(56)).toBe(58);
    expect(hudCruiseWidth(20)).toBe(HUD_CRUISE_W);
    const l = layoutHud({
      hudX: 16,
      hudW: 768,
      scoreX: 90,
      scoreW: 120,
      coinsW: 90,
      levelTextW: 100,
      bestW: 120,
      comboTextW: 60,
      cruiseTextW: 56,
    });
    expect(l.cruiseW).toBe(58);
    // Balanced: pill sits inside the HUD frame and just fits its measured content.
    expect(l.cruiseX).toBeGreaterThanOrEqual(l.hudX);
    expect(l.cruiseX + l.cruiseW).toBeLessThanOrEqual(l.hudX + l.hudW - 4);
    expect(l.cruiseW).toBeGreaterThanOrEqual(56);
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain("'0.00'");
    expect(src).toContain('cruiseTextW');
  });

  it('keeps only the speed pictogram and N.NNx in the pill, moving the word to a hover hint', () => {
    setLang('ru');
    expect(t('hud.cruise', { speed: '0.55' })).toBe('0.55x');
    expect(t('hud.cruiseIcon')).toBe('»»»');
    expect(t('hud.cruiseHint', { speed: '0.55' })).toContain('СКОРОСТЬ');
    expect(t('hud.cruiseHint', { speed: '0.55' })).toContain('0.55x');
    setLang('en');
    expect(t('hud.cruise', { speed: '1.20' })).toBe('1.20x');
    expect(t('hud.cruiseIcon')).toBe('»»»');
    expect(t('hud.cruiseHint', { speed: '1.20' })).toContain('SPEED');
  });

  it('draws the pictogram larger and in the yellow of the coin star', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain("t('hud.cruiseIcon')");
    expect(src).toMatch(/speedIconFont[^\n]*15px/);
    expect(src).toMatch(/fillStyle = '#fbbf24'[\s\S]{0,200}fillText\(speedIcon/);
  });

  it('measures the speed value in the pill font so the group fits the compact box', () => {
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/ctx\.font = speedFont;[\s\S]{0,400}measureText\(speedText\)/);
    expect(src.match(/measureText\(speedText\)/g)?.length).toBe(1);
  });

  it('shows the speed hint only while pointer hovers the pill or hint chip', () => {
    const layout = layoutHud({
      hudX: 16,
      hudW: 768,
      scoreX: 90,
      scoreW: 120,
      coinsW: 90,
      levelTextW: 100,
      bestW: 120,
      comboTextW: 60,
    });
    const pill = speedPillRect(layout, 12);
    const hint = speedHintRect(layout, 12, 'СКОРОСТЬ: 0.55x');
    expect(pill.w).toBe(layout.cruiseW);
    expect(hint.y).toBeGreaterThan(pill.y + pill.h);
    expect(hoverSpeedHint(layout, 12, 'СКОРОСТЬ: 0.55x', pill.x + 5, pill.y + 5)).toBe(true);
    expect(hoverSpeedHint(layout, 12, 'СКОРОСТЬ: 0.55x', hint.x + 5, hint.y + 5)).toBe(true);
    expect(hoverSpeedHint(layout, 12, 'СКОРОСТЬ: 0.55x', 10, 10)).toBe(false);
    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('hud.cruiseHint');
    expect(src).toContain('hoverSpeedHint');
  });
});
