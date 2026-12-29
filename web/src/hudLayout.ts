/**
 * Pure geometry for the in-game top HUD bar.
 *
 * The bar's left side carries score / surfcoins / level, the right side carries
 * the cruise speed pill and the high score, and the middle holds either the
 * series badge or the Super-Surf shield bar. Positions are derived from the
 * measured text widths once per frame, and the series badge gets its own
 * reserved slot in the middle so it never blinks out when a counter gains a
 * digit or the level pill widens.
 */

export const HUD_COMBO_FONT = 12;
export const HUD_COMBO_MIN_FONT = 9;
export const HUD_CRUISE_W = 84;
export const HUD_COMBO_MIN_W = 78;
export const HUD_COMBO_MAX_W = 112;

export interface HudLayoutInput {
  hudX: number;
  hudW: number;
  scoreX: number;
  scoreW: number;
  coinsW: number;
  levelTextW: number;
  bestW: number;
  comboTextW: number;
}

export interface HudLayout {
  scoreX: number;
  starfishX: number;
  levelX: number;
  levelW: number;
  bestX: number;
  cruiseX: number;
  cruiseW: number;
  centerStart: number;
  centerEnd: number;
  combo: { x: number; w: number; fontSize: number };
  shield: { x: number; w: number };
}

export function layoutHud(input: HudLayoutInput): HudLayout {
  const scoreX = input.scoreX;
  const starfishX = scoreX + input.scoreW + 16;
  const levelW = input.levelTextW + 16;
  const levelX = starfishX + input.coinsW + 8;

  const cruiseW = HUD_CRUISE_W;
  const cruiseX = input.hudX + input.hudW - cruiseW - 12;
  const bestX = cruiseX - 12;

  const centerStart = levelX + levelW + 10;
  const centerEnd = bestX - input.bestW - 10;
  const available = Math.max(0, centerEnd - centerStart);

  const desiredComboW = Math.min(
    HUD_COMBO_MAX_W,
    Math.max(HUD_COMBO_MIN_W, Math.ceil(input.comboTextW) + 20),
  );
  const comboW = Math.min(desiredComboW, available);
  const needsShrink = comboW < Math.ceil(input.comboTextW) + 12;
  const comboFontSize =
    needsShrink && comboW > 0
      ? Math.max(
          HUD_COMBO_MIN_FONT,
          Math.floor((HUD_COMBO_FONT * Math.max(0, comboW - 8)) / Math.max(1, input.comboTextW)),
        )
      : HUD_COMBO_FONT;
  const comboX = centerStart + (available - comboW) / 2;

  const shieldW = Math.min(145, Math.max(80, available > 80 ? available : 145));
  const shieldX =
    available > 80
      ? centerStart + (available - shieldW) / 2
      : input.hudX + input.hudW / 2 - shieldW / 2;

  return {
    scoreX,
    starfishX,
    levelX,
    levelW,
    bestX,
    cruiseX,
    cruiseW,
    centerStart,
    centerEnd,
    combo: { x: comboX, w: comboW, fontSize: comboFontSize },
    shield: { x: shieldX, w: shieldW },
  };
}
