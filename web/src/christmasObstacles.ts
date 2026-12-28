/**
 * Winter obstacle actors: a magnificent Christmas reindeer standing across
 * the track (duck under its belly) and a festive sleigh with a flirty
 * Snow Maiden lounging in it (jump over).
 */

/**
 * Reindeer standing sideways across the lane. Its very long legs lift the
 * belly high enough for the player to slide under.
 */
export function drawReindeerObstacle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  width: number,
  z: number,
  now: number,
  openness: number,
  kick = 0,
  bite = 0,
): void {
  const lift = Math.max(26, 74 * z);
  const bodyH = lift * 0.4;
  const bodyY = groundY - lift - bodyH * 0.5;
  const halfW = width * 0.42;
  const fur = '#8b5a2b';
  const furDark = '#5c3a1c';

  ctx.save();

  // Very long slender legs (four of them)
  for (const lx of [-halfW * 0.84, -halfW * 0.46, halfW * 0.38, halfW * 0.8]) {
    // Hind legs swing backwards when the reindeer kicks Ded Moroz away.
    if (lx < 0 && kick > 0.001) {
      const hipX = cx + lx;
      const hipY = groundY - lift;
      const angle = Math.min(1.25, kick * 1.2);
      const len = Math.max(8, lift * 0.98);
      const hoofX = hipX - Math.sin(angle) * len;
      const hoofY = hipY + Math.cos(angle) * len;
      const kneeX = hipX - Math.sin(angle * 0.6) * len * 0.52;
      const kneeY = hipY + Math.cos(angle * 0.6) * len * 0.52;
      ctx.strokeStyle = furDark;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.4, 3.4 * z);
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(hoofX, hoofY);
      ctx.stroke();
      // hoof flicked into the air
      ctx.save();
      ctx.translate(hoofX, hoofY);
      ctx.rotate(-angle);
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(2, 4 * z), Math.max(1.2, 2.2 * z), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // white kick streak behind the hoof
      if (kick > 0.45) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(1, (kick - 0.45) * 1.8)})`;
        ctx.lineWidth = Math.max(1.2, 2.4 * z);
        ctx.beginPath();
        ctx.arc(hipX, hipY, len * 0.92, Math.PI * 1.05, Math.PI * 1.45);
        ctx.stroke();
      }
      continue;
    }
    const kneeX = cx + lx + (lx < 0 ? -3 : 3) * z;
    ctx.strokeStyle = furDark;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, 3.4 * z);
    ctx.beginPath();
    ctx.moveTo(cx + lx, groundY - lift);
    ctx.lineTo(kneeX, groundY - lift * 0.45);
    ctx.lineTo(cx + lx + (lx < 0 ? 2 : -2) * z, groundY - Math.max(1, 2 * z));
    ctx.stroke();
    // hooves planted on the snow
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.ellipse(
      cx + lx + (lx < 0 ? 2 : -2) * z,
      groundY,
      Math.max(1.8, 3.6 * z),
      Math.max(1, 1.9 * z),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Barrel body across the lane
  const bodyGrad = ctx.createLinearGradient(0, bodyY - bodyH * 0.5, 0, bodyY + bodyH * 0.5);
  bodyGrad.addColorStop(0, '#a06a35');
  bodyGrad.addColorStop(0.6, fur);
  bodyGrad.addColorStop(1, furDark);
  ctx.fillStyle = bodyGrad;
  localRoundRect(ctx, cx - halfW, bodyY - bodyH * 0.5, halfW * 2, bodyH, bodyH * 0.48);
  ctx.fill();
  // pale belly
  ctx.fillStyle = 'rgba(232, 208, 172, 0.5)';
  localRoundRect(
    ctx,
    cx - halfW * 0.84,
    bodyY + bodyH * 0.06,
    halfW * 1.68,
    bodyH * 0.4,
    bodyH * 0.22,
  );
  ctx.fill();
  // snow dusting along the back
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.beginPath();
  ctx.ellipse(
    cx - halfW * 0.16,
    bodyY - bodyH * 0.42,
    halfW * 0.6,
    Math.max(1.4, bodyH * 0.17),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  // fluffy white tail
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(
    cx - halfW - Math.max(1.6, 3 * z),
    bodyY - bodyH * 0.12,
    Math.max(2.4, 6 * z),
    Math.max(2, 4.4 * z),
    0.3,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Muzzle dips down to grab and drag the player during the New Year defeat.
  const headDip = Math.max(0, Math.min(1, bite));
  if (headDip > 0.001) {
    const neckX = cx + halfW * 0.56;
    const neckY = bodyY - bodyH * 0.18;
    ctx.save();
    ctx.translate(neckX, neckY);
    ctx.rotate(headDip * 0.5);
    ctx.translate(-neckX, -neckY);
  }

  const headR = Math.max(5, 16 * z);
  const headX = cx + halfW * 0.78;
  const headY = bodyY - bodyH * 1.0 - headR * 0.3;

  // Neck reaching to the head
  ctx.strokeStyle = fur;
  ctx.lineWidth = Math.max(3, 11 * z);
  ctx.beginPath();
  ctx.moveTo(cx + halfW * 0.56, bodyY - bodyH * 0.18);
  ctx.quadraticCurveTo(headX - headR * 0.3, bodyY - bodyH * 0.62, headX, headY + headR * 0.72);
  ctx.stroke();

  // Wide branching antlers
  ctx.strokeStyle = '#d6b17a';
  ctx.lineCap = 'round';
  const drawAntler = (bx: number, by: number, dir: number) => {
    ctx.lineWidth = Math.max(1.1, 2.4 * z);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(
      bx + dir * headR * 0.8,
      by - headR * 1.1,
      bx + dir * headR * 1.9,
      by - headR * 2.1,
    );
    ctx.stroke();
    for (let t = 0; t < 3; t++) {
      const tt = 0.3 + t * 0.25;
      const sx = bx + dir * headR * (0.5 + tt * 1.4);
      const sy = by - headR * (0.6 + tt * 1.4);
      ctx.lineWidth = Math.max(0.9, 1.8 * z);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dir * headR * (0.5 + t * 0.25), sy - headR * (0.75 + t * 0.2));
      ctx.stroke();
    }
  };
  drawAntler(headX - headR * 0.48, headY - headR * 0.66, -1);
  drawAntler(headX + headR * 0.48, headY - headR * 0.66, 1);

  // Ears
  ctx.fillStyle = furDark;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.ellipse(
      headX + dir * headR * 0.92,
      headY - headR * 0.52,
      headR * 0.34,
      headR * 0.19,
      dir * 0.7,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Head with a lighter muzzle
  ctx.fillStyle = '#96612f';
  ctx.beginPath();
  ctx.ellipse(headX, headY, headR * 1.05, headR * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e6c69c';
  ctx.beginPath();
  ctx.ellipse(headX, headY + headR * 0.5, headR * 0.72, headR * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  // silly red nose
  const nosePulse = 0.9 + 0.1 * Math.sin(now * 0.006);
  ctx.fillStyle = `rgba(239, 68, 68, ${nosePulse})`;
  ctx.beginPath();
  ctx.ellipse(headX, headY + headR * 0.4, headR * 0.27, headR * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // goofy smile
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = Math.max(0.7, 1.3 * z);
  ctx.beginPath();
  ctx.arc(headX, headY + headR * 0.52, headR * 0.32, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  // Wide silly eyes staring at the player, blinking
  for (const dir of [-1, 1] as const) {
    const ex = headX + dir * headR * 0.38;
    const ey = headY - headR * 0.2;
    const er = headR * 0.25;
    if (openness > 0.14) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, ey, er, er * openness, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.ellipse(
        ex + dir * er * 0.12,
        ey + er * 0.1 * openness,
        er * 0.48,
        Math.min(er * 0.48, er * openness),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(ex + dir * er * 0.2, ey - er * 0.15 * openness, Math.max(0.4, er * 0.16), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#5c3a1c';
      ctx.lineWidth = Math.max(0.9, 1.7 * z);
      ctx.beginPath();
      ctx.moveTo(ex - er, ey);
      ctx.lineTo(ex + er, ey);
      ctx.stroke();
    }
  }

  // Collar with a jingle bell under the neck
  if (headDip > 0.001) ctx.restore();
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = Math.max(1.8, 4 * z);
  ctx.beginPath();
  ctx.moveTo(cx + halfW * 0.42, bodyY - bodyH * 0.36);
  ctx.quadraticCurveTo(cx + halfW * 0.58, bodyY + bodyH * 0.05, cx + halfW * 0.66, bodyY - bodyH * 0.1);
  ctx.stroke();
  const bellSw = Math.sin(now * 0.005) * 1.6 * z;
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(cx + halfW * 0.58 + bellSw, bodyY - bodyH * 0.02, Math.max(1.6, 3.6 * z), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

const SLEIGH_BULBS = ['#fde68a', '#fca5a5', '#93c5fd', '#86efac'];

/** Festive sleigh with a flirty Snow Maiden lounging in it (jump over). */
export function drawSleighObstacle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  width: number,
  z: number,
  now: number,
  id: number,
): void {
  const s = Math.max(0.34, z);
  const sleighW = width * 0.66;
  const left = cx - sleighW * 0.5;
  const right = cx + sleighW * 0.4;
  const runY = groundY - 2 * s;
  const bedY = groundY - 13 * s;
  const rimY = bedY - 16 * s;
  const backTopY = rimY - 20 * s;
  const lw = Math.max(0.9, 2.2 * s);

  ctx.save();

  // snow drift under the sleigh
  ctx.fillStyle = 'rgba(240, 247, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY, sleighW * 0.56, Math.max(2, 6 * s), 0, 0, Math.PI * 2);
  ctx.fill();

  // curved runners with golden swan-neck fronts
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(1.4, 3.2 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left - 4 * s, runY - 2 * s);
  ctx.lineTo(right - 6 * s, runY - 2 * s);
  ctx.quadraticCurveTo(right + 10 * s, runY - 3 * s, right + 11 * s, rimY + 2 * s);
  ctx.stroke();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(0.7, 1.4 * s);
  ctx.beginPath();
  ctx.moveTo(left - 2 * s, runY - 4 * s);
  ctx.lineTo(right - 6 * s, runY - 4 * s);
  ctx.quadraticCurveTo(right + 8 * s, runY - 5 * s, right + 9 * s, rimY + 2 * s);
  ctx.stroke();
  // runner struts
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = lw;
  for (const sx of [left + 6 * s, right - 8 * s]) {
    ctx.beginPath();
    ctx.moveTo(sx, runY - 2 * s);
    ctx.lineTo(sx, bedY);
    ctx.stroke();
  }

  // sleigh body: rich crimson with golden trim
  const bodyGrad = ctx.createLinearGradient(0, rimY, 0, bedY);
  bodyGrad.addColorStop(0, '#e11d48');
  bodyGrad.addColorStop(0.55, '#be123c');
  bodyGrad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(left, rimY);
  ctx.quadraticCurveTo(cx, rimY + 5 * s, right, rimY);
  ctx.quadraticCurveTo(right + 6 * s, bedY - 2 * s, right - 8 * s, bedY);
  ctx.lineTo(left + 4 * s, bedY);
  ctx.quadraticCurveTo(left - 5 * s, bedY - 4 * s, left, rimY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = lw;
  ctx.stroke();

  // high carved back rest at the rear
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.moveTo(left + 2 * s, rimY + 2 * s);
  ctx.quadraticCurveTo(left - 6 * s, rimY - 8 * s, left + 1 * s, backTopY);
  ctx.quadraticCurveTo(left + 9 * s, backTopY + 6 * s, left + 8 * s, rimY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = lw * 0.9;
  ctx.stroke();
  // golden curl at the top of the back rest
  ctx.beginPath();
  ctx.arc(left + 3 * s, backTopY - 1 * s, 3 * s, 0.4 * Math.PI, 2.1 * Math.PI);
  ctx.stroke();

  // golden ornament line along the side
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = Math.max(0.7, 1.3 * s);
  ctx.beginPath();
  ctx.moveTo(left + 4 * s, bedY - 5 * s);
  ctx.quadraticCurveTo(cx, bedY - 1 * s, right - 6 * s, bedY - 5 * s);
  ctx.stroke();

  // snow on the rim
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.beginPath();
  ctx.ellipse(cx, rimY + 1 * s, sleighW * 0.36, Math.max(1.4, 3 * s), 0, 0, Math.PI * 2);
  ctx.fill();

  // fairy lights strung along the side
  for (let b = 0; b < 5; b++) {
    const t = (b + 0.5) / 5;
    const bx = left + 6 * s + (right - left - 12 * s) * t;
    const by = rimY + 4 * s + Math.sin(t * Math.PI) * 2.4 * s;
    const flick = 0.55 + 0.45 * Math.sin(now * 0.005 + b * 1.7 + id);
    const bulbR = Math.max(1.2, 2.6 * s);
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, bulbR * 3.2);
    glow.addColorStop(0, `rgba(255, 244, 190, ${0.5 * flick})`);
    glow.addColorStop(1, 'rgba(255, 244, 190, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, bulbR * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SLEIGH_BULBS[b % SLEIGH_BULBS.length];
    ctx.globalAlpha = 0.6 + 0.4 * flick;
    ctx.beginPath();
    ctx.arc(bx, by, bulbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawSnegurochka(ctx, cx, sleighW, rimY, bedY, s, now, id);

  ctx.restore();
}

/** The Snow Maiden lounging in the sleigh: a coquettish holiday look. */
function drawSnegurochka(
  ctx: CanvasRenderingContext2D,
  cx: number,
  sleighW: number,
  rimY: number,
  bedY: number,
  s: number,
  now: number,
  id: number,
): void {
  const headR = 7.4 * s;
  const headX = cx + sleighW * 0.06;
  const headY = rimY - 26 * s;
  const hipX = cx - sleighW * 0.08;
  const hipY = rimY + 5 * s;

  // --- legs: one crossed over the rim, one dangling in a heeled boot ---
  const drawBoot = (kx: number, ky: number, fx: number, fy: number) => {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = Math.max(2, 6.2 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    // white fur cuff just above the knee
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(kx, ky, 4 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    // pointed toe with a heel
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.ellipse(fx + 3.4 * s, fy, 5 * s, 3.2 * s, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(fx - 1.4 * s, fy + 1.2 * s, 2.4 * s, 3.4 * s);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(fx + 0.6 * s, fy - 1.2 * s, 2.6 * s, 1.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBoot(hipX + sleighW * 0.2, rimY - 7 * s, hipX + sleighW * 0.44, rimY - 4 * s);
  drawBoot(hipX + sleighW * 0.1, rimY - 2 * s, hipX + sleighW * 0.16, bedY + 9 * s);

  // --- dressed-up fur coat (polushubok): white fur, ice-blue body ---
  const shoulderY = headY + headR * 0.9;
  const torsoH = hipY - shoulderY;
  ctx.save();
  ctx.translate((headX + hipX) / 2, (shoulderY + hipY) / 2);
  ctx.rotate(-0.22);
  const coatW = 16 * s;
  const coatGrad = ctx.createLinearGradient(0, -torsoH / 2, 0, torsoH / 2);
  coatGrad.addColorStop(0, '#f8fafc');
  coatGrad.addColorStop(0.45, '#bae6fd');
  coatGrad.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = coatGrad;
  localRoundRect(ctx, -coatW / 2, -torsoH / 2, coatW, torsoH + 3 * s, 6 * s);
  ctx.fill();
  // white fur hem and a flirty fur collar
  ctx.fillStyle = '#f8fafc';
  localRoundRect(ctx, -coatW / 2 - 0.8 * s, torsoH / 2 - 3.4 * s, coatW + 1.6 * s, 5 * s, 2.5 * s);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -torsoH / 2 + 2.4 * s, coatW * 0.52, 4.4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // golden clasps
  ctx.fillStyle = '#fbbf24';
  for (const cyOff of [-0.16, 0.06]) {
    ctx.beginPath();
    ctx.arc(0, torsoH * cyOff, Math.max(0.7, 1.5 * s), 0, Math.PI * 2);
    ctx.fill();
  }
  // silver belt
  ctx.fillStyle = '#e2e8f0';
  localRoundRect(ctx, -coatW / 2, torsoH * 0.28, coatW, 2.8 * s, 1.4 * s);
  ctx.fill();
  ctx.restore();

  // --- arms: one resting on the sleigh rim, one coyly raised to the braid ---
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = Math.max(1.8, 4.4 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headX + 4 * s, rimY - 17 * s);
  ctx.quadraticCurveTo(cx + sleighW * 0.3, rimY - 12 * s, cx + sleighW * 0.34, rimY - 1 * s);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx + sleighW * 0.34, rimY - 1 * s, 2.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#bae6fd';
  ctx.beginPath();
  ctx.moveTo(headX - 5 * s, rimY - 18 * s);
  ctx.quadraticCurveTo(headX - 13 * s, rimY - 24 * s, headX - 8 * s, rimY - 31 * s);
  ctx.stroke();
  ctx.fillStyle = '#fde3cf';
  ctx.beginPath();
  ctx.arc(headX - 8 * s, rimY - 32 * s, 2.4 * s, 0, Math.PI * 2);
  ctx.fill();

  drawSnegurochkaFinery(ctx, headX, headY, headR, shoulderY, s, now, id);
  drawSnegurochkaFace(ctx, headX, headY, headR, s, now);
}

/** Blonde hair and a thick braid with a blue ribbon. */
function drawSnegurochkaHair(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  headR: number,
  shoulderY: number,
  s: number,
): void {
  // hair cap over the top of the head
  ctx.fillStyle = '#fcd34d';
  ctx.beginPath();
  ctx.arc(headX, headY - headR * 0.16, headR * 1.04, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  // side locks framing the face
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(1.2, 2.8 * s);
  ctx.lineCap = 'round';
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(headX + dir * headR * 0.92, headY - headR * 0.2);
    ctx.quadraticCurveTo(headX + dir * headR * 1.1, headY + headR * 0.5, headX + dir * headR * 0.86, headY + headR * 0.95);
    ctx.stroke();
  }

  // long blonde braid falling over the shoulder
  const braidX0 = headX - headR * 0.78;
  const braidY0 = headY + headR * 0.35;
  const braidX1 = headX - headR * 1.0;
  const braidY1 = shoulderY + 13 * s;
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const bx = braidX0 + (braidX1 - braidX0) * t;
    const by = braidY0 + (braidY1 - braidY0) * t;
    ctx.fillStyle = i % 2 === 0 ? '#fcd34d' : '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(bx, by, 3.2 * s, 2.6 * s, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  // blue ribbon bow on the braid tip
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(braidX1 - 2.4 * s, braidY1 + 1.6 * s, 2.6 * s, 1.8 * s, -0.5, 0, Math.PI * 2);
  ctx.ellipse(braidX1 + 2.2 * s, braidY1 + 2 * s, 2.6 * s, 1.8 * s, 0.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Hair plus the diamond-studded venets (kokoshnik) crown. */
function drawSnegurochkaFinery(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  headR: number,
  shoulderY: number,
  s: number,
  now: number,
  id: number,
): void {
  drawSnegurochkaHair(ctx, headX, headY, headR, shoulderY, s);

  // icy kokoshnik arch above the forehead
  const vW = headR * 1.72;
  const vH = headR * 1.55;
  const vx = headX;
  const vy = headY - headR * 0.5;
  const vGrad = ctx.createLinearGradient(0, vy - vH, 0, vy);
  vGrad.addColorStop(0, '#f0f9ff');
  vGrad.addColorStop(0.6, '#bae6fd');
  vGrad.addColorStop(1, '#7dd3fc');
  ctx.fillStyle = vGrad;
  ctx.beginPath();
  ctx.moveTo(vx - vW, vy);
  ctx.quadraticCurveTo(vx - vW * 0.86, vy - vH * 0.95, vx, vy - vH);
  ctx.quadraticCurveTo(vx + vW * 0.86, vy - vH * 0.95, vx + vW, vy);
  ctx.quadraticCurveTo(vx, vy - vH * 0.18, vx - vW, vy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(0.7, 1.3 * s);
  ctx.stroke();
  // pearl fringe along the base
  ctx.fillStyle = '#ffffff';
  for (let i = -2; i <= 2; i++) {
    const px = vx + i * vW * 0.34;
    const py = vy - vH * 0.06 - Math.abs(i) * vH * 0.02;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.5, 1.1 * s), 0, Math.PI * 2);
    ctx.fill();
  }

  // twinkling diamonds set into the crown
  const diamonds: Array<[number, number, number]> = [
    [0, -0.72, 0.28],
    [-0.5, -0.5, 0.2],
    [0.5, -0.5, 0.2],
    [-0.82, -0.18, 0.16],
    [0.82, -0.18, 0.16],
    [0, -0.4, 0.16],
  ];
  for (const [dx, dy, dr] of diamonds) {
    const gx = vx + dx * vW;
    const gy = vy + dy * vH;
    const tw = 0.55 + 0.45 * Math.sin(now * 0.006 + dx * 3.1 + dy * 5.3 + id);
    const glowR = dr * vW * 2.4;
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, glowR);
    glow.addColorStop(0, `rgba(255, 255, 255, ${0.8 * tw})`);
    glow.addColorStop(0.45, `rgba(186, 230, 253, ${0.35 * tw})`);
    glow.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(gx, gy, glowR, 0, Math.PI * 2);
    ctx.fill();
    // faceted diamond
    const rr = Math.max(1, dr * vW * 0.62);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.7 + 0.3 * tw})`;
    ctx.beginPath();
    ctx.moveTo(gx, gy - rr);
    ctx.lineTo(gx + rr * 0.7, gy);
    ctx.lineTo(gx, gy + rr);
    ctx.lineTo(gx - rr * 0.7, gy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = Math.max(0.4, 0.7 * s);
    ctx.stroke();
  }
}

/** Fair face with rosy cheeks, red lips and a playful wink. */
function drawSnegurochkaFace(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  headR: number,
  s: number,
  now: number,
): void {
  ctx.fillStyle = '#fde3cf';
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  // rosy cheeks
  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(headX + dir * headR * 0.56, headY + headR * 0.3, headR * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  // sly red lips
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.ellipse(headX, headY + headR * 0.54, headR * 0.27, headR * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // eyes with lashes; the right one winks now and then
  const winking = ((now * 0.0011 + headX * 0.013) % 3.6) < 0.32;
  for (const dir of [-1, 1] as const) {
    const ex = headX + dir * headR * 0.36;
    const ey = headY - headR * 0.08;
    if (dir === 1 && winking) {
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = Math.max(0.7, 1.2 * s);
      ctx.beginPath();
      ctx.arc(ex, ey + headR * 0.06, headR * 0.22, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, ey, headR * 0.2, headR * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(ex, ey, headR * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, ey, headR * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    // eyelash
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = Math.max(0.6, 1.05 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex + dir * headR * 0.16, ey - headR * 0.2);
    ctx.lineTo(ex + dir * headR * 0.36, ey - headR * 0.36);
    ctx.stroke();
  }
}

function localRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}


