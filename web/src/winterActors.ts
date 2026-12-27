/**
 * Christmas skin actors: ornament collectibles, festive obstacles
 * (garland arch, gifts on a snow mound, Christmas tree) and Santa
 * riding a snowboard with a snow spray trail.
 */

import { TrackProjection, drawPine, drawStar } from './winter';
import { drawReindeerObstacle, drawSleighObstacle } from './christmasObstacles';

export interface WinterCoin {
  id: number;
  lane: number;
  z: number;
  collected: boolean;
}

export interface WinterObstacle {
  id: number;
  lane: number;
  z: number;
  type: string;
  cleared: boolean;
}

export interface WinterPlayer {
  currentLaneX: number;
  targetLane: number;
  jumpY: number;
  jumpVelocity: number;
  isDucking: boolean;
}

export function roundedRect(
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

const ORNAMENT_COLORS: ReadonlyArray<[string, string, string]> = [
  ['#fca5a5', '#ef4444', '#b91c1c'],
  ['#86efac', '#22c55e', '#15803d'],
  ['#fde68a', '#fbbf24', '#d97706'],
];

export function drawWinterOrnaments(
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
    const floatOffset = Math.sin(now * 0.005 + coin.id * 1.5) * (4 * coin.z);
    const cy = groundY - 20 * coin.z + floatOffset;
    const radius = Math.max(4.5, 17 * coin.z);
    const spin = Math.max(0.18, Math.abs(Math.cos(now * 0.0045 + coin.id * 1.2)));

    // soft shadow on the snow
    ctx.fillStyle = 'rgba(96, 124, 170, 0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY, radius * 0.8, Math.max(1.2, radius * 0.26), 0, 0, Math.PI * 2);
    ctx.fill();

    const pal = ORNAMENT_COLORS[coin.id % ORNAMENT_COLORS.length];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(spin, 1);

    // bauble body
    const grad = ctx.createRadialGradient(-radius * 0.32, -radius * 0.35, radius * 0.15, 0, 0, radius);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.55, pal[1]);
    grad.addColorStop(1, pal[2]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = Math.max(0.6, 1.2 * coin.z);
    ctx.stroke();

    // white specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.ellipse(-radius * 0.3, -radius * 0.36, radius * 0.26, radius * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // golden cap and hanging ring
    ctx.fillStyle = '#facc15';
    roundedRect(ctx, -radius * 0.3, -radius * 1.22, radius * 0.6, radius * 0.34, radius * 0.12);
    ctx.fill();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = Math.max(0.5, 0.9 * coin.z);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -radius * 1.38, radius * 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // sparkle glints
    const sparkleAngle = now * 0.004 + coin.id;
    const sRadius = radius * 1.25;
    for (let s = 0; s < 3; s++) {
      const a = sparkleAngle + (s * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * sRadius * 0.8;
      const sy = cy + Math.sin(a) * sRadius * 0.5;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, 2 * coin.z), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Eyelid openness 0..1 for the reindeer's silly blinking gaze. */
export function reindeerBlink(now: number, seed = 0): number {
  const period = 2600;
  const closedFor = 170;
  const phase = (((now + seed * 733) % period) + period) % period;
  if (phase <= period - closedFor) return 1;
  const t = (phase - (period - closedFor)) / closedFor;
  return Math.abs(t - 0.5) * 2;
}

export function drawWinterObstacles(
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
    if (obs.cleared || obs.z < 0.02 || obs.z > 1.05) continue;
    const cx = proj.x(obs.lane, obs.z, w, vanishX);
    const groundY = proj.y(obs.z, h, horizonY);
    const width = Math.max(10, w * 0.24 * obs.z);

    // snow shadow
    ctx.fillStyle = 'rgba(96, 124, 170, 0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY, width * 0.5, Math.max(1.6, 6 * obs.z), 0, 0, Math.PI * 2);
    ctx.fill();

    if (obs.type === 'HIGH_BEAM') {
      // A magnificent Christmas reindeer across the track: duck under its belly
      drawReindeerObstacle(ctx, cx, groundY, width, obs.z, now, reindeerBlink(now, obs.id));
    } else if (obs.type === 'LOW_HURDLE') {
      // Festive sleigh with a flirty Snow Maiden lounging in it: jump over
      drawSleighObstacle(ctx, cx, groundY, width, obs.z, now, obs.id);
    } else {
      // Decorated Christmas tree (change lane to dodge)
      const treeH = Math.max(36, 96 * obs.z);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY, width * 0.42, Math.max(2, 7 * obs.z), 0, 0, Math.PI * 2);
      ctx.fill();
      drawPine(ctx, cx, groundY, treeH, 1);

      // baubles on the tree
      const baubleCols = ['#ef4444', '#fbbf24', '#38bdf8', '#f472b6'];
      for (let b = 0; b < 5; b++) {
        const t = 0.28 + (b / 5) * 0.62;
        const by = groundY - treeH * (1 - t * 0.82);
        const bx = cx + Math.sin(b * 2.4 + obs.id) * treeH * 0.16 * t;
        ctx.fillStyle = baubleCols[b % baubleCols.length];
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(1.2, 3 * obs.z), 0, Math.PI * 2);
        ctx.fill();
      }

      // star crowning the tree
      ctx.fillStyle = '#fde047';
      drawStar(ctx, cx, groundY - treeH - Math.max(2, 5 * obs.z), Math.max(3, 8 * obs.z), Math.max(1.5, 3.5 * obs.z), 5);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawSantaPlayer(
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

  const bob = Math.sin(now * 0.006) * 1.6;
  const jumpOffsetPx = player.jumpY * (h * 0.32);
  const py = groundY - 14 - bob - jumpOffsetPx;

  ctx.save();

  // soft shadow on the snow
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

  // snow spray fanning out behind the tail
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

  // snowboard deck
  const half = boardWidth / 2;
  const deck = ctx.createLinearGradient(0, -4, 0, 8);
  deck.addColorStop(0, '#ef4444');
  deck.addColorStop(0.6, '#dc2626');
  deck.addColorStop(1, '#7f1d1d');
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
  ctx.strokeStyle = '#601a1a';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // gold trim stripe along the deck
  ctx.strokeStyle = '#fbbf24';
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

  // --- Santa body (vertical squash while ducking) ---
  ctx.save();
  if (player.isDucking) {
    ctx.scale(1.06, 0.66);
  }

  // sack slung on the back
  ctx.fillStyle = '#a16207';
  ctx.beginPath();
  ctx.ellipse(-25, -28, 11, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.ellipse(-25, -22, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(-25, -34, 8.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-18, -34);
  ctx.lineTo(-14, -33);
  ctx.stroke();

  // legs in red trousers with white fur cuffs and black boots
  for (const legX of [-11, 7]) {
    ctx.fillStyle = '#dc2626';
    roundedRect(ctx, legX, -17, 11, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    roundedRect(ctx, legX - 0.6, -9.5, 12.2, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    roundedRect(ctx, legX - 1.4, -6, 13.8, 6.5, 2.6);
    ctx.fill();
  }

  // flowing green scarf tail
  ctx.strokeStyle = '#16a34a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -39);
  ctx.quadraticCurveTo(
    -22,
    -37 + Math.sin(now * 0.01) * 3,
    -33,
    -32 + Math.sin(now * 0.012 + 1) * 4,
  );
  ctx.stroke();

  // coat
  const coat = ctx.createLinearGradient(0, -39, 0, -14);
  coat.addColorStop(0, '#ef4444');
  coat.addColorStop(1, '#b91c1c');
  ctx.fillStyle = coat;
  roundedRect(ctx, -15, -39, 33, 25, 7);
  ctx.fill();
  // white fur hem
  ctx.fillStyle = '#f8fafc';
  roundedRect(ctx, -15.5, -19.5, 34, 6, 3);
  ctx.fill();
  // black belt with golden buckle
  ctx.fillStyle = '#111827';
  roundedRect(ctx, -15, -29, 33, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  roundedRect(ctx, -3, -29.6, 8, 6.2, 1.6);
  ctx.fill();
  ctx.fillStyle = '#b45309';
  roundedRect(ctx, -0.6, -27.6, 3.2, 2.2, 0.8);
  ctx.fill();

  // back arm with green mitten
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -34);
  ctx.lineTo(-21, -27);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-21, -27, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(-24, -25.5, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // front arm stretched forward for balance
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(14, -34);
  ctx.lineTo(28, -27);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(28, -27, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(31.5, -25.5, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // scarf wrap around the neck
  ctx.fillStyle = '#16a34a';
  roundedRect(ctx, -10, -43, 23, 6, 3);
  ctx.fill();

  // head
  ctx.fillStyle = '#f6c9a0';
  ctx.beginPath();
  ctx.arc(2, -46, 8, 0, Math.PI * 2);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(-1, -47.5, 1.1, 0, Math.PI * 2);
  ctx.arc(5, -47.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
  // rosy cheek and nose
  ctx.fillStyle = 'rgba(248, 113, 113, 0.6)';
  ctx.beginPath();
  ctx.arc(6.5, -44, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(2, -45.5, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // white beard and moustache
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(2, -40, 10.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(2, -34.5, 6.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-1.5, -43.5, 4.4, 2.4, -0.35, 0, Math.PI * 2);
  ctx.ellipse(6, -43.5, 4.4, 2.4, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Santa hat: red cone, white fur brim, white pompom
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-10, -52);
  ctx.quadraticCurveTo(-2, -62, 3, -67);
  ctx.quadraticCurveTo(10, -60, 14, -52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  roundedRect(ctx, -12, -56, 27, 7, 3.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(4.5, -68.5, 4.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
