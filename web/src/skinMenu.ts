/**
 * Skin switcher living inside the game itself: a hat button in the top
 * scoreboard HUD that opens a dropdown with one entry per skin.
 *
 * Layout and hit-testing are pure (no DOM), so they are unit-testable in Node;
 * the draw helpers only talk to a Canvas2D context passed in.
 */

import { t } from './i18n';
import { Skin } from './skins';
import { drawStreetCap } from './surferLook';

export interface SkinMenuRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SkinMenuItem {
  skin: Skin;
  rect: SkinMenuRect;
}

export interface SkinMenuLayout {
  button: SkinMenuRect;
  menu: SkinMenuRect;
  items: SkinMenuItem[];
}

/** Top scoreboard bar geometry (matches drawHUD in game.ts). */
export const HUD_X = 16;
export const HUD_Y = 12;
export const HUD_H = 50;

export const SKIN_BUTTON_SIZE = 34;
export const SKIN_MENU_WIDTH = 196;
export const SKIN_MENU_ITEM_H = 38;
export const SKIN_MENU_PAD = 6;

/**
 * Dropdown order, top to bottom: Winter (snowman hat), New Year (Ded Moroz
 * hat), Christmas (Santa hat), California (guy's cap).
 */
export const SKIN_MENU_ORDER: Skin[] = ['winter', 'newyear', 'christmas', 'classic'];

/** Hint (localized skin name) shown next to each hat in the menu. */
export const SKIN_MENU_HINT_KEYS: Record<Skin, string> = {
  winter: 'skin.winter',
  newyear: 'skin.newyear',
  christmas: 'skin.christmas',
  classic: 'skin.classic',
};

export function skinMenuHint(skin: Skin): string {
  return t(SKIN_MENU_HINT_KEYS[skin]);
}

/** Geometry of the hat button (in the HUD bar) and its dropdown menu. */
export function skinMenuLayout(): SkinMenuLayout {
  const button: SkinMenuRect = {
    x: HUD_X + 10,
    y: HUD_Y + Math.round((HUD_H - SKIN_BUTTON_SIZE) / 2),
    w: SKIN_BUTTON_SIZE,
    h: SKIN_BUTTON_SIZE,
  };
  const menu: SkinMenuRect = {
    x: button.x,
    y: HUD_Y + HUD_H + 6,
    w: SKIN_MENU_WIDTH,
    h: SKIN_MENU_PAD * 2 + SKIN_MENU_ITEM_H * SKIN_MENU_ORDER.length,
  };
  const items: SkinMenuItem[] = SKIN_MENU_ORDER.map((skin, index) => ({
    skin,
    rect: {
      x: menu.x + SKIN_MENU_PAD,
      y: menu.y + SKIN_MENU_PAD + index * SKIN_MENU_ITEM_H,
      w: menu.w - SKIN_MENU_PAD * 2,
      h: SKIN_MENU_ITEM_H,
    },
  }));
  return { button, menu, items };
}

