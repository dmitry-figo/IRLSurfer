/**
 * Pure geometry + canvas drawing for the HUD pause/play button.
 *
 * While the run is live the button shows two pause bars («Приостановить»,
 * same action as the P hotkey); on pause or out of game the very same slot
 * shows a play triangle («Играть»): resume the paused run or start a new one.
 */

import { HudRect } from './hudLayout';
import { t } from './i18n';
import { HUD_H } from './skinMenu';

export const HUD_PAUSE_BTN_SIZE = 26;
export const HUD_PAUSE_HINT_H = 18;
export const HUD_PAUSE_HINT_GAP = 6;

export type HudPauseMode = 'pause' | 'play';

/** Live run -> pause bars; paused or game over -> play triangle. */
export function hudPauseMode(isPaused: boolean, isGameOver: boolean): HudPauseMode {
  return isPaused || isGameOver ? 'play' : 'pause';
}

/** Hover tooltip caption of the HUD pause/play button. */
export function hudPauseHintText(mode: HudPauseMode): string {
  return mode === 'play' ? t('hud.playHint') : t('hud.pauseHint');
}

/** Button at the right end of the HUD bar, centered vertically. */
export function hudPauseButtonRect(hudX: number, hudY: number, hudW: number): HudRect {
  return {
    x: hudX + hudW - 8 - HUD_PAUSE_BTN_SIZE,
    y: hudY + Math.round((HUD_H - HUD_PAUSE_BTN_SIZE) / 2),
    w: HUD_PAUSE_BTN_SIZE,
    h: HUD_PAUSE_BTN_SIZE,
  };
}

function hintWidth(text: string): number {
  return Math.max(58, Math.round(text.length * 6.6) + 18);
}

/** Hover tooltip chip under the button, clamped inside the HUD bar. */
export function hudPauseHintRect(
  btn: HudRect,
  hudX: number,
  hudW: number,
  text: string,
): HudRect {
  const w = hintWidth(text);
  const rawX = btn.x + btn.w / 2 - w / 2;
  const minX = hudX + 4;
  const maxX = hudX + hudW - 4 - w;
  return {
    x: Math.max(minX, Math.min(rawX, Math.max(minX, maxX))),
    y: btn.y + btn.h + HUD_PAUSE_HINT_GAP,
    w,
    h: HUD_PAUSE_HINT_H,
  };
}

function inside(rect: HudRect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** True while the pointer hovers the button or its tooltip chip. */
export function hoverHudPause(btn: HudRect, hint: HudRect, x: number, y: number): boolean {
  return inside(btn, x, y) || inside(hint, x, y);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.rect(x, y, w, h);
}

/** Draws the pause bars or the play triangle; the hint chip appears on hover. */
export function drawHudPauseButton(
  ctx: CanvasRenderingContext2D,
  rect: HudRect,
  hintRect: HudRect,
  mode: HudPauseMode,
  hintText: string,
  hovered = false,
): void {
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fillStyle = hovered ? 'rgba(251, 191, 36, 0.24)' : 'rgba(14, 28, 48, 0.85)';
  ctx.fill();
  ctx.strokeStyle = hovered ? '#fbbf24' : '#38bdf8';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.fillStyle = hovered ? '#fde68a' : '#f8fafc';
  if (mode === 'pause') {
    // Two vertical bars
    const barW = 4;
    const barH = 12;
    const gap = 4;
    ctx.fillRect(cx - gap / 2 - barW, cy - barH / 2, barW, barH);
    ctx.fillRect(cx + gap / 2, cy - barH / 2, barW, barH);
  } else {
    // Play triangle
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - 6);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx - 4, cy + 6);
    ctx.closePath();
    ctx.fill();
  }

  if (hovered) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(hintRect.x, hintRect.y, hintRect.w, hintRect.h, 8);
    } else {
      ctx.rect(hintRect.x, hintRect.y, hintRect.w, hintRect.h);
    }
    ctx.fillStyle = 'rgba(8, 19, 37, 0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.font = 'bold 11px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(hintText, hintRect.x + hintRect.w / 2, hintRect.y + hintRect.h / 2 + 0.5);
  }
  ctx.restore();
}
