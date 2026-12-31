/**
 * Winter snowman skin actors: snowman surfer (scarf, compact black
 * Miami-style sunglasses, small white knitted SPORT "петушок" pilotka with
 * blue edging and a blue pom-pom, snowboard), snow-covered boulders to jump,
 * low semicircular ice-brick duck gates, wind-bent pines to dodge, mitten /
 * pom-pom beanie / sock collectibles and the sparkling snow wilderness —
 * snowdrifts near the frame edges and marsh cattails.
 */

import {
  REED_SWAY_SPEED,
  TrackProjection,
  depthScale,
  drawPine,
  moundLateralOffset,
  reedLateralOffset,
  reedSize,
} from './winter';
import { WinterCoin, WinterObstacle, WinterPlayer, roundedRect } from './winterActors';
import { OBSTACLE_SIGN_KEYS, drawObstacleSign, type ObstacleSignKind } from './obstacleSigns';
import { t } from './i18n';

export const COLLECTIBLE_KINDS = ['mitten', 'hat', 'sock'] as const;
export type SnowmanCollectibleKind = (typeof COLLECTIBLE_KINDS)[number];

/** Cycles the snowman's collectible: mitten -> pom-pom beanie -> sock. */
export function collectibleKind(id: number): SnowmanCollectibleKind {
  const i = ((id % COLLECTIBLE_KINDS.length) + COLLECTIBLE_KINDS.length) % COLLECTIBLE_KINDS.length;
  return COLLECTIBLE_KINDS[i];
}

/** Collectible size at depth scale sz (big, easy to read on the snow). */
export function collectibleRadius(sz: number): number {
  return Math.max(6, 21 * sz);
}

export type SnowWildKind = 'mound' | 'cattail' | 'empty';

const WILD_CYCLE: readonly SnowWildKind[] = ['mound', 'cattail', 'empty', 'cattail'];

/** Deterministic wild slot kind: snowdrifts stay rare (1 of 4 slots). */
export function snowWildKind(row: number, side: number): SnowWildKind {
  const n = WILD_CYCLE.length;
  const i = ((row * 2 + (side > 0 ? 1 : 0)) % n + n) % n;
  return WILD_CYCLE[i];
}

