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
export const HUD_CRUISE_W = 54;
/** Width reserved at the right end of the HUD bar for the pause/play button. */
export const HUD_PAUSE_SLOT_W = 34;

export const HUD_COMBO_MIN_W = 78;
export const HUD_COMBO_MAX_W = 112;
/** Score width is reserved for at least this many digits so the bar never jumps. */
export const HUD_SCORE_MIN_DIGITS = 4;
/** Level text width is reserved for at least this many digits too. */
export const HUD_LEVEL_MIN_DIGITS = 3;

/** Digit slots reserved for the score (grows only after exceeding 4 digits). */
export function hudScoreSlots(score: number, minDigits: number = HUD_SCORE_MIN_DIGITS): number {
  const digits = String(Math.max(0, Math.floor(Math.abs(score)))).length;
  return Math.max(minDigits, digits);
}

/** Width of the compact speed pill: measured content plus minimal side padding. */
export function hudCruiseWidth(cruiseTextW: number): number {
  return Math.max(HUD_CRUISE_W, Math.ceil(cruiseTextW) + 2);
}

/** Digit slots reserved for the level (grows only after exceeding 3 digits). */
export function hudLevelSlots(level: number, minDigits: number = HUD_LEVEL_MIN_DIGITS): number {
  const digits = String(Math.max(0, Math.floor(Math.abs(level)))).length;
  return Math.max(minDigits, digits);
}

export interface HudLayoutInput {
  hudX: number;
  hudW: number;
  scoreX: number;
  scoreW: number;
  coinsW: number;
  levelTextW: number;
  bestW: number;
  comboTextW: number;
  /** Measured width of the speed pill content (icon + widest caption). */
  cruiseTextW?: number;
  /** Width reserved at the right end of the bar for the pause/play button. */
  pauseBtnSlotW?: number;
}

export interface HudLayout {
  hudX: number;
  hudW: number;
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

  const cruiseW =
    input.cruiseTextW !== undefined ? hudCruiseWidth(input.cruiseTextW) : HUD_CRUISE_W;
  const cruiseX = input.hudX + input.hudW - cruiseW - 12 - (input.pauseBtnSlotW ?? 0);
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
    hudX: input.hudX,
    hudW: input.hudW,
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

/** Speed pill geometry in the top HUD bar (matches drawHUD). */
export const HUD_SPEED_PILL_Y_OFFSET = 12;
export const HUD_SPEED_PILL_H = 26;
export const HUD_SPEED_HINT_H = 18;
export const HUD_SPEED_HINT_GAP = 5;

export interface HudRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function insideRect(rect: HudRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** Clickable/hoverable speed pill rectangle. */
export function speedPillRect(layout: HudLayout, hudY: number): HudRect {
  return {
    x: layout.cruiseX,
    y: hudY + HUD_SPEED_PILL_Y_OFFSET,
    w: layout.cruiseW,
    h: HUD_SPEED_PILL_H,
  };
}

/** Width of the hint chip for a caption (matches the skin hint chip estimate). */
export function speedHintWidth(text: string): number {
  return Math.max(62, Math.round(text.length * 6.6) + 18);
}

/** Caption chip below the speed pill, clamped inside the HUD bar. */
export function speedHintRect(layout: HudLayout, hudY: number, text: string): HudRect {
  const pill = speedPillRect(layout, hudY);
  const w = speedHintWidth(text);
  const rawX = pill.x + pill.w / 2 - w / 2;
  const minX = layout.hudX + 4;
  const maxX = layout.hudX + layout.hudW - 4 - w;
  return {
    x: Math.max(minX, Math.min(rawX, Math.max(minX, maxX))),
    y: pill.y + pill.h + HUD_SPEED_HINT_GAP,
    w,
    h: HUD_SPEED_HINT_H,
  };
}

/** True while the pointer hovers the speed pill or its caption chip. */
export function hoverSpeedHint(
  layout: HudLayout,
  hudY: number,
  text: string,
  x: number,
  y: number,
): boolean {
  return (
    insideRect(speedPillRect(layout, hudY), x, y) ||
    insideRect(speedHintRect(layout, hudY, text), x, y)
  );
}
