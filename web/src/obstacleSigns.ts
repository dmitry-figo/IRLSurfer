/**
 * Hint badges painted above obstacles for every skin: jump over, duck under,
 * dodge around. Styling matches the skin and its obstacle art, while the text
 * itself comes from the shared i18n keys (`obs.leapSign` etc.).
 *
 * DOM-free so the geometry/style table can be unit-tested in Node.
 */

export type SignSkin = 'classic' | 'christmas' | 'newyear' | 'winter';

export interface ObstacleSignStyle {
  /** Badge plate fill. */
  plate: string;
  /** Badge border stroke. */
  border: string;
  /** Dark outline behind the glyphs so labels and arrows stay readable. */
  outline: string;
  /** Glyph fill. */
  text: string;
}

export const SIGN_FONT = '"Outfit", "Plus Jakarta Sans", system-ui, sans-serif';

/** Badges keep 30% transparency (70% opaque): readable without hiding obstacle art. */
export const SIGN_OPACITY = 0.7;

/** i18n keys for the three obstacle prompts. */
export const OBSTACLE_SIGN_KEYS = {
  jump: 'obs.leapSign',
  duck: 'obs.shackSign',
  dodge: 'obs.carveSign',
} as const;

export type ObstacleSignKind = keyof typeof OBSTACLE_SIGN_KEYS;

const SIGN_STYLES: Record<SignSkin, ObstacleSignStyle> = {
  // California: deep navy plate + sky border, white glyphs
  classic: {
    plate: 'rgba(8, 47, 73, 0.95)',
    border: '#7dd3fc',
    outline: 'rgba(8, 47, 73, 0.95)',
    text: '#ffffff',
  },
  // Christmas: crimson plate, snow-white border and glyphs
  christmas: {
    plate: 'rgba(127, 29, 29, 0.94)',
    border: '#f8fafc',
    outline: 'rgba(127, 29, 29, 0.94)',
    text: '#f8fafc',
  },
  // New Year: midnight-blue plate, ice border and snow-white glyphs
  newyear: {
    plate: 'rgba(30, 58, 138, 0.94)',
    border: '#bae6fd',
    outline: 'rgba(30, 58, 138, 0.94)',
    text: '#f8fafc',
  },
  // Winter (snowman): slate-ice plate, frost border and glyphs
  winter: {
    plate: 'rgba(51, 65, 85, 0.94)',
    border: '#e2e8f0',
    outline: 'rgba(51, 65, 85, 0.94)',
    text: '#f8fafc',
  },
};

export function signStyle(skin: SignSkin): ObstacleSignStyle {
  return SIGN_STYLES[skin] ?? SIGN_STYLES.classic;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/**
 * Draws a small hint badge centred at (x, y) with the given text and the
 * skin-specific plate/glyph styling. `size` scales font and plate (≈ 1 = near).
 */
export function drawObstacleSign(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  skin: SignSkin,
): void {
  const style = signStyle(skin);
  const fontPx = Math.max(7, 11 * size);
  const padX = Math.max(4, fontPx * 0.45);
  const plateH = fontPx * 1.7;

  ctx.save();
  ctx.globalAlpha = SIGN_OPACITY;
  ctx.font = `bold ${Math.round(fontPx)}px ${SIGN_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let textW = text.length * fontPx * 0.55;
  if (typeof ctx.measureText === 'function') {
    const m = ctx.measureText(text);
    if (m && Number.isFinite(m.width)) textW = m.width;
  }
  const plateW = textW + padX * 2;
  const plateX = x - plateW / 2;
  const plateY = y - plateH / 2;

  // Badge plate
  roundRectPath(ctx, plateX, plateY, plateW, plateH, Math.min(6, plateH * 0.42));
  ctx.fillStyle = style.plate;
  ctx.fill();
  ctx.strokeStyle = style.border;
  ctx.lineWidth = Math.max(1, fontPx * 0.12);
  ctx.stroke();

  // Glyphs: dark outline underneath, bright fill on top (readable on any art)
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, fontPx * 0.3);
  ctx.strokeStyle = style.outline;
  if (typeof ctx.strokeText === 'function') {
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = style.text;
  if (typeof ctx.fillText === 'function') {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}