function inside(rect: SkinMenuRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export type SkinMenuHit = { kind: 'button' } | { kind: 'item'; skin: Skin } | null;

/** What sits under a click at virtual-canvas point (x, y). */
export function hitSkinMenu(layout: SkinMenuLayout, x: number, y: number): SkinMenuHit {
  if (inside(layout.button, x, y)) return { kind: 'button' };
  for (const item of layout.items) {
    if (inside(item.rect, x, y)) return { kind: 'item', skin: item.skin };
  }
  return null;
}

/** Left edge of the score text: right after the skin hat button. */
export function hudScoreX(layout: SkinMenuLayout): number {
  return layout.button.x + layout.button.w + 14;
}

/** Caption of the hat button hint: "Скин: <localized skin name>". */
export function skinButtonHint(skin: Skin): string {
  return `${t('hud.skin')}: ${skinMenuHint(skin)}`;
}

/** Width of the hint chip for a caption (estimated from the bold 11px text). */
function hintChipWidth(text: string): number {
  return Math.max(62, Math.round(text.length * 6.6) + 18);
}

/** Caption chip geometry: the "Скин: <skin>" hint right under the hat button. */
export function skinMenuButtonHintRect(
  layout: SkinMenuLayout,
  skin: Skin,
): SkinMenuRect {
  const w = hintChipWidth(skinButtonHint(skin));
  const h = 18;
  const b = layout.button;
  return {
    x: Math.max(4, b.x),
    y: b.y + b.h + 5,
    w,
    h,
  };
}

/** True when the pointer hovers the hat button or its hint chip below it. */
export function hoverSkinMenuHint(
  layout: SkinMenuLayout,
  skin: Skin,
  x: number,
  y: number,
): boolean {
  return inside(layout.button, x, y) || inside(skinMenuButtonHintRect(layout, skin), x, y);
}

/** Hint chip naming the skin switcher and the active skin, shown only while hovered. */
export function drawSkinMenuButtonHint(
  ctx: CanvasRenderingContext2D,
  layout: SkinMenuLayout,
  skin: Skin,
): void {
  const rect = skinMenuButtonHintRect(layout, skin);
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fillStyle = 'rgba(8, 19, 37, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.font = 'bold 11px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText(skinButtonHint(skin), rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Head wear of the active character, drawn around (cx, cy) inside a box of
 * roughly `size` width: snowman's knitted hat, Ded Moroz boyar hat, Santa hat
 * or the California guy's backwards cap.
 */
export function drawHatIcon(
  ctx: CanvasRenderingContext2D,
  skin: Skin,
  cx: number,
  cy: number,
  size: number,
): void {
  const k = Math.max(0.2, size / 32);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.lineJoin = 'round';

  if (skin === 'winter') {
    // Snowman's knitted white pilotka with blue edging and blue pom-pom
    ctx.fillStyle = '#f1f7ff';
    ctx.beginPath();
    ctx.moveTo(-12, 6);
    ctx.quadraticCurveTo(-10.4, -5, 0, -10.5);
    ctx.quadraticCurveTo(10.4, -5, 12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.8)';
    ctx.lineWidth = 1;
    for (const x of [-7, -3.5, 0, 3.5, 7]) {
      ctx.beginPath();
      ctx.moveTo(x, 3);
      ctx.quadraticCurveTo(x * 0.75, -4, x * 0.2, -9);
      ctx.stroke();
    }
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -10.2);
    ctx.lineTo(0, 2);
    ctx.stroke();
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.arc(0, -12.4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1;
    ctx.stroke();
    // folded white brim
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -13, 3, 26, 6.5, 3);
    ctx.fill();
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else if (skin === 'newyear') {
    // Ded Moroz boyar hat: blue crown, white fur brim, silver star on the tip
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.quadraticCurveTo(-2, -6, 4, -12);
    ctx.quadraticCurveTo(11, -5, 14, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -13, 3, 27, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? 5 : 2.1;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = 5 + Math.cos(a) * rr;
      const sy = -10.5 + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fill();
  } else if (skin === 'christmas') {
    // Santa hat: red cone, white fur brim, white pompom
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.quadraticCurveTo(-3, -6, 7, -11);
    ctx.quadraticCurveTo(11.5, -4, 13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    roundRectPath(ctx, -13, 3, 27, 7, 3.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(9.5, -11.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // California guy's backwards coral-red snapback — the very same cap the
    // character wears on his head (shared drawStreetCap art).
    ctx.save();
    ctx.translate(2.4, 5.2);
    ctx.scale(1.35, 1.35);
    drawStreetCap(ctx);
    ctx.restore();
  }

  ctx.restore();
}

/** The hat button in the scoreboard bar (shows the active character's head wear). */
export function drawSkinMenuButton(
  ctx: CanvasRenderingContext2D,
  skin: Skin,
  rect: SkinMenuRect,
  open: boolean,
): void {
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 9);
  ctx.fillStyle = open ? 'rgba(37, 99, 235, 0.45)' : 'rgba(14, 28, 48, 0.85)';
  ctx.fill();
  ctx.strokeStyle = open ? '#7dd3fc' : 'rgba(56, 189, 248, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawHatIcon(ctx, skin, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1.5, 24);
  ctx.restore();
}

/** Small padlock glyph drawn next to a locked (not bought / not gifted) skin. */
function drawLockGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = '#fbbf24';
  ctx.fillStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 3.4, Math.PI, 0);
  ctx.stroke();
  roundRectPath(ctx, cx - 4.6, cy - 1.6, 9.2, 7.4, 1.8);
  ctx.fill();
  ctx.restore();
}

/**
 * Dropdown with one hat entry per skin, active skin highlighted.
 * Skins that are neither bought nor gifted are dimmed, marked with a padlock
 * and cannot be selected (a click on them opens the shop instead).
 */
export function drawSkinMenu(
  ctx: CanvasRenderingContext2D,
  layout: SkinMenuLayout,
  active: Skin,
  open: boolean,
  isOwned: (skin: Skin) => boolean = () => true,
): void {
  if (!open) return;
  ctx.save();

  const m = layout.menu;
  roundRectPath(ctx, m.x, m.y, m.w, m.h, 12);
  ctx.fillStyle = 'rgba(8, 19, 37, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  for (const item of layout.items) {
    const r = item.rect;
    const owned = isOwned(item.skin);
    const isActive = owned && item.skin === active;
    if (isActive) {
      roundRectPath(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.save();
    if (!owned) ctx.globalAlpha = 0.42;
    drawHatIcon(ctx, item.skin, r.x + 21, r.y + r.h / 2 + 1, 22);
    ctx.font = 'bold 14px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isActive ? '#e0f2fe' : '#cbd5e1';
    ctx.fillText(skinMenuHint(item.skin), r.x + 46, r.y + r.h / 2 + 1);
    ctx.restore();
    if (!owned) {
      drawLockGlyph(ctx, r.x + r.w - 12, r.y + r.h / 2 + 1);
    }
  }

  ctx.restore();
}
