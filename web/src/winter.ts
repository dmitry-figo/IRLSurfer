/**
 * Christmas skin backdrop: winter night sky, moon, snowy hills,
 * distant Christmas town, snow-covered three-lane track, snowy forests,
 * glowing lanterns and falling snow. Pure canvas drawing, no DOM.
 */

export interface TrackProjection {
  x(lane: number, z: number, w: number, vanishX: number): number;
  y(z: number, h: number, horizonY: number): number;
  /** Perspective size scale for objects at track depth z (defaults to z). */
  scale?(z: number): number;
}

export const TRACK_DEPTH_POWER = 1.85;
export const TRACK_TOP_HALF_WIDTH = 0.045;
export const TRACK_BOTTOM_HALF_WIDTH = 0.42;

/**
 * Screen-space depth fraction t = (screenY - horizon) / (h - horizon).
 * Both the screen Y and the lane width depend on this single parameter, so a
 * point moving straight down its lane keeps a straight screen trajectory and
 * grows exactly as its lane widens.
 */
export function trackDepth(z: number): number {
  return Math.pow(Math.max(0, z), TRACK_DEPTH_POWER);
}

export function trackProjectY(z: number, h: number, horizonY: number): number {
  return horizonY + (h - horizonY) * trackDepth(z);
}

/** Lane width at depth z relative to the full near-field lane width. */
export function trackScale(z: number): number {
  const t = trackDepth(z);
  return (
    (TRACK_TOP_HALF_WIDTH +
      (TRACK_BOTTOM_HALF_WIDTH - TRACK_TOP_HALF_WIDTH) * t) /
    TRACK_BOTTOM_HALF_WIDTH
  );
}

export function trackProjectX(
  lane: number,
  z: number,
  w: number,
  vanishX: number,
): number {
  const bottomTrackHalfWidth = w * TRACK_BOTTOM_HALF_WIDTH;
  const topTrackHalfWidth = w * TRACK_TOP_HALF_WIDTH;
  const t = trackDepth(z);
  const trackHalfWidth =
    topTrackHalfWidth + (bottomTrackHalfWidth - topTrackHalfWidth) * t;
  const laneWidth = (trackHalfWidth * 2) / 3;
  return vanishX + lane * laneWidth;
}

/** Perspective size scale at depth z; falls back to z for minimal projections. */
export function depthScale(proj: TrackProjection, z: number): number {
  return proj.scale ? proj.scale(z) : z;
}

/** Lateral offset (px from the track edge) of the forest rows. */
export function treeLateralOffset(z: number, w: number, far = false): number {
  return far ? w * 0.15 * z + 44 * z + 22 : w * 0.05 * z + 20 * z + 10;
}

export function treeSize(z: number, far = false): number {
  return far ? 22 + 94 * z : 26 + 118 * z;
}

/** Marsh reeds: smaller than every tree and set well outside the tree rows. */
export function reedLateralOffset(z: number, w: number): number {
  return w * 0.3 * z + 96 * z + 78;
}

export function reedSize(z: number): number {
  return 8 + 42 * z;
}

/** Snowdrifts: parked beyond the reeds on the free space near the frame edges. */
export function moundLateralOffset(z: number, w: number): number {
  return reedLateralOffset(z, w) + w * 0.12 * z + 40 * z + 26;
}

/** Slow, calm reed sway (radians per millisecond): no flicker or jitter. */
export const REED_SWAY_SPEED = 0.00055;

export const SNOWFLAKE_COUNT = 70;

