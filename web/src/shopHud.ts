/**
 * Pure geometry + canvas drawing for the HUD shop entry: hovering the «Монеты»
 * indicator reveals a «В магазин» button right under it.
 */

import { t } from './i18n';
import { HUD_COMBO_MIN_FONT, HudLayout, HudRect } from './hudLayout';
import { HUD_H } from './skinMenu';

export const SHOP_BTN_W = 120;
export const SHOP_BTN_H = 24;
export const SHOP_BTN_GAP = 6;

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
