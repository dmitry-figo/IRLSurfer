/**
 * Russian New Year skin backdrop: festive night sky with salute bursts,
 * snowy Moscow on seven hills (Kremlin wall, Spasskaya tower with ruby star,
 * St. Basil's onion domes, white churches with golden domes).
 * Pure canvas drawing, no DOM.
 */

export const FIREWORK_COUNT = 6;

function hash(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

export interface Firework {
  /** Horizontal position inside the sky band. */
  x: number;
  /** Vertical position inside the sky band. */
  y: number;
  /** 0..1 lifecycle phase (launch → burst → fade). */
  progress: number;
  /** Burst radius in pixels. */
  radius: number;
  /** Hue in degrees 0..360. */
  hue: number;
}

/** Deterministic salute burst state (pure, unit-tested). */
export function firework(index: number, w: number, horizonY: number, now: number): Firework {
  const s1 = hash(index * 4.7 + 1.31);
  const s2 = hash(index * 2.93 + 7.17);
  const s3 = hash(index * 6.11 + 3.47);
  const period = 2400 + s1 * 2400;
  const phase = ((now + s2 * period) % period + period) % period;
  const progress = phase / period;
  const x = w * (0.1 + s1 * 0.8);
  const y = horizonY * (0.12 + s2 * 0.5);
  const radius = 12 + s3 * 28;
  const hue = Math.floor(s2 * 360) % 360;
  return { x, y, progress, radius, hue };
}

export function drawFireworks(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  ctx.save();
  for (let i = 0; i < FIREWORK_COUNT; i++) {
    const f = firework(i, w, horizonY, now);
    const x = ((f.x + parallax * 0.35) % w + w) % w;
    const color = `hsl(${f.hue} 92% 64%)`;
    const colorSoft = `hsl(${f.hue} 95% 74%)`;

    if (f.progress < 0.24) {
      // Rocket ascending with a sparkling trail
      const t = f.progress / 0.24;
      const rocketY = horizonY * 0.9 - (horizonY * 0.9 - f.y) * t;
      for (let p = 0; p < 5; p++) {
        const ty = rocketY + p * 5;
        ctx.fillStyle = `rgba(255, 226, 150, ${0.5 - p * 0.09})`;
        ctx.beginPath();
        ctx.arc(x, ty, 2.2 - p * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 250, 220, 0.95)';
      ctx.beginPath();
      ctx.arc(x, rocketY, 2.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // Burst expansion & fade
    const bt = (f.progress - 0.24) / 0.76;
    const eased = 1 - Math.pow(1 - bt, 2.2);
    const r = f.radius * eased;
    const alpha = Math.max(0, 1 - Math.pow(bt, 1.7));

    // central flash right after the burst
    if (bt < 0.22) {
      const flash = 1 - bt / 0.22;
      const glow = ctx.createRadialGradient(x, f.y, 0, x, f.y, f.radius * 1.2);
      glow.addColorStop(0, `rgba(255, 255, 240, ${0.55 * flash})`);
      glow.addColorStop(0.5, `hsla(${f.hue}, 95%, 70%, ${0.3 * flash})`);
      glow.addColorStop(1, `hsla(${f.hue}, 95%, 70%, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, f.y, f.radius * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // radial sparks
    const sparks = 16;
    for (let s = 0; s < sparks; s++) {
      const angle = (s / sparks) * Math.PI * 2 + f.hue * 0.01;
      const spread = 0.72 + hash(i * 9.1 + s * 3.3) * 0.4;
      const sx = x + Math.cos(angle) * r * spread;
      const sy = f.y + Math.sin(angle) * r * spread * 0.86 + bt * bt * 9;
      const dot = 1.1 + hash(i + s * 1.7) * 1.5;
      // twinkle
      const twinkle = 0.6 + 0.4 * Math.sin(now * 0.02 + s * 2.1 + i);
      ctx.fillStyle = s % 3 === 0 ? colorSoft : color;
      ctx.globalAlpha = alpha * twinkle * 0.95;
      ctx.beginPath();
      ctx.arc(sx, sy, dot, 0, Math.PI * 2);
      ctx.fill();
    }
    // trailing streaks
    ctx.globalAlpha = alpha * 0.5;
    ctx.strokeStyle = colorSoft;
    ctx.lineWidth = 1.1;
    for (let s = 0; s < 8; s++) {
      const angle = (s / 8) * Math.PI * 2 + f.hue * 0.02;
      const spread = 0.8 + hash(i * 4.4 + s * 2.2) * 0.25;
      const inner = r * spread * 0.62;
      const outer = r * spread;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * inner, f.y + Math.sin(angle) * inner * 0.86 + bt * bt * 6);
      ctx.lineTo(x + Math.cos(angle) * outer, f.y + Math.sin(angle) * outer * 0.86 + bt * bt * 9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawNewYearSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  // 1. Deep festive night sky with a frosty city glow near the horizon
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#03061a');
  sky.addColorStop(0.38, '#081534');
  sky.addColorStop(0.7, '#12284f');
  sky.addColorStop(0.9, '#1e4374');
  sky.addColorStop(1, '#4a6c9e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 2);

  // 2. Frosty stars
  ctx.save();
  for (let i = 0; i < 80; i++) {
    const x = hash(i * 7.31) * w;
    const y = hash(i * 3.17 + 2) * horizonY * 0.8;
    const r = 0.45 + hash(i * 1.7 + 5) * 1.05;
    const twinkle = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.0018 + i * 1.5));
    ctx.fillStyle = `rgba(226, 240, 255, ${twinkle})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Salute bursts over the city
  drawFireworks(ctx, w, horizonY, now, parallax);

  // 4. Soft snow haze above the horizon
  ctx.save();
  const haze = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 2);
  haze.addColorStop(0, 'rgba(148, 187, 233, 0)');
  haze.addColorStop(1, 'rgba(148, 187, 233, 0.3)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 46, w, 48);
  ctx.restore();
}

function drawOnionDome(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  r: number,
  h: number,
  light: string,
  dark: string,
): void {
  // Orthodox cross on top
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = Math.max(0.9, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x, baseY - h - r * 1.1);
  ctx.moveTo(x - r * 0.42, baseY - h - r * 0.72);
  ctx.lineTo(x + r * 0.42, baseY - h - r * 0.72);
  ctx.moveTo(x - r * 0.26, baseY - h - r * 0.35);
  ctx.lineTo(x + r * 0.26, baseY - h - r * 0.35);
  ctx.stroke();

  // Onion silhouette
  const grad = ctx.createLinearGradient(x - r, baseY - h, x + r, baseY);
  grad.addColorStop(0, light);
  grad.addColorStop(0.55, dark);
  grad.addColorStop(1, '#0f172a');
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.bezierCurveTo(x + r * 0.5, baseY - h * 0.82, x + r * 1.06, baseY - h * 0.46, x + r, baseY - h * 0.13);
  ctx.quadraticCurveTo(x + r * 0.78, baseY, x, baseY);
  ctx.quadraticCurveTo(x - r * 0.78, baseY, x - r, baseY - h * 0.13);
  ctx.bezierCurveTo(x - r * 1.06, baseY - h * 0.46, x - r * 0.5, baseY - h * 0.82, x, baseY - h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, baseY - h * 0.55, r * 0.24, h * 0.17, -0.55, 0, Math.PI * 2);
  ctx.fill();
}

interface Hill {
  cx: number;
  h: number;
  halfW: number;
}

const SEVEN_HILLS: Hill[] = [
  { cx: 0.06, h: 24, halfW: 0.17 },
  { cx: 0.21, h: 32, halfW: 0.15 },
  { cx: 0.36, h: 26, halfW: 0.14 },
  { cx: 0.5, h: 40, halfW: 0.18 },
  { cx: 0.65, h: 27, halfW: 0.14 },
  { cx: 0.8, h: 34, halfW: 0.15 },
  { cx: 0.94, h: 22, halfW: 0.16 },
];

export function drawMoscowOnSevenHills(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  // 1. Seven snowy hills
  ctx.save();
  SEVEN_HILLS.forEach((hill, i) => {
    const cx = w * hill.cx + parallax * (0.35 + i * 0.04);
    const halfW = w * hill.halfW;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, horizonY + 2);
    ctx.quadraticCurveTo(cx, horizonY - hill.h * 1.55, cx + halfW, horizonY + 2);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#16213f' : '#1b2a4d';
    ctx.fill();
    // snow line along the crest
    ctx.strokeStyle = 'rgba(190, 214, 246, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.55, horizonY - hill.h * 0.72);
    ctx.quadraticCurveTo(cx, horizonY - hill.h * 1.56, cx + halfW * 0.55, horizonY - hill.h * 0.72);
    ctx.stroke();
  });
  ctx.restore();

  const townCx = w * 0.5 + parallax * 0.4;
  const baseY = horizonY - 13; // Moscow sits on the central hill
  const townGlow = ctx.createRadialGradient(townCx, baseY - 6, 4, townCx, baseY - 6, 170);
  townGlow.addColorStop(0, 'rgba(255, 196, 120, 0.28)');
  townGlow.addColorStop(0.6, 'rgba(150, 190, 255, 0.1)');
  townGlow.addColorStop(1, 'rgba(150, 190, 255, 0)');
  ctx.fillStyle = townGlow;
  ctx.beginPath();
  ctx.arc(townCx, baseY - 6, 170, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();

  // --- 2. White church with golden domes (left) ---
  const churchX = townCx - 118;
  const churchBase = baseY;
  ctx.fillStyle = '#e7eefb';
  ctx.fillRect(churchX - 15, churchBase - 22, 30, 22);
  ctx.fillStyle = '#cbd8ee';
  ctx.fillRect(churchX - 15, churchBase - 22, 30, 4);
  // arched windows
  ctx.fillStyle = 'rgba(253, 211, 77, 0.85)';
  for (const wx of [-8, 0, 8]) {
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(churchX + wx - 1.8, churchBase - 15, 3.6, 7, 1.8)
      : ctx.rect(churchX + wx - 1.8, churchBase - 15, 3.6, 7);
    ctx.fill();
  }
  const goldLight = '#fde68a';
  const goldDark = '#d97706';
  drawOnionDome(ctx, churchX, churchBase - 22, 6.5, 12, goldLight, goldDark);
  drawOnionDome(ctx, churchX - 12, churchBase - 20, 4.6, 8.5, goldLight, goldDark);
  drawOnionDome(ctx, churchX + 12, churchBase - 20, 4.6, 8.5, goldLight, goldDark);

  // --- 3. Kremlin wall with ruby stars and Spasskaya tower ---
  const wallLeft = townCx - 76;
  const wallRight = townCx + 66;
  const wallH = 15;
  // brick wall
  const brick = ctx.createLinearGradient(0, baseY - wallH, 0, baseY);
  brick.addColorStop(0, '#a52a3a');
  brick.addColorStop(1, '#6f1622');
  ctx.fillStyle = brick;
  ctx.fillRect(wallLeft, baseY - wallH, wallRight - wallLeft, wallH);
  // battlements (merlons)
  ctx.fillStyle = '#b32f40';
  for (let mx = wallLeft; mx < wallRight - 3; mx += 8) {
    ctx.fillRect(mx, baseY - wallH - 4, 5, 4);
  }
  // snow caps on the battlements
  ctx.fillStyle = '#e7eefb';
  for (let mx = wallLeft; mx < wallRight - 3; mx += 8) {
    ctx.fillRect(mx, baseY - wallH - 4.6, 5, 1.4);
  }
  // wall towers with ruby stars
  for (const tx of [wallLeft + 8, wallRight - 10]) {
    ctx.fillStyle = '#8c1f2d';
    ctx.fillRect(tx - 5, baseY - wallH - 15, 10, 15);
    ctx.fillStyle = '#123a2a';
    ctx.beginPath();
    ctx.moveTo(tx, baseY - wallH - 29);
    ctx.lineTo(tx + 6.5, baseY - wallH - 15);
    ctx.lineTo(tx - 6.5, baseY - wallH - 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(tx, baseY - wallH - 31, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spasskaya tower (centre of the Kremlin)
  const spX = townCx - 6;
  const spBase = baseY;
  const towerGrad = ctx.createLinearGradient(spX - 11, spBase - 48, spX + 11, spBase);
  towerGrad.addColorStop(0, '#b03041');
  towerGrad.addColorStop(1, '#79151f');
  // lower quadrangle
  ctx.fillStyle = towerGrad;
  ctx.fillRect(spX - 11, spBase - 30, 22, 30);
  // middle tier
  ctx.fillStyle = '#a52a3a';
  ctx.fillRect(spX - 8, spBase - 40, 16, 10);
  // white stone trim
  ctx.fillStyle = '#e7eefb';
  ctx.fillRect(spX - 11.5, spBase - 31, 23, 2);
  ctx.fillRect(spX - 8.5, spBase - 41, 17, 1.8);
  // gate arch
  ctx.fillStyle = '#1b1220';
  ctx.beginPath();
  ctx.moveTo(spX - 4.5, spBase);
  ctx.lineTo(spX - 4.5, spBase - 8);
  ctx.quadraticCurveTo(spX, spBase - 14, spX + 4.5, spBase - 8);
  ctx.lineTo(spX + 4.5, spBase);
  ctx.closePath();
  ctx.fill();
  // clock face glowing
  const clockY = spBase - 24;
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(spX, clockY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(spX, clockY, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(spX, clockY);
  ctx.lineTo(spX, clockY - 3.2);
  ctx.moveTo(spX, clockY);
  ctx.lineTo(spX + 2.6, clockY + 1.2);
  ctx.stroke();
  // tent roof
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.moveTo(spX, spBase - 62);
  ctx.lineTo(spX + 9, spBase - 40);
  ctx.lineTo(spX - 9, spBase - 40);
  ctx.closePath();
  ctx.fill();
  // ruby star with glow
  const starGlow = 0.7 + 0.3 * Math.sin(now * 0.0035 + 0.6);
  const starHalo = ctx.createRadialGradient(spX, spBase - 64, 0, spX, spBase - 64, 16);
  starHalo.addColorStop(0, `rgba(248, 113, 113, ${0.55 * starGlow})`);
  starHalo.addColorStop(1, 'rgba(248, 113, 113, 0)');
  ctx.fillStyle = starHalo;
  ctx.beginPath();
  ctx.arc(spX, spBase - 64, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? 6.5 : 2.6;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = spX + Math.cos(a) * rr;
    const py = spBase - 64 + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 220, 220, 0.85)';
  ctx.beginPath();
  ctx.arc(spX - 1.4, spBase - 65.6, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // --- 4. St. Basil's Cathedral with patterned onion domes (right) ---
  const sbX = townCx + 92;
  const sbBase = baseY;
  // white stone base
  ctx.fillStyle = '#e7eefb';
  ctx.fillRect(sbX - 26, sbBase - 16, 52, 16);
  ctx.fillStyle = '#c3d2ea';
  ctx.fillRect(sbX - 26, sbBase - 16, 52, 3);
  // central tent tower
  ctx.fillStyle = '#d8e3f6';
  ctx.fillRect(sbX - 8, sbBase - 34, 16, 20);
  ctx.fillStyle = '#1f6f54';
  ctx.beginPath();
  ctx.moveTo(sbX, sbBase - 56);
  ctx.lineTo(sbX + 9, sbBase - 34);
  ctx.lineTo(sbX - 9, sbBase - 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(sbX, sbBase - 58, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // side domes with distinct festive colours
  const domes: Array<[number, number, number, number, string, string]> = [
    [-21, 6.2, 11, -17, '#f87171', '#b91c1c'], // red
    [-11, 5.2, 9, -18, '#60a5fa', '#1d4ed8'], // blue
    [11, 5.2, 9, -18, '#4ade80', '#15803d'], // green
    [21, 6.2, 11, -17, '#fbbf24', '#b45309'], // gold
  ];
  for (const [dx, r, h, dy, light, dark] of domes) {
    ctx.fillStyle = '#dfe9f9';
    ctx.fillRect(sbX + dx - r * 0.5, sbBase + dy - 6, r, 6);
    drawOnionDome(ctx, sbX + dx, sbBase + dy, r, h, light, dark);
  }
  // snow dusting on the domes' tips
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (const [dx, , h, dy] of domes) {
    ctx.beginPath();
    ctx.ellipse(sbX + dx, sbBase + dy - h - 1, 2.4, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- 5. Smaller churches and lit houses across the hills ---
  for (let i = 0; i < 10; i++) {
    const off = (i - 4.5) * 27 + hash(i * 2.7) * 8;
    const hx = townCx + off;
    if (Math.abs(hx - spX) < 26 || Math.abs(hx - sbX) < 34 || Math.abs(hx - churchX) < 26) continue;
    const houseW = 12 + hash(i * 3.3) * 8;
    const houseH = 8 + hash(i * 5.9) * 8;
    // lift the house onto the nearest hill crest
    const hillIdx = Math.min(
      SEVEN_HILLS.length - 1,
      Math.max(0, Math.round(((hx / w) * 10) % SEVEN_HILLS.length)),
    );
    const lift = SEVEN_HILLS[hillIdx].h * 0.45;
    const hy = baseY - lift + 4;
    ctx.fillStyle = i % 3 === 0 ? '#1d2547' : '#141b38';
    ctx.fillRect(hx - houseW / 2, hy - houseH, houseW, houseH);
    // snowy roof
    ctx.fillStyle = '#dfe8fb';
    ctx.beginPath();
    ctx.moveTo(hx, hy - houseH - 5.5);
    ctx.lineTo(hx + houseW * 0.62, hy - houseH);
    ctx.lineTo(hx - houseW * 0.62, hy - houseH);
    ctx.closePath();
    ctx.fill();
    // glowing windows
    const blink = 0.75 + 0.25 * Math.sin(now * 0.003 + i * 1.4);
    ctx.fillStyle = `rgba(253, 211, 77, ${blink})`;
    ctx.fillRect(hx - houseW * 0.28, hy - houseH * 0.6, 3, 3.2);
    if (houseW > 15) ctx.fillRect(hx + houseW * 0.08, hy - houseH * 0.6, 3, 3.2);
    // tiny golden dome on some houses
    if (i % 4 === 2) {
      drawOnionDome(ctx, hx, hy - houseH - 4, 3.4, 6.5, goldLight, goldDark);
    }
  }

  ctx.restore();

  // 6. Frosty snowy horizon line
  ctx.save();
  const horizonGlow = ctx.createLinearGradient(0, horizonY - 1, 0, horizonY + 6);
  horizonGlow.addColorStop(0, 'rgba(214, 232, 255, 0.55)');
  horizonGlow.addColorStop(1, 'rgba(214, 232, 255, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, horizonY - 1, w, 7);
  ctx.restore();
}