export interface Snowflake {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

function hash(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Deterministic drifting snowflake position (pure, unit-tested). */
export function snowflake(index: number, w: number, h: number, now: number): Snowflake {
  const s1 = hash(index * 1.31 + 0.17);
  const s2 = hash(index * 2.17 + 3.71);
  const s3 = hash(index * 3.53 + 9.13);
  const r = 0.8 + s3 * 2.4;
  const fall = 22 + s3 * 38;
  const drift = (s2 - 0.5) * 16;
  const sway = Math.sin(now * 0.0011 * (0.6 + s1) + index) * 14;
  const spanY = h + 20;
  const y = (((s1 * spanY + now * 0.001 * fall) % spanY) + spanY) % spanY - 10;
  const x = (((s2 * w + now * 0.001 * drift + sway) % w) + w) % w;
  const alpha = 0.35 + s3 * 0.55;
  return { x, y, r, alpha };
}

export function drawSnowfall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  now: number,
): void {
  ctx.save();
  for (let i = 0; i < SNOWFLAKE_COUNT; i++) {
    const f = snowflake(i, w, h, now);
    ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points = 5,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Snow-capped spruce tree, baseY is the ground contact point. */
export function drawPine(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  height: number,
  snow = 1,
): void {
  const trunkH = Math.max(1, height * 0.12);
  const treeH = height - trunkH;
  ctx.fillStyle = '#3b2a1a';
  ctx.fillRect(x - Math.max(1, height * 0.035), baseY - trunkH, Math.max(2, height * 0.07), trunkH);

  const topY = baseY - trunkH - treeH;
  const tierH = treeH * 0.5;
  const maxHalf = height * 0.4;
  for (let t = 0; t < 3; t++) {
    const apexY = topY + t * tierH * 0.58;
    const yBase = apexY + tierH;
    const halfW = maxHalf * (0.5 + t * 0.33);
    ctx.fillStyle = t % 2 === 0 ? '#14523a' : '#0f4030';
    ctx.beginPath();
    ctx.moveTo(x, apexY);
    ctx.lineTo(x + halfW, yBase);
    ctx.lineTo(x - halfW, yBase);
    ctx.closePath();
    ctx.fill();

    if (snow > 0) {
      const capH = (yBase - apexY) * 0.5;
      ctx.fillStyle = `rgba(240, 247, 255, ${0.88 * snow})`;
      ctx.beginPath();
      ctx.moveTo(x, apexY);
      ctx.lineTo(x + halfW * 0.5, apexY + capH);
      ctx.lineTo(x + halfW * 0.28, apexY + capH * 0.8);
      ctx.lineTo(x, apexY + capH);
      ctx.lineTo(x - halfW * 0.28, apexY + capH * 0.8);
      ctx.lineTo(x - halfW * 0.5, apexY + capH);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawWinterSky(
  ctx: CanvasRenderingContext2D,
  w: number,
  horizonY: number,
  now: number,
  parallax: number,
): void {
  // 1. Deep winter night gradient with a warm town glow near the horizon
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, '#050a1c');
  sky.addColorStop(0.35, '#111a3d');
  sky.addColorStop(0.68, '#2a2a5c');
  sky.addColorStop(0.88, '#5b3a72');
  sky.addColorStop(1, '#a05c78');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY + 2);

  // 2. Twinkling stars
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const x = hash(i * 7.13) * w;
    const y = hash(i * 3.71 + 1) * horizonY * 0.78;
    const r = 0.5 + hash(i * 1.9 + 4) * 1.1;
    const twinkle = 0.45 + 0.5 * (0.5 + 0.5 * Math.sin(now * 0.0016 + i * 1.7));
    ctx.fillStyle = `rgba(255, 255, 255, ${twinkle})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 3. Full moon with halo
  const moonX = w * 0.76 + parallax * 0.05;
  const moonY = horizonY * 0.36;
  ctx.save();
  const halo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, 62);
  halo.addColorStop(0, 'rgba(226, 232, 240, 0.4)');
  halo.addColorStop(0.5, 'rgba(191, 219, 254, 0.14)');
  halo.addColorStop(1, 'rgba(191, 219, 254, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
  for (const [cx, cy, cr] of [
    [-5, -4, 3.4],
    [5, 3, 2.6],
    [-2, 7, 2.0],
  ] as const) {
    ctx.beginPath();
    ctx.arc(moonX + cx, moonY + cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Distant snowy hills (two parallax layers)
  const hills: Array<{ color: string; edge: string; base: number; amp: number; par: number; seed: number }> = [
    { color: '#1b2246', edge: '#8ea4d2', base: 30, amp: 22, par: 0.45, seed: 0.4 },
    { color: '#242c58', edge: '#7d92c4', base: 14, amp: 14, par: 0.8, seed: 2.2 },
  ];
  for (const layer of hills) {
    const pts: Array<[number, number]> = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const x = -40 + (i / steps) * (w + 80) + parallax * layer.par;
      const y = horizonY - layer.base - hash(i * 5.3 + layer.seed) * layer.amp;
      pts.push([x, y]);
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], horizonY);
    ctx.lineTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const mx = (prev[0] + cur[0]) / 2;
      const my = (prev[1] + cur[1]) / 2;
      ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    ctx.lineTo(pts[pts.length - 1][0], horizonY);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
    ctx.strokeStyle = layer.edge;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 5. Distant snowy spruce treeline left and right of the town
  const townCx = w * 0.5 + parallax * 0.4;
  ctx.save();
  for (let i = 0; i < 42; i++) {
    const x = -30 + (i / 42) * (w + 60) + parallax * 0.9;
    if (Math.abs(x - townCx) < 138) continue;
    const hgt = 11 + hash(i * 4.3) * 13;
    drawPine(ctx, x, horizonY + 2, hgt, 0.8);
  }
  ctx.restore();

  // 6. Christmas town on the horizon: warm glow, houses with snowy roofs, church
  ctx.save();
  const townGlow = ctx.createRadialGradient(townCx, horizonY - 4, 2, townCx, horizonY - 4, 100);
  townGlow.addColorStop(0, 'rgba(253, 186, 116, 0.32)');
  townGlow.addColorStop(1, 'rgba(253, 186, 116, 0)');
  ctx.fillStyle = townGlow;
  ctx.beginPath();
  ctx.arc(townCx, horizonY - 4, 100, 0, Math.PI * 2);
  ctx.fill();

  // ground strip of the town
  ctx.fillStyle = '#1a2145';
  ctx.fillRect(townCx - 150, horizonY - 2, 300, 6);

  const baseY = horizonY;
  // church tower slightly left of the centre
  const chX = townCx - 34;
  ctx.fillStyle = '#141a38';
  ctx.fillRect(chX - 6, baseY - 30, 12, 30);
  ctx.fillStyle = '#dfe8fb';
  ctx.beginPath();
  ctx.moveTo(chX, baseY - 48);
  ctx.lineTo(chX + 7, baseY - 30);
  ctx.lineTo(chX - 7, baseY - 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  drawStar(ctx, chX, baseY - 51, 3.6, 1.5, 4);
  ctx.fill();
  ctx.fillStyle = '#fcd34d';
  ctx.fillRect(chX - 2, baseY - 24, 4, 5);

  for (let i = 0; i < 12; i++) {
    const off = (i - 5.5) * 15 + hash(i * 2.3) * 5;
    const hx = townCx + off;
    if (Math.abs(hx - chX) < 10) continue;
    const houseW = 13 + hash(i * 3.1) * 7;
    const houseH = 9 + hash(i * 5.7) * 8;
    ctx.fillStyle = i % 3 === 0 ? '#1d2547' : '#141a38';
    ctx.fillRect(hx - houseW / 2, baseY - houseH, houseW, houseH);
    // snowy roof
    ctx.fillStyle = '#dfe8fb';
    ctx.beginPath();
    ctx.moveTo(hx, baseY - houseH - 5.5);
    ctx.lineTo(hx + houseW * 0.62, baseY - houseH);
    ctx.lineTo(hx - houseW * 0.62, baseY - houseH);
    ctx.closePath();
    ctx.fill();
    // glowing windows
    const blink = 0.75 + 0.25 * Math.sin(now * 0.003 + i * 1.3);
    ctx.fillStyle = `rgba(253, 211, 77, ${blink})`;
    const winY = baseY - houseH + houseH * 0.35;
    ctx.fillRect(hx - houseW * 0.3, winY, 3, 3.2);
    if (houseW > 15) ctx.fillRect(hx + houseW * 0.1, winY, 3, 3.2);
    // tiny Christmas tree beside some houses
    if (i % 4 === 1) drawPine(ctx, hx + houseW * 0.62, baseY + 1, 8 + hash(i) * 4, 0.9);
  }
  ctx.restore();

  // 7. Snowy horizon glow line
  ctx.save();
  const horizonGlow = ctx.createLinearGradient(0, horizonY - 1, 0, horizonY + 6);
  horizonGlow.addColorStop(0, 'rgba(226, 232, 240, 0.55)');
  horizonGlow.addColorStop(1, 'rgba(226, 232, 240, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, horizonY - 1, w, 7);
  ctx.restore();
}

export function drawWinterTrack(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  trackOffset: number,
  proj: TrackProjection,
  lanterns = true,
): void {
  // 1. Moonlit snow-covered meadow base
  const ground = ctx.createLinearGradient(0, horizonY, 0, h);
  ground.addColorStop(0, '#a8bcdf');
  ground.addColorStop(0.35, '#c9d9f2');
  ground.addColorStop(0.7, '#e6f0ff');
  ground.addColorStop(1, '#f7fbff');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 2. Rolling snowdrifts in the side meadows
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const zNorm = ((i + trackOffset) % 7) / 7;
    const z = 0.08 + zNorm * 0.86;
    const baseY = proj.y(z, h, horizonY);
    for (const side of [-1, 1] as const) {
      const cx = proj.x(side * 2.5, z, w, vanishX);
      const rx = w * 0.15 * z + 14;
      const ry = 4 + 11 * z;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(140, 166, 206, 0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + ry * 0.6, rx * 0.9, ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Packed-snow three-lane track
  const leftTop = proj.x(-1.5, 0, w, vanishX);
  const leftBottom = proj.x(-1.5, 1, w, vanishX);
  const rightTop = proj.x(1.5, 0, w, vanishX);
  const rightBottom = proj.x(1.5, 1, w, vanishX);

  const trackGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  trackGrad.addColorStop(0, '#dbe7f9');
  trackGrad.addColorStop(0.5, '#eef5ff');
  trackGrad.addColorStop(1, '#ffffff');
  ctx.beginPath();
  ctx.moveTo(leftTop, horizonY);
  ctx.lineTo(rightTop, horizonY);
  ctx.lineTo(rightBottom, h);
  ctx.lineTo(leftBottom, h);
  ctx.closePath();
  ctx.fillStyle = trackGrad;
  ctx.fill();

  // 4. Groomed corduroy snow lines scrolling towards the player
  ctx.save();
  const grooves = 14;
  for (let i = 0; i < grooves; i++) {
    const zNorm = ((i + trackOffset) % grooves) / grooves;
    const z = 0.05 + zNorm * 0.93;
    const y = proj.y(z, h, horizonY);
    const xl = proj.x(-1.5, z, w, vanishX);
    const xr = proj.x(1.5, z, w, vanishX);
    ctx.strokeStyle = `rgba(150, 176, 214, ${0.22 + 0.25 * zNorm})`;
    ctx.lineWidth = Math.max(0.6, 2.4 * z);
    ctx.beginPath();
    ctx.moveTo(xl, y);
    ctx.lineTo(xr, y);
    ctx.stroke();
  }
  ctx.restore();

  // 5. Soft dashed lane dividers
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 150, 196, 0.5)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([10, 16]);
  for (const laneDiv of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(proj.x(laneDiv, 0, w, vanishX), horizonY);
    ctx.lineTo(proj.x(laneDiv, 1, w, vanishX), h);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 6. Snowy track curbs / snowbank ridges
  for (const laneDiv of [-1.5, 1.5]) {
    const topX = proj.x(laneDiv, 0, w, vanishX);
    const bottomX = proj.x(laneDiv, 1, w, vanishX);
    ctx.save();
    ctx.strokeStyle = '#c3d4ee';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(bottomX, h);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(bottomX, h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(126, 152, 196, 0.7)';
    ctx.lineWidth = 1.2;
    const inset = laneDiv < 0 ? 4.5 : -4.5;
    ctx.beginPath();
    ctx.moveTo(topX + inset * 0.4, horizonY);
    ctx.lineTo(bottomX + inset, h);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Snowy forests along both sides (sorted far -> near)
  const trees: Array<{ x: number; y: number; size: number }> = [];
  const rows = 8;
  for (let i = 0; i < rows; i++) {
    const zNorm = ((i + trackOffset) % rows) / rows;
    const z = 0.06 + zNorm * 0.9;
    const groundY = proj.y(z, h, horizonY);
    for (const side of [-1, 1] as const) {
      const bx = proj.x(side * 1.5, z, w, vanishX);
      const nearX = bx + side * treeLateralOffset(z, w, false);
      if (nearX > -60 && nearX < w + 60) {
        trees.push({ x: nearX, y: groundY + 2, size: treeSize(z, false) });
      }
      if (z > 0.18) {
        const farX = bx + side * treeLateralOffset(z, w, true);
        if (farX > -60 && farX < w + 60) {
          trees.push({ x: farX, y: groundY + 4, size: treeSize(z, true) });
        }
      }
    }
  }
  trees.sort((a, b) => a.size - b.size);

  for (const tree of trees) {
    // snow mound under the tree
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(tree.x, tree.y, tree.size * 0.3, tree.size * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPine(ctx, tree.x, tree.y, tree.size, 1);
  }

  // 8. Warm glowing lantern posts flanking the track (optional per skin)
  if (!lanterns) return;
  const lamps: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < 4; i++) {
    const zNorm = ((i + trackOffset * 1.35) % 4) / 4;
    const z = 0.12 + zNorm * 0.82;
    const groundY = proj.y(z, h, horizonY);
    for (const side of [-1, 1] as const) {
      lamps.push({
        x: proj.x(side * 1.62, z, w, vanishX),
        y: groundY,
        z,
      });
    }
  }
  lamps.sort((a, b) => a.z - b.z);
  for (const lamp of lamps) {
    const poleH = 18 + 62 * lamp.z;
    const lw = Math.max(1.4, 4 * lamp.z);
    const topX = lamp.x;
    const topY = lamp.y - poleH;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y);
    ctx.lineTo(topX, topY);
    ctx.stroke();

    // warm halo
    const haloR = 8 + 26 * lamp.z;
    const flicker = 0.86 + 0.14 * Math.sin(now * 0.004 + lamp.x);
    const halo = ctx.createRadialGradient(topX, topY - 3 * lamp.z, 0, topX, topY - 3 * lamp.z, haloR);
    halo.addColorStop(0, `rgba(255, 205, 100, ${0.5 * flicker})`);
    halo.addColorStop(0.5, `rgba(253, 186, 116, ${0.2 * flicker})`);
    halo.addColorStop(1, 'rgba(253, 186, 116, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(topX, topY - 3 * lamp.z, haloR, 0, Math.PI * 2);
    ctx.fill();

    // lantern body with snow cap
    const lampR = 2 + 3.2 * lamp.z;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(topX - lampR, topY - lampR * 2.4, lampR * 2, lampR * 2.6, 1)
      : ctx.rect(topX - lampR, topY - lampR * 2.4, lampR * 2, lampR * 2.6);
    ctx.fill();
    ctx.fillStyle = `rgba(254, 230, 138, ${flicker})`;
    ctx.beginPath();
    ctx.arc(topX, topY - lampR * 1.1, lampR * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(topX, topY - lampR * 2.5, lampR * 1.05, lampR * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
