/**
 * Winter snowman skin backdrop: polar aurora night sky and a northern Russian
 * village on three hills — cozy houses following the relief with warm windows,
 * snowy roofs and chimney smoke, a church with onion domes, a well, a woman
 * carrying buckets on a yoke and kids skating on a frozen pond.
 * Pure canvas drawing + pure geometry helpers, no DOM.
 */

export interface VillageHill {
  cx: number;
  h: number;
  halfW: number;
}

export const VILLAGE_HILLS: VillageHill[] = [
  { cx: 0.16, h: 26, halfW: 0.21 },
  { cx: 0.5, h: 42, halfW: 0.3 },
  { cx: 0.84, h: 28, halfW: 0.22 },
];

export const VILLAGE_CHURCH_X = 0.545;
export const VILLAGE_WELL_X = 0.395;

function hash(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Surface height of a hill at normalised screen x (horizonY outside the hill). */
export function hillSurfaceY(
  hill: VillageHill,
  xNorm: number,
  _w: number,
  horizonY: number,
): number {
  const dx = (xNorm - hill.cx) / hill.halfW;
  if (Math.abs(dx) >= 1) return horizonY;
  return horizonY - hill.h * (1 - dx * dx);
}

export interface VillageHouse {
  hillIndex: number;
  t: number;
  width: number;
  height: number;
  hasChimney: boolean;
}

export function villageHouses(): VillageHouse[] {
  const houses: VillageHouse[] = [];
  const layout: Array<{ hill: number; ts: number[] }> = [
    { hill: 0, ts: [0.25, 0.5, 0.75] },
    { hill: 1, ts: [0.17, 0.26, 0.7, 0.83] },
    { hill: 2, ts: [0.3, 0.55, 0.8] },
  ];
  layout.forEach((row, r) => {
    row.ts.forEach((t, i) => {
      const seed = r * 11 + i * 3.7;
      houses.push({
        hillIndex: row.hill,
        t,
        width: 11 + hash(seed + 1.1) * 7,
        height: 8 + hash(seed + 3.4) * 7,
        hasChimney: hash(seed + 5.9) > 0.25,
      });
    });
  });
  return houses;
}

export const AURORA_RIBBON_COUNT = 3;

export interface AuroraPoint {
  x: number;
  y: number;
  thickness: number;
}

/** Deterministic point of an aurora curtain ribbon (t along width 0..1). */
export function auroraPoint(
  index: number,
  t: number,
  w: number,
  horizonY: number,
  now: number,
): AuroraPoint {
  const seed = index * 1.7 + 0.6;
  const x = -40 + t * (w + 80);
  // Hangs low in the sky, almost down to the church domes, so the scoring
  // panel at the top of the screen no longer hides the aurora.
  const baseY = horizonY * (0.46 + 0.08 * hash(seed));
  const amp = horizonY * (0.05 + 0.045 * hash(seed + 2.3));
  const wave =
    Math.sin(t * Math.PI * 3 + now * 0.00055 * (0.6 + index * 0.25) + seed) * amp +
    Math.sin(t * Math.PI * 7 - now * 0.0009 + seed * 2.1) * amp * 0.32;
  const y = Math.max(2, Math.min(horizonY - 4, baseY + wave));
  const sway = 0.72 + 0.28 * Math.sin(t * Math.PI * 4 + now * 0.0012 + index * 1.9);
  const thickness = Math.max(7, horizonY * (0.15 + 0.06 * hash(seed + 5.1)) * sway);
  return { x, y, thickness };
}

export interface WomanWalk {
  t: number;
  xNorm: number;
  facing: 1 | -1;
  bob: number;
}

/** Woman with a yoke walks well -> church and back. */
export function womanWalk(now: number, periodMs = 9000): WomanWalk {
  const phase = ((((now % periodMs) + periodMs) % periodMs) / periodMs);
  const t = phase < 0.5 ? phase * 2 : 2 - phase * 2;
  const dir = VILLAGE_CHURCH_X >= VILLAGE_WELL_X ? 1 : -1;
  const facing: 1 | -1 = (phase < 0.5 ? dir : -dir) as 1 | -1;
  const xNorm = VILLAGE_WELL_X + (VILLAGE_CHURCH_X - VILLAGE_WELL_X) * t;
  const bob = Math.sin(now * 0.012);
  return { t, xNorm, facing, bob };
}

export interface SkaterPos {
  dx: number;
  dy: number;
  speed: number;
}

/** Child skater on the frozen pond, moving along an ellipse. */
export function skaterOnPond(index: number, now: number): SkaterPos {
  const speed = 0.00055 + (index % 3) * 0.00018;
  const angle = index * 2.1 + now * speed * (index % 2 === 0 ? 1 : -1);
  return {
    dx: Math.cos(angle) * 0.85,
    dy: Math.sin(angle) * 0.45,
    speed,
  };
}

export interface SmokePuff {
  rise: number;
  drift: number;
  alpha: number;
}

export function smokePuff(now: number, seed: number): SmokePuff {
  const period = 3200;
  const phase = ((((now + seed * 530) % period) + period) % period) / period;
  const drift = Math.max(-1, Math.min(1, Math.sin(phase * Math.PI * 2.4 + seed) * 0.6 + phase * 0.35));
  return { rise: phase, drift, alpha: Math.sin(phase * Math.PI) * 0.55 };
}

export function drawAuroraSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#020617');
  sky.addColorStop(0.35, '#06203a');
  sky.addColorStop(0.7, '#0d3b52');
  sky.addColorStop(1, '#2b6478');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 2);

  // stars
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = hash(i * 7.13) * w;
    const y = hash(i * 3.71 + 1) * horizonY * 0.82;
    const r = 0.4 + hash(i * 1.9 + 4) * 1.1;
    const tw = 0.4 + 0.55 * (0.5 + 0.5 * Math.sin(now * 0.0017 + i * 1.7));
    ctx.fillStyle = `rgba(226, 245, 255, ${tw})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // polar aurora curtains
  const palettes: Array<[string, string, string]> = [
    ['rgba(110, 245, 190, 0.5)', 'rgba(52, 211, 153, 0.22)', 'rgba(125, 211, 252, 0)'],
    ['rgba(134, 239, 172, 0.42)', 'rgba(56, 189, 248, 0.2)', 'rgba(167, 139, 250, 0)'],
    ['rgba(167, 243, 208, 0.36)', 'rgba(129, 140, 248, 0.18)', 'rgba(196, 181, 253, 0)'],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0; r < AURORA_RIBBON_COUNT; r++) {
    const pal = palettes[r % palettes.length];
    const steps = 28;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      const a = auroraPoint(r, t0, w, horizonY, now);
      const b = auroraPoint(r, t1, w, horizonY, now);
      const ax = a.x + parallax * (0.25 + r * 0.06);
      const bx = b.x + parallax * (0.25 + r * 0.06);
      const grad = ctx.createLinearGradient(0, a.y, 0, a.y + a.thickness);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(0.45, pal[1]);
      grad.addColorStop(1, pal[2]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ax, a.y);
      ctx.lineTo(bx, b.y);
      ctx.lineTo(bx, b.y + b.thickness);
      ctx.lineTo(ax, a.y + a.thickness);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // frosty horizon haze
  const haze = ctx.createLinearGradient(0, horizonY - 44, 0, horizonY + 2);
  haze.addColorStop(0, 'rgba(148, 220, 230, 0)');
  haze.addColorStop(1, 'rgba(148, 220, 230, 0.28)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 44, w, 46);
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
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.lineTo(x, baseY - h - r * 1.05);
  ctx.moveTo(x - r * 0.4, baseY - h - r * 0.68);
  ctx.lineTo(x + r * 0.4, baseY - h - r * 0.68);
  ctx.stroke();

  const grad = ctx.createLinearGradient(x - r, baseY - h, x + r, baseY);
  grad.addColorStop(0, light);
  grad.addColorStop(0.55, dark);
  grad.addColorStop(1, '#111827');
  ctx.beginPath();
  ctx.moveTo(x, baseY - h);
  ctx.bezierCurveTo(x + r * 0.5, baseY - h * 0.82, x + r * 1.06, baseY - h * 0.46, x + r, baseY - h * 0.13);
  ctx.quadraticCurveTo(x + r * 0.78, baseY, x, baseY);
  ctx.quadraticCurveTo(x - r * 0.78, baseY, x - r, baseY - h * 0.13);
  ctx.bezierCurveTo(x - r * 1.06, baseY - h * 0.46, x - r * 0.5, baseY - h * 0.82, x, baseY - h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
}

function drawHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  houseW: number,
  houseH: number,
  seed: number,
  now: number,
  chimney: boolean,
  garland = false,
): void {
  // warm light spill from the windows
  const winBlink = 0.78 + 0.22 * Math.sin(now * 0.003 + seed * 1.4);
  const glow = ctx.createRadialGradient(x, groundY - houseH * 0.45, 1, x, groundY - houseH * 0.45, houseW * 1.15);
  glow.addColorStop(0, `rgba(255, 196, 110, ${0.35 * winBlink})`);
  glow.addColorStop(1, 'rgba(255, 196, 110, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, groundY - houseH * 0.45, houseW * 1.15, 0, Math.PI * 2);
  ctx.fill();

  // log walls
  ctx.fillStyle = seed % 2 < 1 ? '#3b2a22' : '#2f2320';
  ctx.fillRect(x - houseW / 2, groundY - houseH, houseW, houseH);
  // snow drifts at the base
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(x, groundY, houseW * 0.62, houseH * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // snowy roof
  const roofPeak = groundY - houseH - houseH * 0.5;
  ctx.fillStyle = '#dbe8fb';
  ctx.beginPath();
  ctx.moveTo(x, roofPeak);
  ctx.lineTo(x + houseW * 0.68, groundY - houseH);
  ctx.lineTo(x - houseW * 0.68, groundY - houseH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(148, 176, 214, 0.45)';
  ctx.beginPath();
  ctx.moveTo(x, roofPeak);
  ctx.lineTo(x + houseW * 0.68, groundY - houseH);
  ctx.lineTo(x + houseW * 0.5, groundY - houseH);
  ctx.closePath();
  ctx.fill();

  // chimney with smoke
  if (chimney) {
    const chX = x + houseW * 0.26;
    const chBase = groundY - houseH * 0.86;
    const chTop = chBase - houseH * 0.52;
    ctx.fillStyle = '#4b3830';
    ctx.fillRect(chX - houseW * 0.06, chTop, houseW * 0.12, chBase - chTop);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(chX - houseW * 0.08, chTop - 1.4, houseW * 0.16, 2.2);
    for (let p = 0; p < 3; p++) {
      const puff = smokePuff(now, seed * 3.1 + p * 1.7);
      const px = chX + puff.drift * houseW * 0.55;
      const py = chTop - puff.rise * houseH * 1.5;
      ctx.fillStyle = `rgba(226, 232, 240, ${puff.alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, houseW * (0.09 + puff.rise * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // glowing windows
  ctx.fillStyle = `rgba(253, 211, 77, ${winBlink})`;
  const winW = Math.max(2.2, houseW * 0.2);
  const winH = Math.max(2.6, houseH * 0.26);
  const winY = groundY - houseH * 0.62;
  ctx.fillRect(x - houseW * 0.28, winY, winW, winH);
  if (houseW > 12) ctx.fillRect(x + houseW * 0.08, winY, winW, winH);
  ctx.strokeStyle = 'rgba(60, 35, 20, 0.7)';
  ctx.lineWidth = 0.7;
  ctx.strokeRect(x - houseW * 0.28, winY, winW, winH);

  // festive garland strung across the front wall under the roof
  if (garland) {
    const gx1 = x - houseW * 0.66;
    const gx2 = x + houseW * 0.66;
    const gy = groundY - houseH + houseH * 0.06;
    const sag = houseH * 0.32;
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = Math.max(0.8, houseW * 0.035);
    ctx.beginPath();
    ctx.moveTo(gx1, gy);
    ctx.quadraticCurveTo(x, gy + sag * 2, gx2, gy);
    ctx.stroke();
    const bulbCols = ['#fde68a', '#fca5a5', '#93c5fd', '#86efac', '#f0abfc'];
    const bulbs = 7;
    for (let b = 0; b < bulbs; b++) {
      const t = (b + 0.5) / bulbs;
      const bx = gx1 + (gx2 - gx1) * t;
      const by = gy + sag * 4 * t * (1 - t) + Math.max(1, houseH * 0.06);
      const flick = 0.65 + 0.35 * Math.sin(now * 0.005 + b * 1.6 + seed);
      const br = Math.max(1.1, houseW * 0.075);
      const glowR = br * 3.2;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, glowR);
      g.addColorStop(0, `rgba(255, 240, 180, ${0.55 * flick})`);
      g.addColorStop(1, 'rgba(255, 240, 180, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = bulbCols[b % bulbCols.length];
      ctx.globalAlpha = 0.65 + 0.35 * flick;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

/** Two houses in the village get festive garlands (mitten/hat decorations). */
export function garlandHouseIndexes(count: number): number[] {
  if (count <= 0) return [];
  const first = Math.min(1, count - 1);
  const second = count > 4 ? 4 : count - 1;
  if (second === first) return [first];
  return [first, second];
}

export function drawNorthernVillage(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  const u = horizonY / 180;

  // 1. Three snowy hills
  ctx.save();
  VILLAGE_HILLS.forEach((hill, i) => {
    const cx = w * hill.cx + parallax * (0.3 + i * 0.05);
    const halfW = w * hill.halfW;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, horizonY + 2);
    ctx.quadraticCurveTo(cx, horizonY - hill.h * 1.5, cx + halfW, horizonY + 2);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#152a3f' : '#1a3349';
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 228, 255, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.55, horizonY - hill.h * 0.7);
    ctx.quadraticCurveTo(cx, horizonY - hill.h * 1.52, cx + halfW * 0.55, horizonY - hill.h * 0.7);
    ctx.stroke();
  });
  ctx.restore();

  const shiftX = parallax * 0.35;
  const central = VILLAGE_HILLS[1];

  // 2. Frozen pond with kids skating (right lowland)
  const pondX = w * 0.74 + shiftX;
  const pondY = horizonY + 6 * u;
  const pondRx = w * 0.085;
  const pondRy = 8 * u;
  ctx.save();
  const ice = ctx.createLinearGradient(0, pondY - pondRy, 0, pondY + pondRy);
  ice.addColorStop(0, '#bfe3f7');
  ice.addColorStop(0.55, '#8fcbe8');
  ice.addColorStop(1, '#d9f0ff');
  ctx.fillStyle = ice;
  ctx.beginPath();
  ctx.ellipse(pondX, pondY, pondRx, pondRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // ice sheen
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(pondX - pondRx * 0.15, pondY - pondRy * 0.2, pondRx * 0.55, pondRy * 0.35, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  // kids skating
  const kidColors = ['#ef4444', '#f59e0b', '#38bdf8', '#a78bfa'];
  for (let i = 0; i < 4; i++) {
    const s = skaterOnPond(i, now);
    const kx = pondX + s.dx * pondRx * 0.72;
    const ky = pondY + s.dy * pondRy * 0.55;
    const lean = Math.cos(i * 2.1 + now * s.speed) * 0.25;
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(lean);
    ctx.fillStyle = kidColors[i];
    ctx.fillRect(-2.4 * u, -8 * u, 4.8 * u, 6 * u);
    ctx.fillStyle = '#f6c9a0';
    ctx.beginPath();
    ctx.arc(0, -9.5 * u, 2.4 * u, 0, Math.PI * 2);
    ctx.fill();
    // knitted hat with a bright pom-pom
    ctx.fillStyle = kidColors[i];
    ctx.beginPath();
    ctx.arc(0, -10.4 * u, 2.7 * u, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(0.5, 0.3 * u);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -13.6 * u, 1.05 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(0.4, 0.22 * u);
    ctx.stroke();
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-2.8 * u, -2 * u, 2 * u, 1.6 * u);
    ctx.fillRect(0.8 * u, -2 * u, 2 * u, 1.6 * u);
    ctx.restore();
    // skate trail
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(kx - 4 * u, ky + 1 * u);
    ctx.quadraticCurveTo(kx - 9 * u, ky + 1.5 * u, kx - 13 * u, ky - 0.5 * u);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Cozy houses following the terrain of all three hills
  const houses = villageHouses();
  const garlandHouses = new Set(garlandHouseIndexes(houses.length));
  houses.forEach((house, idx) => {
    const hill = VILLAGE_HILLS[house.hillIndex];
    const hxNorm = hill.cx + (house.t - 0.5) * 2 * hill.halfW;
    const x = w * hxNorm + shiftX;
    const y = hillSurfaceY(hill, hxNorm, w, horizonY);
    const tilt = Math.atan2(
      hillSurfaceY(hill, hxNorm - 0.02, w, horizonY) - hillSurfaceY(hill, hxNorm + 0.02, w, horizonY),
      w * 0.04,
    );
    ctx.save();
    ctx.translate(x, y + 1);
    ctx.rotate(tilt * 0.6);
    ctx.translate(-x, -(y + 1));
    drawHouse(
      ctx,
      x,
      y + 1,
      house.width * u * 1.15,
      house.height * u * 1.15,
      idx * 2.3 + 1,
      now,
      house.hasChimney,
      garlandHouses.has(idx),
    );
    ctx.restore();
  });

  // 4. Church with golden onion domes (маковки) on the central hill
  const churchNorm = VILLAGE_CHURCH_X;
  const churchX = w * churchNorm + shiftX;
  const churchY = hillSurfaceY(central, churchNorm, w, horizonY) + 2;
  ctx.save();
  // warm glow around the church
  const chGlow = ctx.createRadialGradient(churchX, churchY - 14 * u, 2, churchX, churchY - 14 * u, 40 * u);
  chGlow.addColorStop(0, 'rgba(255, 214, 140, 0.3)');
  chGlow.addColorStop(1, 'rgba(255, 214, 140, 0)');
  ctx.fillStyle = chGlow;
  ctx.beginPath();
  ctx.arc(churchX, churchY - 14 * u, 40 * u, 0, Math.PI * 2);
  ctx.fill();
  // white walls
  ctx.fillStyle = '#e7eefb';
  ctx.fillRect(churchX - 12 * u, churchY - 22 * u, 24 * u, 22 * u);
  ctx.fillStyle = '#cbd8ee';
  ctx.fillRect(churchX - 12 * u, churchY - 22 * u, 24 * u, 2.5 * u);
  // bell tower
  ctx.fillStyle = '#eef3fd';
  ctx.fillRect(churchX - 4 * u, churchY - 34 * u, 8 * u, 12 * u);
  // arched glowing windows
  ctx.fillStyle = 'rgba(253, 211, 77, 0.9)';
  for (const wx of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(churchX + wx * u - 1.6 * u, churchY - 15 * u, 3.2 * u, 7 * u, 1.6 * u)
      : ctx.rect(churchX + wx * u - 1.6 * u, churchY - 15 * u, 3.2 * u, 7 * u);
    ctx.fill();
  }
  // snow roof
  ctx.fillStyle = '#dfe8fb';
  ctx.beginPath();
  ctx.moveTo(churchX, churchY - 40 * u);
  ctx.lineTo(churchX + 6 * u, churchY - 34 * u);
  ctx.lineTo(churchX - 6 * u, churchY - 34 * u);
  ctx.closePath();
  ctx.fill();
  // golden маковки
  const goldLight = '#fde68a';
  const goldDark = '#d97706';
  drawOnionDome(ctx, churchX, churchY - 22 * u, 5.2 * u, 10 * u, goldLight, goldDark);
  drawOnionDome(ctx, churchX - 9.5 * u, churchY - 20 * u, 3.6 * u, 7 * u, goldLight, goldDark);
  drawOnionDome(ctx, churchX + 9.5 * u, churchY - 20 * u, 3.6 * u, 7 * u, goldLight, goldDark);
  drawOnionDome(ctx, churchX, churchY - 33 * u, 2.8 * u, 5.6 * u, goldLight, goldDark);
  ctx.restore();

  // 5. Village well (wooden frame with snow cap and bucket)
  const wellNorm = VILLAGE_WELL_X;
  const wellX = w * wellNorm + shiftX;
  const wellY = hillSurfaceY(central, wellNorm, w, horizonY) + 2;
  ctx.save();
  ctx.fillStyle = '#3f2f28';
  ctx.fillRect(wellX - 5 * u, wellY - 7 * u, 2 * u, 7 * u);
  ctx.fillRect(wellX + 3 * u, wellY - 7 * u, 2 * u, 7 * u);
  ctx.fillStyle = '#5b4338';
  ctx.fillRect(wellX - 6.5 * u, wellY - 9 * u, 13 * u, 2 * u);
  ctx.fillStyle = '#dfe8fb';
  ctx.beginPath();
  ctx.moveTo(wellX, wellY - 14 * u);
  ctx.lineTo(wellX + 8 * u, wellY - 9 * u);
  ctx.lineTo(wellX - 8 * u, wellY - 9 * u);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(253, 211, 77, 0.85)';
  ctx.beginPath();
  ctx.arc(wellX, wellY - 5.5 * u, 1.3 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 6. Woman carrying buckets on a yoke between the well and the church
  const walk = womanWalk(now);
  const wx = w * walk.xNorm + shiftX;
  const wy =
    hillSurfaceY(central, walk.xNorm, w, horizonY) +
    2 +
    Math.abs(walk.bob) * 0.8 * u;
  ctx.save();
  ctx.translate(wx, wy);
  // long winter coat / sarafan
  ctx.fillStyle = '#7f1d3a';
  ctx.beginPath();
  ctx.moveTo(-3.4 * u, 0);
  ctx.lineTo(-2.2 * u, -10 * u);
  ctx.lineTo(2.2 * u, -10 * u);
  ctx.lineTo(3.4 * u, 0);
  ctx.closePath();
  ctx.fill();
  // fur hem
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-3.4 * u, -1.6 * u, 6.8 * u, 1.6 * u);
  // head and warm shawl
  ctx.fillStyle = '#f6c9a0';
  ctx.beginPath();
  ctx.arc(0, -12 * u, 2.2 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(0, -13 * u, 2.6 * u, Math.PI, Math.PI * 2);
  ctx.fill();
  // yoke across the shoulders
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(1, 1.4 * u);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9 * u, -10.5 * u + walk.bob * 0.8 * u);
  ctx.quadraticCurveTo(0, -12.5 * u, 9 * u, -10.5 * u - walk.bob * 0.8 * u);
  ctx.stroke();
  // two buckets hanging from the yoke
  for (const side of [-1, 1] as const) {
    const bx = side * 8.6 * u;
    const by = -6.4 * u + side * walk.bob * 0.6 * u;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bx, -10.5 * u);
    ctx.lineTo(bx, by - 3 * u);
    ctx.stroke();
    ctx.fillStyle = side === 1 ? '#64748b' : '#475569';
    ctx.beginPath();
    ctx.moveTo(bx - 2.4 * u, by - 3 * u);
    ctx.lineTo(bx + 2.4 * u, by - 3 * u);
    ctx.lineTo(bx + 1.8 * u, by + 2.6 * u);
    ctx.lineTo(bx - 1.8 * u, by + 2.6 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.ellipse(bx, by - 3 * u, 2.2 * u, 0.7 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
