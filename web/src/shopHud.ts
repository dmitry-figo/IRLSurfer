/**
 * Pure geometry + canvas drawing for shop entries: the HUD «Монеты» hover
 * button and the cart button in the final report's coins line.
 */

import { t } from './i18n';
import { HUD_COMBO_MIN_FONT, HudLayout, HudRect } from './hudLayout';
import { HUD_H } from './skinMenu';

export const SHOP_BTN_W = 120;
export const SHOP_BTN_H = 24;
export const SHOP_BTN_GAP = 6;

/** Final report: cart button right after the coins amount on its line. */
export const REPORT_SHOP_BTN_W = 30;
export const REPORT_SHOP_BTN_H = 26;
export const REPORT_SHOP_BTN_GAP = 8;
export const REPORT_SHOP_HINT_W = 224;
export const REPORT_SHOP_HINT_H = 20;

function inside(rect: HudRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** Hover zone of the «Монеты» indicator inside the top HUD bar. */
export function coinsIndicatorRect(
  layout: HudLayout,
  hudY: number,
  coinsW: number,
): HudRect {
  return {
    x: layout.starfishX - 6,
    y: hudY + 8,
    w: Math.max(0, coinsW) + 12,
    h: HUD_H - 16,
  };
}

/** «В магазин» button that appears under the coins indicator while hovered. */
export function shopButtonRect(
  layout: HudLayout,
  hudY: number,
  btnW: number = SHOP_BTN_W,
): HudRect {
  const w = Math.max(0, btnW);
  const minX = layout.hudX + 4;
  const maxX = layout.hudX + layout.hudW - 4 - w;
  const x = Math.max(minX, Math.min(layout.starfishX, Math.max(minX, maxX)));
  return {
    x,
    y: hudY + HUD_H + SHOP_BTN_GAP,
    w,
    h: SHOP_BTN_H,
  };
}

/** True while the pointer hovers the coins indicator or the revealed button. */
export function hoverShopEntry(
  layout: HudLayout,
  hudY: number,
  coinsW: number,
  btnW: number,
  x: number,
  y: number,
): boolean {
  return (
    inside(coinsIndicatorRect(layout, hudY, coinsW), x, y) ||
    inside(shopButtonRect(layout, hudY, btnW), x, y)
  );
}

/** Draws the revealed «В магазин» chip on the canvas HUD. */
export function drawShopHoverButton(ctx: CanvasRenderingContext2D, rect: HudRect): void {
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
  } else {
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.fillStyle = 'rgba(8, 19, 37, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.font = `bold ${Math.max(HUD_COMBO_MIN_FONT, 11)}px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(t('shop.open'), rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/**
 * Cart button in the final report coins line: sits right after the coins
 * amount, vertically centered on the text baseline (`lineY`).
 */
export function reportShopButtonRect(
  coinsCenterX: number,
  coinsTextW: number,
  lineY: number,
): HudRect {
  return {
    x: coinsCenterX + Math.max(0, coinsTextW) / 2 + REPORT_SHOP_BTN_GAP,
    y: lineY - 19,
    w: REPORT_SHOP_BTN_W,
    h: REPORT_SHOP_BTN_H,
  };
}

/** Hover tooltip «Срочно в магазин за покупками!», clamped inside the card. */
export function reportShopHintRect(btn: HudRect, cardX: number, cardW: number): HudRect {
  const w = REPORT_SHOP_HINT_W;
  const minX = cardX + 8;
  const maxX = cardX + cardW - 8 - w;
  const centered = btn.x + btn.w / 2 - w / 2;
  const x = Math.max(minX, Math.min(centered, Math.max(minX, maxX)));
  return {
    x,
    y: btn.y + btn.h + 6,
    w,
    h: REPORT_SHOP_HINT_H,
  };
}

/** True while the pointer hovers the cart button or its hover tooltip. */
export function hoverReportShopEntry(
  btn: HudRect | null,
  hint: HudRect | null,
  x: number,
  y: number,
): boolean {
  if (!btn) return false;
  return inside(btn, x, y) || (hint !== null && inside(hint, x, y));
}

/** Draws the cart button; the urgent hint tooltip appears only on hover. */
export function drawReportShopButton(
  ctx: CanvasRenderingContext2D,
  rect: HudRect,
  hintRect: HudRect,
  hovered = false,
): void {
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
  } else {
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.fillStyle = hovered ? 'rgba(251, 191, 36, 0.3)' : 'rgba(8, 19, 37, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = hovered ? 1.8 : 1.3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(t('gameOver.shopBtn'), rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);

  if (!hovered) {
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(hintRect.x, hintRect.y, hintRect.w, hintRect.h, 8);
  } else {
    ctx.rect(hintRect.x, hintRect.y, hintRect.w, hintRect.h);
  }
  ctx.fillStyle = 'rgba(8, 19, 37, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.font = 'bold 11px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText(
    t('gameOver.shopHint'),
    hintRect.x + hintRect.w / 2,
    hintRect.y + hintRect.h / 2 + 0.5,
  );
  ctx.restore();
}
