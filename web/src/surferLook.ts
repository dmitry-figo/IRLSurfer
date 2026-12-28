/**
 * Look of the California (classic) skin hero: tidy face features, wind-swept
 * blonde hair and the coral-red backwards snapback cap.
 *
 * The cap is shared with the in-game skin menu so the button and the menu row
 * show exactly the same head wear the character wears on his head.
 */

export const SURFER_SKIN = '#fed7aa';

/**
 * Backwards coral-red snapback cap in head-local coordinates (head center at
 * 0,0, face looking right, radius 7.5). The visor points backwards (left).
 */
export function drawStreetCap(ctx: CanvasRenderingContext2D): void {
  // Soft shadow the cap casts on the forehead
  ctx.fillStyle = 'rgba(120, 53, 15, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0.6, -0.2, 7.4, 1.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Curved snapback visor pointing backwards (left), drawn behind the crown
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-6.2, -3.0);
  ctx.quadraticCurveTo(-11.2, -2.4, -13.4, 0.6);
  ctx.quadraticCurveTo(-10.2, 1.9, -5.8, 1.1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Crown dome (coral red)
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(0, -0.5, 8.2, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Panel seams radiating from the top button
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.7)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0.4, -8.6);
  ctx.quadraticCurveTo(-0.4, -4.6, -0.4, -0.6);
  ctx.moveTo(0.4, -8.6);
  ctx.quadraticCurveTo(3.6, -7.2, 5.6, -4.2);
  ctx.stroke();

  // Snapback strap on the forehead side with a light buckle (no dark box)
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6.2, -3.8);
  ctx.quadraticCurveTo(8.0, -2.4, 8.5, -0.4);
  ctx.stroke();
  ctx.fillStyle = '#fecaca';
  ctx.beginPath();
  ctx.arc(8.2, -2.0, 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Top button
  ctx.fillStyle = '#fecaca';
  ctx.beginPath();
  ctx.arc(0.4, -8.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Head of the California guy with neat facial features and the backwards cap.
 * `scale` 1 = standing pose head (radius 7.5 px).
 */
export function drawSurferHead(ctx: CanvasRenderingContext2D, scale: number = 1): void {
  ctx.save();
  ctx.scale(scale, scale);

  // Head
  ctx.fillStyle = SURFER_SKIN;
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // Soft shadow on the back of the face
  ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
  ctx.beginPath();
  ctx.arc(-3.2, 2.4, 4.0, 0, Math.PI * 2);
  ctx.fill();

  // Ear on the back side of the head
  ctx.fillStyle = '#fcd9b6';
  ctx.beginPath();
  ctx.ellipse(-6.4, 1.0, 1.5, 2.1, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrow
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(2.6, -2.9);
  ctx.quadraticCurveTo(4.4, -3.6, 6.0, -2.7);
  ctx.stroke();

  // Eye with a small catchlight
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(4.4, -0.9, 1.15, 1.45, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(4.85, -1.4, 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Nose
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(7.3, 0.2);
  ctx.quadraticCurveTo(8.5, 1.5, 6.9, 2.1);
  ctx.stroke();

  // Smile
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(2.9, 3.4);
  ctx.quadraticCurveTo(4.7, 4.8, 6.1, 3.2);
  ctx.stroke();

  // Cheek blush
  ctx.fillStyle = 'rgba(244, 114, 182, 0.16)';
  ctx.beginPath();
  ctx.ellipse(1.7, 2.2, 1.9, 1.2, -0.2, 0, Math.PI * 2);
  ctx.fill();

  drawStreetCap(ctx);
  ctx.restore();
}
