/**
 * Russian New Year skin actors: wrapped gift collectibles and
 * Ded Moroz (Father Frost) riding a snowboard with a staff and snow spray.
 */

import { TrackProjection, depthScale } from './winter';
import { WinterCoin, WinterPlayer, roundedRect } from './winterActors';

/** Wrapped gift palettes: [light, body, dark] + shared golden ribbon. */
const GIFT_PALETTES: ReadonlyArray<[string, string, string]> = [
  ['#fca5a5', '#ef4444', '#b91c1c'], // red
  ['#93c5fd', '#3b82f6', '#1d4ed8'], // blue
  ['#86efac', '#22c55e', '#15803d'], // green
  ['#fde68a', '#f59e0b', '#b45309'], // gold
];

const RIBBON = '#fef3c7';
const RIBBON_DARK = '#fbbf24';

export function drawNewYearGifts(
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
    const cy = groundY - 22 * sz + floatOffset;
    const size = Math.max(9, 34 * sz);
    const half = size / 2;
    const sway = Math.sin(now * 0.003 + coin.id * 1.1) * 0.14;

    // soft shadow on the snow
    ctx.fillStyle = 'rgba(96, 124, 170, 0.3)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY, half * 0.9, Math.max(1.2, half * 0.28), 0, 0, Math.PI * 2);
    ctx.fill();

    const pal = GIFT_PALETTES[coin.id % GIFT_PALETTES.length];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sway);

    // gift box body
    const grad = ctx.createLinearGradient(-half, -half, half, half);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.5, pal[1]);
    grad.addColorStop(1, pal[2]);
    ctx.fillStyle = grad;
    roundedRect(ctx, -half, -half * 0.82, size, size * 0.86, Math.max(1.4, size * 0.09));
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = Math.max(0.6, size * 0.035);
    ctx.stroke();

    // lid
    ctx.fillStyle = pal[0];
    roundedRect(ctx, -half * 1.08, -half * 0.92, size * 1.08, size * 0.2, Math.max(1.2, size * 0.07));
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    roundedRect(ctx, -half * 1.04, -half * 0.94, size * 1.0, size * 0.07, Math.max(1, size * 0.05));
    ctx.fill();

    // golden ribbon cross
    ctx.fillStyle = RIBBON;
    ctx.fillRect(-size * 0.09, -half * 0.92, size * 0.18, size * 0.96);
    ctx.fillRect(-half, -size * 0.06, size, size * 0.16);
    ctx.strokeStyle = RIBBON_DARK;
    ctx.lineWidth = Math.max(0.5, size * 0.03);
    ctx.strokeRect(-size * 0.09, -half * 0.92, size * 0.18, size * 0.96);

    // bow on the lid
    ctx.fillStyle = RIBBON;
    ctx.beginPath();
    ctx.ellipse(-size * 0.2, -half * 0.98, size * 0.2, Math.max(1.6, size * 0.13), -0.5, 0, Math.PI * 2);
    ctx.ellipse(size * 0.2, -half * 0.98, size * 0.2, Math.max(1.6, size * 0.13), 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -half * 0.98, Math.max(1.6, size * 0.1), 0, Math.PI * 2);
    ctx.fill();

    // warm glow behind the gift
    ctx.restore();

    const glowR = size * 1.05;
    const sparkleAngle = now * 0.004 + coin.id;
    for (let s = 0; s < 4; s++) {
      const a = sparkleAngle + (s * Math.PI) / 2;
      const sx = cx + Math.cos(a) * glowR * 0.9;
      const sy = cy + Math.sin(a) * glowR * 0.62;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, 2.2 * sz), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Optional defeat pose (pixels, rotation in radians) for the thrown player. */
export interface PlayerDefeatPose {
  dx: number;
  dy: number;
  rotation: number;
  buried: number;
}

