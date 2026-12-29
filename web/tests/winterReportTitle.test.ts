import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { setLang, t } from '../src/i18n';
import { isWinterFxSkin } from '../src/skinFx';

describe('snow skin final report header', () => {
  it('titles the report "Итоги этого снегопада"', () => {
    setLang('ru');
    expect(t('gameOver.summarySnow')).toBe('Итоги этого снегопада');
    setLang('en');
    expect(t('gameOver.summarySnow').toLowerCase()).toContain('snowfall');
    setLang('ru');
  });

  it('uses the frosty title style for every winter skin and keeps classic warm', () => {
    expect(isWinterFxSkin('winter')).toBe(true);
    expect(isWinterFxSkin('newyear')).toBe(true);
    expect(isWinterFxSkin('christmas')).toBe(true);
    expect(isWinterFxSkin('classic')).toBe(false);

    const src = readFileSync(new URL('../src/game.ts', import.meta.url), 'utf8');
    expect(src).toContain('isWinterFxSkin(this._skin)');
    expect(src).toContain("t('gameOver.summarySnow')");
    expect(src).toMatch(/createLinearGradient[\s\S]{0,400}#e0f2fe/);
    expect(src).toContain('❄');
    expect(src).toContain("ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)'");
  });
});
