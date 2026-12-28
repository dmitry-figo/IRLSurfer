import { describe, it, expect } from 'vitest';
import { BEACH_FX_COLORS, fxPalette, isWinterFxSkin } from '../src/skinFx';
import { ALL_SKINS, Skin } from '../src/skins';
import { GameState } from '../src/game';

const allPaletteColors = (skin: Skin): string[] => {
  const p = fxPalette(skin);
  return [
    p.shieldLabel,
    p.deflectLabel,
    p.cleanLeapLabel,
    p.perfectTuckLabel,
    p.sweetCarveLabel,
    p.coinLabel,
    ...p.comboColors,
    ...p.shieldParticles,
    ...p.coinParticles,
    ...p.confettiColors,
  ];
};

describe('Skin FX palettes', () => {
  it('treats Christmas, New Year and Winter skins as winter FX', () => {
    expect(isWinterFxSkin('classic')).toBe(false);
    expect(isWinterFxSkin('christmas')).toBe(true);
    expect(isWinterFxSkin('newyear')).toBe(true);
    expect(isWinterFxSkin('winter')).toBe(true);
  });

  it('keeps beach colors for the classic skin', () => {
    const p = fxPalette('classic');
    expect(p.shieldLabel).toBe('#fbbf24');
    expect(p.comboColors).toContain('#f97316');
    expect(p.shieldParticles).toContain('#fed7aa');
    expect(p.coinParticles).toContain('#f59e0b');
    for (const color of allPaletteColors('classic')) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('uses only frosty winter colors in the winter skins', () => {
    for (const skin of ALL_SKINS.filter(isWinterFxSkin)) {
      for (const color of allPaletteColors(skin)) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i);
        expect(BEACH_FX_COLORS).not.toContain(color.toLowerCase());
      }
    }
  });

  it('tints coin particles and combo labels by skin in GameState', () => {
    const state = new GameState();
    state.skin = 'classic';
    state.createCoinParticles(0);
    const classicCoins = state.particles.map((p) => p.color);
    expect(classicCoins.some((c) => BEACH_FX_COLORS.includes(c.toLowerCase()))).toBe(true);

    const winter = new GameState();
    winter.skin = 'winter';
    winter.createCoinParticles(0);
    for (const p of winter.particles) {
      expect(fxPalette('winter').coinParticles).toContain(p.color);
    }

    winter.addCombo(2);
    const combo = winter.floatingTexts[winter.floatingTexts.length - 1];
    expect(fxPalette('winter').comboColors).toContain(combo.color);

    winter.createShieldAbsorptionParticles();
    for (const p of winter.particles) {
      const allowed = [
        ...fxPalette('winter').coinParticles,
        ...fxPalette('winter').shieldParticles,
      ];
      expect(allowed).toContain(p.color);
    }
  });
});