export function drawDedMorozPlayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  horizonY: number,
  vanishX: number,
  now: number,
  player: WinterPlayer,
  proj: TrackProjection,
  defeat?: PlayerDefeatPose,
): void {
  const playerZ = 0.88;
  const px = proj.x(player.currentLaneX, playerZ, w, vanishX) + (defeat?.dx ?? 0);
  const groundY = proj.y(playerZ, h, horizonY);

  const bob = defeat ? 0 : Math.sin(now * 0.006) * 1.6;
  const jumpOffsetPx = defeat ? 0 : player.jumpY * (h * 0.32);
  const py = groundY - 14 - bob - jumpOffsetPx - (defeat?.dy ?? 0);

  ctx.save();

  // soft shadow on the snow
  const shadowScale = defeat
    ? Math.max(0.25, 1 - Math.min(0.7, ((defeat.dy / h) * 1.9)))
    : Math.max(0.32, 1 - Math.min(0.65, player.jumpY * 0.6));
  const boardWidth = Math.max(76, w * 0.112);
  ctx.fillStyle = `rgba(60, 90, 150, ${0.34 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(px, groundY, boardWidth * 0.52 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  const laneDiff = defeat ? 0 : player.targetLane - player.currentLaneX;
  const bankAngle = laneDiff * 0.32;
  const isJumping = !defeat && player.jumpY > 0.02;
  const olliePitch = isJumping
    ? (player.jumpVelocity > 0 ? -0.15 : 0.06) * Math.min(1, player.jumpY * 2.5)
    : 0;

  ctx.translate(px, py);
  ctx.rotate(bankAngle + olliePitch + (defeat?.rotation ?? 0));

  // snow spray fanning out behind the tail (stops while he is being thrown)
  if (!defeat) {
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
  }

  // snowboard deck (icy blue with silver trim)
  const half = boardWidth / 2;
  const deck = ctx.createLinearGradient(0, -4, 0, 8);
  deck.addColorStop(0, '#60a5fa');
  deck.addColorStop(0.55, '#2563eb');
  deck.addColorStop(1, '#1e3a8a');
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
  ctx.strokeStyle = '#1e2f5c';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // silver trim stripe along the deck
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-half * 0.62, 3.4);
  ctx.lineTo(half * 0.62, 3.4);
  ctx.stroke();

  // bindings
  ctx.fillStyle = '#0f172a';
  roundedRect(ctx, -13, -1.5, 15, 5, 2);
  ctx.fill();
  roundedRect(ctx, 9, -1.5, 15, 5, 2);
  ctx.fill();

  // --- Ded Moroz body (vertical squash while ducking) ---
  ctx.save();
  if (player.isDucking) {
    ctx.scale(1.06, 0.66);
  }

  // staff (посох) held in the back hand with a glowing crystal star
  const staffX = -30;
  const staffTop = -74 + Math.sin(now * 0.004) * 1.2;
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(staffX + 5, -4);
  ctx.lineTo(staffX, staffTop);
  ctx.stroke();
  ctx.strokeStyle = '#bfdbfe';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(staffX + 5, -6);
  ctx.lineTo(staffX + 0.4, staffTop + 4);
  ctx.stroke();
  // staff ornament: silver ring + glowing snow star
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(staffX, staffTop - 2, 5.4, 0, Math.PI * 2);
  ctx.stroke();
  const starGlow = 0.65 + 0.35 * Math.sin(now * 0.006);
  const glow = ctx.createRadialGradient(staffX, staffTop - 2, 0, staffX, staffTop - 2, 15);
  glow.addColorStop(0, `rgba(191, 240, 255, ${0.6 * starGlow})`);
  glow.addColorStop(1, 'rgba(191, 240, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(staffX, staffTop - 2, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const rr = i % 2 === 0 ? 6.2 : 2.2;
    const a = (i * Math.PI) / 6 + now * 0.0012;
    const sx = staffX + Math.cos(a) * rr;
    const sy = staffTop - 2 + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();

  // gift sack on the back
  ctx.fillStyle = '#b91c1c';
  ctx.beginPath();
  ctx.ellipse(-25, -28, 11, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.ellipse(-25, -22, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(-25, -34, 8.5, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // little gift peeking out of the sack
  ctx.fillStyle = '#22c55e';
  roundedRect(ctx, -31, -42, 11, 9, 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(-26.5, -42, 2.4, 9);
  ctx.fillRect(-31, -38.4, 11, 2.2);

  // legs in blue trousers with white felt valenki boots
  for (const legX of [-11, 7]) {
    ctx.fillStyle = '#1d4ed8';
    roundedRect(ctx, legX, -17, 11, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    roundedRect(ctx, legX - 0.6, -9.5, 12.2, 4.5, 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    roundedRect(ctx, legX - 1.4, -6, 13.8, 6.5, 2.6);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    roundedRect(ctx, legX - 1.4, -1.6, 13.8, 2.4, 1.2);
    ctx.fill();
  }

  // flowing frost-blue sash
  ctx.strokeStyle = '#7dd3fc';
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

  // long kaftan coat
  const coat = ctx.createLinearGradient(0, -39, 0, -14);
  coat.addColorStop(0, '#3b82f6');
  coat.addColorStop(0.55, '#1d4ed8');
  coat.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = coat;
  roundedRect(ctx, -15, -39, 33, 25, 7);
  ctx.fill();
  // snowflake embroidery down the coat front
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.lineWidth = 1.1;
  for (const [ex, ey] of [
    [1, -34],
    [1, -24],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(ex - 3, ey);
    ctx.lineTo(ex + 3, ey);
    ctx.moveTo(ex, ey - 3);
    ctx.lineTo(ex, ey + 3);
    ctx.moveTo(ex - 2, ey - 2);
    ctx.lineTo(ex + 2, ey + 2);
    ctx.moveTo(ex + 2, ey - 2);
    ctx.lineTo(ex - 2, ey + 2);
    ctx.stroke();
  }
  // white fur hem
  ctx.fillStyle = '#f8fafc';
  roundedRect(ctx, -15.5, -19.5, 34, 6, 3);
  ctx.fill();
  // silver belt with star buckle
  ctx.fillStyle = '#0f172a';
  roundedRect(ctx, -15, -29, 33, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  roundedRect(ctx, -4, -30, 10, 7, 2);
  ctx.fill();
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(1, -26.5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // back arm (holding the staff) with white mitten
  ctx.strokeStyle = '#1e40af';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -34);
  ctx.lineTo(-22, -28);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-22, -28, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(-26, -28, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // front arm stretched forward for balance
  ctx.strokeStyle = '#2563eb';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(14, -34);
  ctx.lineTo(28, -27);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(28, -27, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(31.5, -25.5, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // frost-blue collar
  ctx.fillStyle = '#7dd3fc';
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
  // rosy cheek and frost-red nose
  ctx.fillStyle = 'rgba(248, 113, 113, 0.6)';
  ctx.beginPath();
  ctx.arc(6.5, -44, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fca5a5';
  ctx.beginPath();
  ctx.arc(2, -45.5, 1.9, 0, Math.PI * 2);
  ctx.fill();

  // long white beard reaching the belt
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(2, -40, 10.5, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, -38);
  ctx.quadraticCurveTo(2, -18, 11, -38);
  ctx.quadraticCurveTo(2, -34, -7, -38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(2, -30, 5.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // moustache
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-1.5, -43.5, 4.4, 2.4, -0.35, 0, Math.PI * 2);
  ctx.ellipse(6, -43.5, 4.4, 2.4, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Ded Moroz boyar hat: blue crown, white fur brim, silver star
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(-10, -52);
  ctx.quadraticCurveTo(-2, -62, 3, -67);
  ctx.quadraticCurveTo(10, -60, 14, -52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  roundedRect(ctx, -12, -56, 27, 7, 3.5);
  ctx.fill();
  // frosty silver star on the hat tip
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? 4.6 : 2;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const sx = 4 + Math.cos(a) * rr;
    const sy = -66 + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

/** Snowdrift that swallowed Ded Moroz: a low wide drift whose crest hides
 *  his head and torso while only the legs with the board stay above the snow. */
export function drawSnowdriftMound(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  w: number,
  buried: number,
): void {
  const depth = Math.max(0.3, Math.min(1, buried));
  const moundW = Math.max(76, w * 0.13) * (0.86 + 0.14 * depth);
  // crest sits right at the snow line so the torso below it is fully buried
  const crestY = groundY - 2;
  const baseY = groundY + 10;
  ctx.save();
  const grad = ctx.createLinearGradient(0, crestY, 0, baseY);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#eaf2fb');
  grad.addColorStop(1, '#bcd0e8');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - moundW, baseY);
  ctx.quadraticCurveTo(cx - moundW * 0.55, crestY - 4, cx - moundW * 0.12, crestY);
  ctx.quadraticCurveTo(cx + moundW * 0.2, crestY + 2, cx + moundW * 0.62, crestY + 3);
  ctx.quadraticCurveTo(cx + moundW * 0.88, crestY + 5, cx + moundW, baseY);
  ctx.closePath();
  ctx.fill();
  // freshly thrown-up snow lumps around the hole
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  for (const [ox, oy, r] of [
    [-moundW * 0.55, -3, 5],
    [-moundW * 0.3, -1, 4],
    [moundW * 0.42, 1, 4.5],
    [moundW * 0.7, 3, 3.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx + ox, groundY + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // blue snow shadow at the base
  ctx.fillStyle = 'rgba(96, 124, 170, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx, baseY - 2, moundW * 0.92, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}