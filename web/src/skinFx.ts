/**
 * Colors of floating popup labels and board / prize special effects per skin.
 * Pure logic, no DOM: classic beach palette vs frosty winter palette
 * (Christmas, Russian New Year, Winter). Unit-testable in Node.
 */

import { Skin } from './skins';

export interface SkinFxPalette {
  /** Popup color for activating the wave shield. */
  shieldLabel: string;
  /** Popup color when the shield absorbs an obstacle. */
  deflectLabel: string;
  /** Popup color for a clean leap over a hurdle. */
  cleanLeapLabel: string;
  /** Popup color for a perfect tuck under a beam. */
  perfectTuckLabel: string;
  /** Popup color for a sweet carve around a block. */
  sweetCarveLabel: string;
  /** Popup color for a prize bonus (+points). */
  coinLabel: string;
  /** Combo popup palette. */
  comboColors: string[];
  /** Board shield absorption burst particles. */
  shieldParticles: string[];
  /** Prize collection sparkle particles. */
  coinParticles: string[];
  /** New high score confetti. */
  confettiColors: string[];
}

/** Warm beach colors that must never appear in the winter skins. */
export const BEACH_FX_COLORS: string[] = [
  '#fed7aa',
  '#f97316',
  '#f59e0b',
  '#fbbf24',
  '#fde68a',
  '#fef08a',
];

const CLASSIC_FX: SkinFxPalette = {
  shieldLabel: '#fbbf24',
  deflectLabel: '#38bdf8',
  cleanLeapLabel: '#38bdf8',
  perfectTuckLabel: '#fbbf24',
  sweetCarveLabel: '#f97316',
  coinLabel: '#fbbf24',
  comboColors: ['#38bdf8', '#fbbf24', '#f97316', '#34d399'],
  shieldParticles: ['#bae6fd', '#38bdf8', '#fbbf24', '#ffffff', '#fed7aa'],
  coinParticles: ['#fbbf24', '#fef08a', '#ffffff', '#f59e0b'],
  confettiColors: ['#38bdf8', '#fbbf24', '#f97316', '#34d399', '#fed7aa', '#ffffff'],
};

// Frosty winter palette: snow whites, ice blues and festive red — no warm yellows.
const WINTER_FX: SkinFxPalette = {
  shieldLabel: '#f8fafc',
  deflectLabel: '#7dd3fc',
  cleanLeapLabel: '#bae6fd',
  perfectTuckLabel: '#f8fafc',
  sweetCarveLabel: '#fca5a5',
  coinLabel: '#f8fafc',
  comboColors: ['#7dd3fc', '#f8fafc', '#ef4444', '#bae6fd'],
  shieldParticles: ['#f8fafc', '#7dd3fc', '#bae6fd', '#ef4444', '#e0f2fe'],
  coinParticles: ['#ffffff', '#bae6fd', '#38bdf8', '#ef4444'],
  confettiColors: ['#f8fafc', '#7dd3fc', '#ef4444', '#bae6fd', '#e0f2fe', '#ffffff'],
};

/** True for the three winter skins (Christmas, New Year, Winter). */
export function isWinterFxSkin(skin: Skin): boolean {
  return skin === 'christmas' || skin === 'newyear' || skin === 'winter';
}

/** Palette of popup labels and board / prize effects for the given skin. */
export function fxPalette(skin: Skin): SkinFxPalette {
  return isWinterFxSkin(skin) ? WINTER_FX : CLASSIC_FX;
}
