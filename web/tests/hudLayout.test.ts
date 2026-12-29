import { describe, it, expect } from 'vitest';
import { layoutHud, HUD_COMBO_MIN_FONT, HUD_COMBO_FONT } from '../src/hudLayout';
import { HUD_X, hudScoreX, skinMenuLayout } from '../src/skinMenu';

// Measured ru label widths (canvas measureText) in the real page at the HUD
// font sizes: 16px bold for score/prizes/best, 12px bold for level/combo.
const W = {
  score: [87, 97, 109, 121],
  coins: [136, 142, 150],
  best: [100, 110, 122, 134],
  level: [26, 30],
  combo: [58.6, 60.9, 66.6, 74],
};

const base = () => {
  const layout = skinMenuLayout();
  return {
    hudX: HUD_X,
    hudW: 768,
    scoreX: hudScoreX(layout),
    scoreW: W.score[1],
    coinsW: W.coins[1],
    levelTextW: W.level[0],
    bestW: W.best[2],
    comboTextW: W.combo[1],
  };
};

describe('HUD series badge layout', () => {
  it('fits the series badge at series 5-6 without shrinking or hiding it', () => {
    // score 5 digits, coins 15, level 1, best 5 digits, series x6
    const l = layoutHud({
      ...base(),
      scoreW: W.score[2],
      coinsW: W.coins[1],
      levelTextW: W.level[0],
      bestW: W.best[2],
      comboTextW: W.combo[1],
    });
    expect(l.combo.w).toBeGreaterThanOrEqual(W.combo[1] + 12);
    expect(l.combo.fontSize).toBe(HUD_COMBO_FONT);
    expect(l.combo.w).toBeGreaterThanOrEqual(78);
  });

  it('never overlaps neighbours for any realistic counters across series 1..100', () => {
    for (const scoreW of W.score) {
      for (const coinsW of W.coins) {
        for (const levelTextW of W.level) {
          for (const bestW of W.best) {
            for (const comboTextW of W.combo) {
              const l = layoutHud({
                ...base(),
                scoreW,
                coinsW,
                levelTextW,
                bestW,
                comboTextW,
              });
              expect(l.starfishX).toBeGreaterThanOrEqual(l.scoreX + scoreW + 8);
              expect(l.levelX).toBeGreaterThanOrEqual(l.starfishX + coinsW + 4);
              expect(l.bestX).toBeLessThanOrEqual(l.cruiseX - 4);
              expect(l.combo.w).toBeGreaterThan(0);
              expect(l.combo.x).toBeGreaterThanOrEqual(l.levelX + l.levelW + 4);
              expect(l.combo.x + l.combo.w).toBeLessThanOrEqual(l.bestX - bestW - 4);
              expect(l.combo.w).toBeGreaterThanOrEqual(comboTextW + 10);
              expect(l.combo.fontSize).toBe(HUD_COMBO_FONT);
            }
          }
        }
      }
    }
  });

  it('shrinks the label instead of dropping the badge when space gets tight', () => {
    const l = layoutHud({
      ...base(),
      hudW: 673,
      comboTextW: W.combo[3],
    });
    expect(l.combo.w).toBeGreaterThan(0);
    expect(l.combo.fontSize).toBeGreaterThanOrEqual(HUD_COMBO_MIN_FONT);
    expect(l.combo.x + l.combo.w).toBeLessThanOrEqual(l.centerEnd + 0.001);
  });
});
