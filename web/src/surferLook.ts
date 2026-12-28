/**
 * Look of the California (classic) skin hero: tidy face features and the
 * coral-red backwards snapback cap that sits on the crown without touching
 * the face.
 *
 * The cap is shared with the in-game skin menu so the button and the menu row
 * show exactly the same head wear the character wears on his head.
 */

export const SURFER_SKIN = '#fed7aa';

/** Bottom edge of the cap (hairline): everything below is the open face. */
export const CAP_BRIM_Y = -4.0;

/**
 * Backwards coral-red snapback cap in head-local coordinates (head center at
 * 0,0, face looking right, radius 8.0). The crown sits above the hairline
 * (y <= CAP_BRIM_Y) and the visor sweeps backwards (left) above the ear.
 */
export function drawStreetCap(ctx: CanvasRenderingContext2D): void {
  // Curved snapback visor pointing backwards (left), drawn behind the crown
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-6.2, CAP_BRIM_Y - 0.8);
  ctx.quadraticCurveTo(-11.2, CAP_BRIM_Y - 0.2, -12.8, CAP_BRIM_Y + 2.4);
  ctx.quadraticCurveTo(-10.0, CAP_BRIM_Y + 3.0, -5.6, CAP_BRIM_Y + 1.0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Crown dome resting on the hairline (coral red)
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(0.2, CAP_BRIM_Y, 8.0, 5.6, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Panel seams radiating from the top button
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.65)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0.4, CAP_BRIM_Y - 5.2);
  ctx.quadraticCurveTo(-0.2, CAP_BRIM_Y - 2.8, 0, CAP_BRIM_Y - 0.6);
  ctx.moveTo(0.4, CAP_BRIM_Y - 5.2);
  ctx.quadraticCurveTo(3.4, CAP_BRIM_Y - 4.2, 5.2, CAP_BRIM_Y - 2.0);
  ctx.stroke();

  // Snapback strap along the forehead edge of the crown (with a light buckle)
  ctx.strokeStyle = 'rgba(153, 27, 27, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-6.8, CAP_BRIM_Y - 0.9);
  ctx.quadraticCurveTo(0.2, CAP_BRIM_Y - 0.1, 7.2, CAP_BRIM_Y - 1.0);
  ctx.stroke();
  ctx.fillStyle = '#fecaca';
  ctx.beginPath();
  ctx.arc(5.6, CAP_BRIM_Y - 1.35, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Top button
  ctx.fillStyle = '#fecaca';
  ctx.beginPath();
  ctx.arc(0.4, CAP_BRIM_Y - 5.4, 1.1, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Wayfarer trapezoid: wide straight top bar, slanted sides narrowing to a
 * rounded bottom. Coordinates are head-local (head center at 0,0).
 */
function wayfarerLens(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const bottomW = w * 0.88;
  const bx = x + (w - bottomW) / 2;
  const r = Math.min(1.1, h * 0.32);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - 0.35, y);
  ctx.quadraticCurveTo(x + w, y, x + w - 0.25, y + 0.75);
  ctx.lineTo(bx + bottomW + 0.1, y + h - r);
  ctx.quadraticCurveTo(bx + bottomW - 0.2, y + h, bx + bottomW - r, y + h);
  ctx.lineTo(bx + r, y + h);
  ctx.quadraticCurveTo(bx + 0.15, y + h, bx + 0.05, y + h - r);
  ctx.lineTo(x + 0.2, y + 0.75);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** One glossy black Wayfarer lens: thick dark frame + shiny dark glass. */
function glossyWayfarerLens(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  // Thick black acetate frame
  ctx.fillStyle = '#0a0a0d';
  wayfarerLens(ctx, x, y, w, h);
  ctx.fill();
  // Dark glass inset
  ctx.fillStyle = '#1a1d24';
  wayfarerLens(ctx, x + 0.75, y + 0.7, w - 1.5, h - 1.3);
  ctx.fill();
  // Glossy diagonal reflection band across the glass
  ctx.save();
  wayfarerLens(ctx, x + 0.75, y + 0.7, w - 1.5, h - 1.3);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.28, y + h - 0.6);
  ctx.lineTo(x + w * 0.66, y + 0.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.48, y + h - 0.6);
  ctx.lineTo(x + w * 0.82, y + 0.4);
  ctx.stroke();
  ctx.restore();
}

/**
 * Head of the California guy, stacked top to bottom in clear layers:
 * backwards cap → full-width glossy black Wayfarer sunglasses → face
 * (nose, small mouth, cheek). `scale` 1 = standing pose head.
 */
export function drawSurferHead(ctx: CanvasRenderingContext2D, scale: number = 1): void {
  ctx.save();
  ctx.scale(scale, scale);

  // ---- Layer 3: face (drawn first, sits underneath the glasses) ----
  ctx.fillStyle = SURFER_SKIN;
  ctx.beginPath();
  ctx.arc(0, 0, 8.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Warm shade on the back/left side of the face
  ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
  ctx.beginPath();
  ctx.arc(-3.8, 2.0, 4.0, 0, Math.PI * 2);
  ctx.fill();

  // Ear on the back side of the head
  ctx.fillStyle = '#fcd9b6';
  ctx.beginPath();
  ctx.ellipse(-7.1, 1.4, 1.5, 2.1, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.3)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Small nose bump below the glasses
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(6.7, 1.9);
  ctx.quadraticCurveTo(8.2, 2.8, 6.5, 3.5);
  ctx.stroke();

  // Small closed-mouth smile, centered on the face
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.8, 4.9);
  ctx.quadraticCurveTo(0, 5.35, 0.8, 4.9);
  ctx.stroke();

  // Cheek blush under the glasses
  ctx.fillStyle = 'rgba(244, 114, 182, 0.18)';
  ctx.beginPath();
  ctx.ellipse(-3.8, 3.2, 1.7, 1.05, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // ---- Layer 2: full-width glossy black Wayfarer band ----
  // Clipped to the head silhouette so the wraparound lenses cover the whole
  // upper face edge to edge without sticking out of the head.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 8.0, 0, Math.PI * 2);
  ctx.clip();
  // Two wide trapezoid Wayfarer lenses: left -8.8..-0.55, right 0.55..8.8
  glossyWayfarerLens(ctx, -8.8, -3.7, 8.25, 4.5);
  glossyWayfarerLens(ctx, 0.55, -3.7, 8.25, 4.5);
  // Continuous top bar and bridge so the band spans the whole face width
  ctx.fillStyle = '#0a0a0d';
  ctx.beginPath();
  ctx.moveTo(-8.8, -3.7);
  ctx.lineTo(8.8, -3.7);
  ctx.lineTo(8.8, -2.65);
  ctx.lineTo(-8.8, -2.65);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-1.2, -2.5);
  ctx.lineTo(1.2, -2.5);
  ctx.lineTo(1.0, -0.6);
  ctx.lineTo(-1.0, -0.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // ---- Layer 1: backwards cap, sits above the glasses ----
  drawStreetCap(ctx);
  ctx.restore();
}