export function drawSnowWilds(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  trackOffset: number,
  proj: TrackProjection,
): void {
  const rows = 6;
  const mounds: Array<{ x: number; y: number; rx: number; ry: number; seed: number }> = [];
  const reeds: Array<{ x: number; y: number; size: number; seed: number }> = [];

  for (let i = 0; i < rows; i++) {
    const zNorm = ((i + trackOffset) % rows) / rows;
    const z = 0.06 + zNorm * 0.9;
    const groundY = proj.y(z, h, horizonY);
    for (const side of [-1, 1] as const) {
      const bx = proj.x(side * 1.5, z, w, vanishX);
      const kind = snowWildKind(i, side);
      if (kind === 'mound') {
        // Snowdrifts: pushed past the reeds to the free space near the frame edges.
        const mx = bx + side * moundLateralOffset(z, w);
        if (mx > -80 && mx < w + 80) {
          mounds.push({ x: mx, y: groundY + 4, rx: 24 + 130 * z, ry: 7 + 34 * z, seed: i * 2.7 + side });
        }
      } else if (kind === 'cattail') {
        // Marsh cattails: set well outside the forest rows and smaller than any tree.
        const reedX = bx + side * reedLateralOffset(z, w);
        if (reedX > -80 && reedX < w + 80) {
          reeds.push({
            x: reedX,
            y: groundY + 3,
            size: reedSize(z),
            seed: i * 3.1 + side * 1.7,
          });
        }
      }
    }
  }

  mounds.sort((a, b) => a.y - b.y);
  for (const m of mounds) {
    const grad = ctx.createLinearGradient(0, m.y - m.ry, 0, m.y + m.ry);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#dbe9fb');
    grad.addColorStop(1, '#9fb9dc');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(m.x, m.y, m.rx, m.ry, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(m.x + m.rx, m.y + m.ry * 0.35);
    ctx.ellipse(m.x, m.y + m.ry * 0.35, m.rx, m.ry * 0.5, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    // sparkling snow glints
    for (let s = 0; s < 4; s++) {
      const gx = m.x + (Math.sin(m.seed * 1.3 + s * 2.1) * m.rx) * 0.62;
      const gy = m.y - Math.abs(Math.cos(m.seed + s * 1.7)) * m.ry * 0.55;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.002 + s * 1.9 + m.seed));
      ctx.fillStyle = `rgba(255, 255, 255, ${tw})`;
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(0.8, m.rx * 0.022), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(226, 245, 255, ${tw * 0.7})`;
      ctx.lineWidth = 0.7;
      const cross = Math.max(1.6, m.rx * 0.05);
      ctx.beginPath();
      ctx.moveTo(gx - cross, gy);
      ctx.lineTo(gx + cross, gy);
      ctx.moveTo(gx, gy - cross);
      ctx.lineTo(gx, gy + cross);
      ctx.stroke();
    }
  }

  reeds.sort((a, b) => a.y - b.y);
  for (const reed of reeds) {
    const stems = 4;
    for (let s = 0; s < stems; s++) {
      const spread = (s - (stems - 1) / 2) * reed.size * 0.13;
      const sway = Math.sin(now * REED_SWAY_SPEED + s * 0.9 + reed.seed) * reed.size * 0.06;
      const tipX = reed.x + spread + sway;
      const tipY = reed.y - reed.size * (0.8 + (s % 2) * 0.18);
      ctx.strokeStyle = s % 2 === 0 ? '#8a6b3f' : '#73552f';
      ctx.lineWidth = Math.max(0.8, reed.size * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(reed.x + spread * 0.4, reed.y);
      ctx.quadraticCurveTo(reed.x + spread * 0.9, reed.y - reed.size * 0.45, tipX, tipY);
      ctx.stroke();
      // cattail head (рогоз)
      ctx.fillStyle = '#5b3a1e';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, Math.max(1, reed.size * 0.05), Math.max(2, reed.size * 0.15), 0, 0, Math.PI * 2);
      ctx.fill();
      // snow cap
      ctx.fillStyle = 'rgba(248, 250, 255, 0.9)';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY - reed.size * 0.13, Math.max(0.9, reed.size * 0.045), Math.max(1, reed.size * 0.05), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Standing snowman height above the ground line, px (13 px offset + head crown). */
export const SNOWMAN_STANDING_TOP = 72.5;

/** Ducked snowman height above the ground line, px (0.62 vertical duck scale). */
export const SNOWMAN_DUCKED_TOP = 58.4;

/** Height of the ice-brick pillars (springline) at depth scale z. */
export function iceArchPillarHeight(z: number): number {
  return Math.max(12, 16 * z);
}

/** Thickness of the arch band / brick columns. */
export function iceArchRing(z: number): number {
  return Math.max(4.5, 11 * z);
}

/** Number of brick courses in each pillar. */
export function iceBrickRows(z: number): number {
  return Math.max(4, Math.round(6 * z));
}

/** Semicircular vault radius spanning two pillars halfWidth apart. */
export function iceArchVaultRadius(halfWidth: number): number {
  return halfWidth;
}

/** Full gate height: brick pillars plus the semicircular vault above them. */
export function iceArchTotalHeight(z: number, halfWidth: number): number {
  return iceArchPillarHeight(z) + iceArchVaultRadius(halfWidth);
}

/** Half-span of the gate in px: follows the lane width but is capped. */
export function iceArchHalfSpan(width: number): number {
  return Math.min(width * 0.42, 62);
}

/** Clear inner height under the vault, px (tuned to just block a standing snowman). */
export function iceArchClearance(z: number, width: number): number {
  const halfW = iceArchHalfSpan(width);
  return iceArchPillarHeight(z) + Math.max(2, iceArchVaultRadius(halfW) - iceArchRing(z));
}

// Duck gate: two tall ice-brick pillars carrying a semicircular arch of ice
// bricks (same silhouette as the Christmas garland arch), snow on top.
function drawIceArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  width: number,
  z: number,
  now: number,
  id: number,
): void {
  const pillarH = iceArchPillarHeight(z);
  const ring = iceArchRing(z);
  const halfW = iceArchHalfSpan(width);
  const beamY = groundY - pillarH;
  const radius = iceArchVaultRadius(halfW);
  const outerR = radius + ring * 0.5;
  const innerR = Math.max(2, radius - ring * 0.5);
  const glint = 0.5 + 0.5 * Math.sin(now * 0.0022 + id);

  const iceGrad = (x0: number, y0: number, x1: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#f0f9ff');
    g.addColorStop(0.45, '#a5e0fb');
    g.addColorStop(1, '#4fb3e8');
    return g;
  };
  const tones = [
    'rgba(255, 255, 255, 0.55)',
    'rgba(186, 230, 253, 0.5)',
    'rgba(125, 211, 252, 0.45)',
    'rgba(224, 242, 254, 0.65)',
  ];

  // translucent frosty opening under the vault
  const mist = ctx.createLinearGradient(0, beamY - radius, 0, groundY);
  mist.addColorStop(0, 'rgba(224, 242, 254, 0.5)');
  mist.addColorStop(1, 'rgba(125, 211, 252, 0.14)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.moveTo(cx - innerR, groundY);
  ctx.lineTo(cx - innerR, beamY);
  ctx.arc(cx, beamY, innerR, Math.PI, Math.PI * 2);
  ctx.lineTo(cx + innerR, groundY);
  ctx.closePath();
  ctx.fill();

  // two brick pillars with staggered courses
  const pw = ring;
  const rowH = pillarH / iceBrickRows(z);
  for (const side of [-1, 1] as const) {
    const px = cx + side * halfW - pw / 2;
    const top = beamY;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, top, pw, pillarH);
    ctx.clip();
    ctx.fillStyle = iceGrad(px, top, px + pw, groundY);
    ctx.fillRect(px, top, pw, pillarH);
    ctx.lineWidth = Math.max(0.6, 1 * z);
    for (let r = 0; r < iceBrickRows(z); r++) {
      const by = top + r * rowH;
      ctx.fillStyle = tones[(r * 3 + (side > 0 ? 1 : 0) + id) % tones.length];
      roundedRect(ctx, px + 0.5, by + 0.5, pw - 1, rowH - 1, Math.max(0.6, 1.2 * z));
      ctx.fill();
      ctx.strokeStyle = 'rgba(3, 105, 161, 0.45)';
      ctx.beginPath();
      ctx.moveTo(px, by);
      ctx.lineTo(px + pw, by);
      ctx.stroke();
      // staggered vertical joint, alternating left/right half of the block
      const jx = px + (r % 2 === 0 ? pw * 0.34 : pw * 0.66);
      ctx.beginPath();
      ctx.moveTo(jx, by);
      ctx.lineTo(jx, by + rowH);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = Math.max(1.1, 1.6 * z);
    ctx.strokeRect(px, top, pw, pillarH);
  }

  // semicircular vault built of wedge-shaped ice bricks
  ctx.beginPath();
  ctx.arc(cx, beamY, outerR, Math.PI, Math.PI * 2);
  ctx.arc(cx, beamY, innerR, Math.PI * 2, Math.PI, true);
  ctx.closePath();
  ctx.fillStyle = iceGrad(cx - outerR, beamY - outerR, cx + outerR, beamY);
  ctx.fill();
  const bricks = Math.max(6, Math.round((Math.PI * radius) / Math.max(5, pw)));
  ctx.lineWidth = Math.max(0.6, 1 * z);
  for (let i = 0; i < bricks; i++) {
    const a0 = Math.PI + (Math.PI * i) / bricks;
    const a1 = Math.PI + (Math.PI * (i + 1)) / bricks;
    // alternate brick ice tone inside the wedge
    ctx.fillStyle = tones[(i * 2 + id) % tones.length];
    ctx.beginPath();
    ctx.arc(cx, beamY, outerR, a0, a1);
    ctx.arc(cx, beamY, innerR, a1, a0, true);
    ctx.closePath();
    ctx.fill();
    // radial mortar joint
    ctx.strokeStyle = 'rgba(3, 105, 161, 0.45)';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * innerR, beamY + Math.sin(a0) * innerR);
    ctx.lineTo(cx + Math.cos(a0) * outerR, beamY + Math.sin(a0) * outerR);
    ctx.stroke();
  }
  // concentric mortar joint splitting the vault into two brick courses
  ctx.strokeStyle = 'rgba(3, 105, 161, 0.35)';
  ctx.beginPath();
  ctx.arc(cx, beamY, radius, Math.PI, Math.PI * 2);
  ctx.stroke();
  // deep blue edges of the vault
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = Math.max(1.1, 1.6 * z);
  ctx.beginPath();
  ctx.arc(cx, beamY, outerR, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, beamY, innerR, Math.PI, Math.PI * 2);
  ctx.stroke();

  // snow heaped along the crown of the vault
  ctx.strokeStyle = 'rgba(248, 250, 255, 0.96)';
  ctx.lineWidth = Math.max(2, 5 * z);
  ctx.beginPath();
  ctx.arc(cx, beamY, outerR + Math.max(0.8, 2 * z), Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  // snow caps on the pillar heads and drifts at the feet
  ctx.fillStyle = 'rgba(248, 250, 255, 0.95)';
  for (const side of [-1, 1] as const) {
    const px = cx + side * halfW - pw / 2;
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, beamY, pw * 0.85, Math.max(1.2, 2.6 * z), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px + pw / 2, groundY + 0.5, pw * 1.1, Math.max(1.3, 2.8 * z), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // icicles hanging under the vault
  ctx.fillStyle = 'rgba(224, 247, 255, 0.92)';
  for (let i = -2; i <= 2; i++) {
    const a = Math.PI * 1.5 + i * 0.36;
    const ix = cx + Math.cos(a) * innerR;
    const iy = beamY + Math.sin(a) * innerR;
    const len = Math.max(2, (5 - Math.abs(i)) * 2.2 * z);
    ctx.beginPath();
    ctx.moveTo(ix - Math.max(0.7, 1.3 * z), iy);
    ctx.lineTo(ix + Math.max(0.7, 1.3 * z), iy);
    ctx.lineTo(ix, iy + len);
    ctx.closePath();
    ctx.fill();
  }

  // glints on the ice
  ctx.fillStyle = `rgba(236, 252, 255, ${0.35 + glint * 0.5})`;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(cx + side * halfW, beamY + pillarH * (0.25 + 0.4 * glint), Math.max(0.9, 1.8 * z), 0, Math.PI * 2);
    ctx.fill();
  }
}


export function drawSnowmanCollectibles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  coins: WinterCoin[],
  proj: TrackProjection,
): void {
  ctx.save();
  for (const coin of coins) {
    if (coin.collected || coin.z < 0.05 || coin.z > 1.05) continue;
    const cx = proj.x(coin.lane, coin.z, w, vanishX);
    const groundY = proj.y(coin.z, h, horizonY);
    const sz = depthScale(proj, coin.z);
    const floatOffset = Math.sin(now * 0.005 + coin.id * 1.5) * (4 * sz);
    const cy = groundY - 26 * sz + floatOffset;
    const r = collectibleRadius(sz);
    const kind = collectibleKind(coin.id);
    const sway = Math.sin(now * 0.004 + coin.id * 1.3) * 0.12;

    // soft shadow on the snow
    ctx.fillStyle = 'rgba(96, 124, 170, 0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY, r * 0.78, Math.max(1.2, r * 0.24), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sway);

    if (kind === 'mitten') {
      // bright knitted mitten with a snow-white cuff
      const body = ctx.createLinearGradient(-r * 0.5, -r * 0.7, r * 0.5, r * 0.6);
      body.addColorStop(0, '#ff6b81');
      body.addColorStop(0.55, '#ff1f4b');
      body.addColorStop(1, '#c20036');
      ctx.fillStyle = body;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = Math.max(0.6, r * 0.06);
      // thumb
      ctx.beginPath();
      ctx.ellipse(r * 0.5, -r * 0.05, r * 0.28, r * 0.42, 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // palm
      roundedRect(ctx, -r * 0.58, -r * 0.62, r * 1.1, r * 1.16, r * 0.44);
      ctx.fill();
      ctx.stroke();
      // knit stitch lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = Math.max(0.5, r * 0.05);
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.24, -r * 0.4);
        ctx.lineTo(k * r * 0.24, r * 0.3);
        ctx.stroke();
      }
      // fluffy cuff (crimson edge so white never merges with the snow)
      ctx.fillStyle = '#f8fafc';
      roundedRect(ctx, -r * 0.64, -r * 0.92, r * 1.22, r * 0.38, r * 0.14);
      ctx.fill();
      ctx.strokeStyle = '#c20036';
      ctx.lineWidth = Math.max(0.6, r * 0.065);
      ctx.stroke();
      ctx.fillStyle = '#ff1f4b';
      roundedRect(ctx, -r * 0.64, -r * 0.78, r * 1.22, r * 0.12, r * 0.04);
      ctx.fill();
    } else if (kind === 'hat') {
      // bright knitted beanie with a big fluffy pom-pom
      const knit = ctx.createLinearGradient(0, -r * 0.8, 0, r * 0.3);
      knit.addColorStop(0, '#38bdf8');
      knit.addColorStop(0.5, '#2563eb');
      knit.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = knit;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = Math.max(0.6, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(-r * 0.66, -r * 0.06);
      ctx.quadraticCurveTo(-r * 0.6, -r * 0.72, 0, -r * 0.78);
      ctx.quadraticCurveTo(r * 0.6, -r * 0.72, r * 0.66, -r * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // knit ribs
      ctx.strokeStyle = 'rgba(219, 234, 254, 0.55)';
      ctx.lineWidth = Math.max(0.5, r * 0.055);
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.24, -r * 0.68);
        ctx.quadraticCurveTo(k * r * 0.3, -r * 0.4, k * r * 0.26, -r * 0.1);
        ctx.stroke();
      }
      // folded white brim with a blue edge (never merges with the snow)
      ctx.fillStyle = '#f8fafc';
      roundedRect(ctx, -r * 0.7, -r * 0.18, r * 1.4, r * 0.34, r * 0.14);
      ctx.fill();
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = Math.max(0.6, r * 0.065);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = Math.max(0.4, r * 0.04);
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.24, -r * 0.14);
        ctx.lineTo(k * r * 0.24, r * 0.12);
        ctx.stroke();
      }
      // sunny yellow pom-pom (stands out against the snow)
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -r * 0.94, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = Math.max(0.4, r * 0.04);
      ctx.beginPath();
      ctx.arc(0, -r * 0.94, r * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.14, -r * 0.94 + Math.sin(a) * r * 0.14);
        ctx.lineTo(Math.cos(a) * r * 0.3, -r * 0.94 + Math.sin(a) * r * 0.3);
        ctx.stroke();
      }
    } else {
      // bright emerald sock with white cuff, heel and toe
      const sock = ctx.createLinearGradient(-r * 0.4, -r * 0.6, r * 0.6, r * 0.8);
      sock.addColorStop(0, '#4ade80');
      sock.addColorStop(0.55, '#16a34a');
      sock.addColorStop(1, '#15803d');
      ctx.fillStyle = sock;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = Math.max(0.6, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.62);
      ctx.lineTo(r * 0.32, -r * 0.62);
      ctx.lineTo(r * 0.32, r * 0.2);
      ctx.quadraticCurveTo(r * 0.86, r * 0.24, r * 0.82, r * 0.62);
      ctx.quadraticCurveTo(r * 0.78, r * 0.88, r * 0.38, r * 0.82);
      ctx.lineTo(-r * 0.45, r * 0.54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // heel and toe patches with green edges
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = Math.max(0.5, r * 0.055);
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, r * 0.42, r * 0.26, r * 0.2, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(r * 0.7, r * 0.58, r * 0.24, r * 0.22, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // zig-zag knit pattern on the leg
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = Math.max(0.5, r * 0.05);
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.02);
      ctx.lineTo(-r * 0.16, r * 0.16);
      ctx.lineTo(r * 0.04, -r * 0.02);
      ctx.lineTo(r * 0.24, r * 0.16);
      ctx.stroke();
      // fluffy cuff with a green edge
      ctx.fillStyle = '#f8fafc';
      roundedRect(ctx, -r * 0.54, -r * 0.9, r * 0.98, r * 0.34, r * 0.13);
      ctx.fill();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = Math.max(0.6, r * 0.065);
      ctx.stroke();
    }

    ctx.restore();

    // sparkle glints
    const sparkleAngle = now * 0.004 + coin.id;
    for (let sp = 0; sp < 3; sp++) {
      const a = sparkleAngle + (sp * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * r * 1.2;
      const sy = cy + Math.sin(a) * r * 0.8;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, 2 * sz), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawSnowmanObstacles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  obstacles: WinterObstacle[],
  proj: TrackProjection,
): void {
  ctx.save();
  for (const obs of obstacles) {
    if (obs.absorbed || obs.z < 0.02 || obs.z > 1.05) continue;
    const cx = proj.x(obs.lane, obs.z, w, vanishX);
    const groundY = proj.y(obs.z, h, horizonY);
    const s = depthScale(proj, obs.z);
    const width = Math.max(10, w * 0.24 * s);

    ctx.fillStyle = 'rgba(96, 124, 170, 0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY, width * 0.5, Math.max(1.6, 6 * s), 0, 0, Math.PI * 2);
    ctx.fill();

    let signY = -Infinity;
    let signKind: ObstacleSignKind = 'jump';

    // Randomly mirrored art: flip the obstacle body around its lane centre;
    // the hint badge is drawn after restoring, so it always stays direct.
    if (obs.mirrored) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(-1, 1);
      ctx.translate(-cx, 0);
    }

    if (obs.type === 'HIGH_BEAM') {
      // Semicircular ice-brick gate, low enough that a standing snowman must duck
      drawIceArch(ctx, cx, groundY, width, s, now, obs.id);
      const gateTop = groundY - (iceArchPillarHeight(s) + iceArchHalfSpan(width) + iceArchRing(s) * 0.5);
      signY = gateTop - Math.max(10, 16 * s);
      signKind = 'duck';
    } else if (obs.type === 'LOW_HURDLE') {
      // Snow-covered boulder — jump over
      const rx = width * 0.46;
      const ry = Math.max(10, 30 * s);
      const rock = ctx.createLinearGradient(cx - rx, groundY - ry, cx + rx, groundY);
      rock.addColorStop(0, '#e2ecfb');
      rock.addColorStop(0.45, '#94a8c6');
      rock.addColorStop(1, '#4b5d78');
      ctx.fillStyle = rock;
      ctx.beginPath();
      ctx.moveTo(cx - rx, groundY);
      ctx.quadraticCurveTo(cx - rx * 0.92, groundY - ry * 0.8, cx - rx * 0.3, groundY - ry);
      ctx.quadraticCurveTo(cx + rx * 0.25, groundY - ry * 1.12, cx + rx * 0.78, groundY - ry * 0.52);
      ctx.quadraticCurveTo(cx + rx, groundY - ry * 0.2, cx + rx, groundY);
      ctx.closePath();
      ctx.fill();
      // snow cap
      ctx.fillStyle = 'rgba(250, 253, 255, 0.96)';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.05, groundY - ry * 0.92, rx * 0.68, ry * 0.34, -0.08, 0, Math.PI * 2);
      ctx.fill();
      // snow drifts at the base
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY, rx * 1.08, ry * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // glint
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(now * 0.005 + obs.id));
      ctx.fillStyle = `rgba(255, 255, 255, ${tw})`;
      ctx.beginPath();
      ctx.arc(cx - rx * 0.3, groundY - ry * 0.86, Math.max(1, 2 * s), 0, Math.PI * 2);
      ctx.fill();
      signY = groundY - ry - Math.max(10, 16 * s);
      signKind = 'jump';
    } else {
      // Wind-bent crooked pine — change lane to dodge
      const treeH = Math.max(36, 98 * s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY, width * 0.44, Math.max(2, 7 * s), 0, 0, Math.PI * 2);
      ctx.fill();
      const lean = 0.34;
      ctx.save();
      ctx.translate(cx, groundY);
      ctx.rotate(lean);
      drawPine(ctx, 0, 0, treeH, 1);
      ctx.restore();
      signY = groundY - treeH - Math.max(12, 20 * s);
      signKind = 'dodge';
    }

    if (obs.mirrored) ctx.restore();

    // Winter-styled hint badge above the obstacle (jump / duck / dodge)
    if (obs.z > 0.32 && Number.isFinite(signY)) {
      drawObstacleSign(ctx, t(OBSTACLE_SIGN_KEYS[signKind]), cx, signY, Math.max(0.68, s), 'winter');
    }
  }
  ctx.restore();
}

export function drawSnowmanPlayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  player: WinterPlayer,
  proj: TrackProjection,
): void {
  const playerZ = 0.88;
  const px = proj.x(player.currentLaneX, playerZ, w, vanishX);
  const groundY = proj.y(playerZ, h, horizonY);

  const bob = Math.sin(now * 0.006) * 1.5;
  const jumpOffsetPx = player.jumpY * (h * 0.32);
  const py = groundY - 13 - bob - jumpOffsetPx;

  ctx.save();

  const shadowScale = Math.max(0.32, 1 - Math.min(0.65, player.jumpY * 0.6));
  const boardWidth = Math.max(76, w * 0.112);
  ctx.fillStyle = `rgba(70, 100, 150, ${0.34 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(px, groundY, boardWidth * 0.52 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const laneDiff = player.targetLane - player.currentLaneX;
  const bankAngle = laneDiff * 0.32;
  const isJumping = player.jumpY > 0.02;
  const olliePitch = isJumping
    ? (player.jumpVelocity > 0 ? -0.15 : 0.06) * Math.min(1, player.jumpY * 2.5)
    : 0;

  ctx.translate(px, py);
  ctx.rotate(bankAngle + olliePitch);

  // snow spray behind the tail
  const sprayBoost = isJumping ? 1.35 : 1;
  for (let s = 0; s < 8; s++) {
    const t = (now * 0.0055 + s * 0.13) % 1;
    const sx = -boardWidth * 0.5 - t * 30;
    const sy = 2 + t * 15 - Math.sin(t * Math.PI) * 7;
    const r = (1.6 + t * 4.6) * sprayBoost;
    ctx.fillStyle = `rgba(255, 255, 255, ${(1 - t) * 0.62 * sprayBoost})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // snowboard deck (icy blue with white trim)
  const half = boardWidth / 2;
  const deck = ctx.createLinearGradient(0, -4, 0, 8);
  deck.addColorStop(0, '#38bdf8');
  deck.addColorStop(0.55, '#0284c7');
  deck.addColorStop(1, '#0c4a6e');
  ctx.beginPath();
  ctx.moveTo(-half - 4, -7);
  ctx.quadraticCurveTo(-half + 6, 0, -half * 0.7, 0);
  ctx.lineTo(half * 0.7, 0);
  ctx.quadraticCurveTo(half - 4, -1, half + 5, -8);
  ctx.quadraticCurveTo(half + 8, -2, half * 0.72, 8);
  ctx.lineTo(-half * 0.72, 8);
  ctx.quadraticCurveTo(-half - 2, 5, -half - 4, -7);
  ctx.closePath();
  ctx.fillStyle = deck;
  ctx.fill();
  ctx.strokeStyle = '#082f49';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.strokeStyle = '#f0f9ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-half * 0.62, 3.4);
  ctx.lineTo(half * 0.62, 3.4);
  ctx.stroke();

  // bindings
  ctx.fillStyle = '#1f2937';
  roundedRect(ctx, -13, -1.5, 15, 5, 2);
  ctx.fill();
  roundedRect(ctx, 9, -1.5, 15, 5, 2);
  ctx.fill();

  // --- snowman body (squashes while ducking) ---
  ctx.save();
  if (player.isDucking) {
    ctx.scale(1.08, 0.62);
  }

  // twig arms
  ctx.strokeStyle = '#5b3a1e';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -30);
  ctx.lineTo(-24, -36);
  ctx.moveTo(-20, -33);
  ctx.lineTo(-23, -39);
  ctx.moveTo(11, -30);
  ctx.lineTo(26, -28);
  ctx.moveTo(22, -28);
  ctx.lineTo(25, -34);
  ctx.stroke();

  // snow base (bottom snowball)
  const snowGrad = ctx.createRadialGradient(-5, -14, 3, 0, -12, 22);
  snowGrad.addColorStop(0, '#ffffff');
  snowGrad.addColorStop(0.65, '#e8f1ff');
  snowGrad.addColorStop(1, '#b9cfe8');
  ctx.fillStyle = snowGrad;
  ctx.beginPath();
  ctx.arc(0, -14, 16, 0, Math.PI * 2);
  ctx.fill();
  // middle snowball
  ctx.beginPath();
  ctx.arc(1, -33, 12.5, 0, Math.PI * 2);
  ctx.fill();
  // head snowball
  ctx.beginPath();
  ctx.arc(2, -50, 9.5, 0, Math.PI * 2);
  ctx.fill();

  // coal buttons
  ctx.fillStyle = '#1f2937';
  for (const [bx, by] of [
    [1, -26],
    [1, -33],
    [1, -40],
  ] as const) {
    ctx.beginPath();
    ctx.arc(bx, by, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // scarf wrap and flowing tail
  ctx.fillStyle = '#dc2626';
  roundedRect(ctx, -8, -44, 20, 6, 3);
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-6, -42.5);
  ctx.lineTo(10, -42.5);
  ctx.stroke();
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, -42);
  ctx.quadraticCurveTo(
    -20,
    -39 + Math.sin(now * 0.01) * 3,
    -31,
    -33 + Math.sin(now * 0.012 + 1) * 4,
  );
  ctx.stroke();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-31, -33 + Math.sin(now * 0.012 + 1) * 4);
  ctx.lineTo(-33, -30 + Math.sin(now * 0.012 + 1) * 4);
  ctx.stroke();

  // head details: carrot nose aimed at the camera (foreshortened cone), smile, cheeks
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#c2410c';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-0.4, -51);
  ctx.lineTo(4.4, -51);
  ctx.lineTo(2, -46);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // carrot rings and a rounded tip facing the viewer
  ctx.fillStyle = '#fdba74';
  ctx.beginPath();
  ctx.arc(2, -46.2, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(248, 113, 113, 0.5)';
  ctx.beginPath();
  ctx.arc(-3.5, -46.5, 2, 0, Math.PI * 2);
  ctx.arc(8, -45.5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(3, -45, 4, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // compact black Miami-style sunglasses (slim frame, dark lenses)
  const frame = (x: number, y: number, fw: number, fh: number, r: number) => {
    roundedRect(ctx, x, y, fw, fh, r);
    ctx.fillStyle = '#0b0f19';
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  };
  frame(-9.6, -55, 9.8, 7.6, 3);
  frame(2.2, -55, 9.8, 7.6, 3);
  // bridge between the lenses
  ctx.fillStyle = '#0b0f19';
  ctx.fillRect(0.2, -53.4, 2, 1.8);
  // black lenses with a cold sky reflection
  const lens = ctx.createLinearGradient(0, -54.4, 0, -47.8);
  lens.addColorStop(0, '#1f2937');
  lens.addColorStop(0.5, '#030712');
  lens.addColorStop(1, '#000000');
  ctx.fillStyle = lens;
  roundedRect(ctx, -8.2, -54, 7, 5.4, 2.2);
  ctx.fill();
  roundedRect(ctx, 3.8, -54, 7, 5.4, 2.2);
  ctx.fill();
  // glossy diagonal highlights
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.moveTo(-7.4, -53.4);
  ctx.lineTo(-5.4, -53.4);
  ctx.lineTo(-6.8, -49.4);
  ctx.lineTo(-8.2, -49.4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4.6, -53.4);
  ctx.lineTo(6.6, -53.4);
  ctx.lineTo(5.2, -49.4);
  ctx.lineTo(3.8, -49.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  roundedRect(ctx, -7.8, -54.3, 6.2, 0.9, 0.4);
  ctx.fill();
  roundedRect(ctx, 4.2, -54.3, 6.2, 0.9, 0.4);
  ctx.fill();

  // knitted white SPORT pilotka ("петушок" cut), small: folded side flaps
  // sweep up into a ridge crest; blue edging + blue pom-pom keep it readable
  const capGrad = ctx.createLinearGradient(-6, -58, 10, -71);
  capGrad.addColorStop(0, '#ffffff');
  capGrad.addColorStop(0.55, '#f1f7ff');
  capGrad.addColorStop(1, '#dbeafe');
  ctx.fillStyle = capGrad;
  ctx.beginPath();
  ctx.moveTo(-6.2, -59);
  ctx.quadraticCurveTo(-5.4, -66.2, 2, -69.6);
  ctx.quadraticCurveTo(9.4, -66.2, 10.2, -59);
  ctx.closePath();
  ctx.fill();
  // blue edging around the whole crown so the white hat reads on white snow
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // blue knit ribbing on the cap body
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.75)';
  ctx.lineWidth = 0.7;
  for (const k of [-4.6, -2.2, 0.2, 2.6, 5, 7.4]) {
    ctx.beginPath();
    ctx.moveTo(k, -59.4);
    ctx.quadraticCurveTo(k + (2 - k) * 0.3, -65.4, 2 + (k - 2) * 0.1, -68.8);
    ctx.stroke();
  }
  // flap folds running up into the top ridge
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.6)';
  ctx.lineWidth = 0.7;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(2 + side * 0.75, -68.2);
    ctx.quadraticCurveTo(2 + side * 3.9, -65, 2 + side * (side < 0 ? 5 : 5.8), -60.2);
    ctx.stroke();
  }
  // blue crest ridge (the comb of the "петушок")
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(2, -69.2);
  ctx.lineTo(2, -60.8);
  ctx.stroke();
  ctx.fillStyle = '#dbeafe';
  ctx.beginPath();
  ctx.moveTo(2, -69.6);
  ctx.lineTo(3.3, -68.1);
  ctx.lineTo(2, -67.3);
  ctx.lineTo(0.7, -68.1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  // blue pom-pom on the crest
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(2, -70.8, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = 'rgba(191, 219, 254, 0.9)';
  ctx.beginPath();
  ctx.arc(1.2, -71.7, 0.9, 0, Math.PI * 2);
  ctx.fill();
  // folded brim with a blue edge and blue SPORT lettering
  ctx.fillStyle = '#eff6ff';
  roundedRect(ctx, -6.9, -60.1, 17.4, 3.8, 1.8);
  ctx.fill();
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = '#2563eb';
  ctx.font = 'bold 4px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPORT', 2, -58.2);
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';

  ctx.restore();
  ctx.restore();
}
