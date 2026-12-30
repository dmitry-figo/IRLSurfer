/**
 * Full-screen New Year cutscene: slow-motion POV of Ded Moroz ducking on his
 * snowboard under a reindeer. Every 10th duck under a reindeer in the New Year
 * skin triggers it: the run pauses, the insert plays with the puzzled «ыэЭ???»
 * voice (sound only, no on-screen text), then the game resumes automatically.
 *
 * It is a strict POV: Ded Moroz himself is never in frame — we only see what
 * he sees from below. A reindeer sweeps past in slow motion: first front leg,
 * then the upside-down puzzled face between the antlers, then the second front
 * leg. A normal reindeer glides left -> right, a mirrored one right -> left.
 *
 * The insert simply pans a static wide picture (reindeer-pov-duck.svg):
 * its width is 2x the frame, and the whole picture slides left or right across
 * the frame (right for a normal reindeer, left for a mirrored one). Purely
 * translational — no rotation, no vertical drift, no carousel.
 *
 * The picture is dragged across the frame at a constant, uniform speed; the
 * whole insert lasts REINDEER_POV_DURATION_SEC (1.5s).
 */

/** Show the insert on every 10th successful duck under a reindeer. */
export const REINDEER_POV_DUCK_EVERY = 10;
/** Insert duration in seconds (whole pan, uniformly fast). */
export const REINDEER_POV_DURATION_SEC = 1.5;
/** The reindeer's puzzled voice (sound only, never drawn as text). */
export const REINDEER_POV_CAPTION = 'ыэЭ???';
/** Total background scroll distance (px at 800px design width) per insert. */
export const REINDEER_POV_SCROLL_DISTANCE = 300;
/** The static POV picture is 2x wider than the frame (1600x600 vs 800x600). */
export const REINDEER_POV_IMAGE_WIDTH_FACTOR = 2;

/** True when the duck count hits every tenth reindeer duck. */
export function shouldShowReindeerPov(duckCount: number): boolean {
  if (!Number.isFinite(duckCount)) return false;
  const n = Math.floor(duckCount);
  return n > 0 && n % REINDEER_POV_DUCK_EVERY === 0;
}

/** Storage key for the persistent cycle progress of New Year reindeer ducks. */
export const REINDEER_DUCK_STORAGE_KEY = 'irlsurfer_reindeer_ducks';

/** Minimal storage contract (localStorage or a test double). */
export interface ReindeerDuckStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Safe parse of a stored duck count: garbage, negatives and NaN become 0. */
export function parseReindeerDucks(raw: string | null | undefined): number {
  if (!raw) return 0;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.floor(n));
}

function duckStorage(storage?: ReindeerDuckStorage | null): ReindeerDuckStorage | null {
  if (storage !== undefined) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Reads the stored duck total; returns null when storage is unavailable or
 * blocked (so callers can fall back to the in-memory counter instead of 0).
 */
export function readReindeerDucks(storage?: ReindeerDuckStorage | null): number | null {
  try {
    const s = duckStorage(storage);
    if (!s) return null;
    return parseReindeerDucks(s.getItem(REINDEER_DUCK_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Reads the persistent reindeer duck total (0 when storage is unavailable). */
export function loadReindeerDucks(storage?: ReindeerDuckStorage | null): number {
  return readReindeerDucks(storage) ?? 0;
}

/** Persists the reindeer duck total; never throws (blocked storage is fine). */
export function saveReindeerDucks(count: number, storage?: ReindeerDuckStorage | null): void {
  try {
    const s = duckStorage(storage);
    if (!s) return;
    const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    s.setItem(REINDEER_DUCK_STORAGE_KEY, String(safe));
  } catch {
    // Storage unavailable — the counter simply stays in memory.
  }
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/**
 * Linear horizontal scroll offset for the background layers. Purely
 * translational: linear in progress along x only, sign flips with direction.
 */
export function reindeerPovScrollOffset(
  progressRaw: number,
  direction: 1 | -1,
  speedFactor = 1,
): number {
  const valid = Number.isFinite(progressRaw) ? progressRaw : 0;
  const t = clamp01(valid);
  if (t === 0) return 0;
  const factor = Number.isFinite(speedFactor) ? Math.max(0, speedFactor) : 1;
  return -direction * t * REINDEER_POV_SCROLL_DISTANCE * factor;
}

/**
 * Time->pan warp: uniform constant speed over the whole insert (1:1 with
 * clamped time progress — no acceleration or slow-downs).
 */
export function reindeerPovPanProgress(progressRaw: number): number {
  const valid = Number.isFinite(progressRaw) ? progressRaw : 0;
  return clamp01(valid);
}

/**
 * Horizontal x of the wide static POV picture inside the frame. The picture
 * is REINDEER_POV_IMAGE_WIDTH_FACTOR (2x) wider than the frame, so it can be
 * dragged across the whole frame: normal reindeer (direction 1) pans the
 * picture left -> right, mirrored (direction -1) right -> left. Speed follows
 * reindeerPovPanProgress; x only — pure translational pan, picture always
 * covers the frame.
 */
export function reindeerPovImageOffset(
  progressRaw: number,
  direction: 1 | -1,
  frameWidth: number,
): number {
  const t = reindeerPovPanProgress(progressRaw);
  const width = Number.isFinite(frameWidth) ? Math.max(0, frameWidth) : 0;
  const travel = width * (REINDEER_POV_IMAGE_WIDTH_FACTOR - 1);
  if (travel === 0) return 0;
  if (direction > 0) {
    if (t >= 1) return 0;
    return -travel * (1 - t);
  }
  if (t <= 0) return 0;
  return -travel * t;
}

const LEG1_WINDOW = { start: 0.0, end: 0.32 };
const HEAD_WINDOW = { start: 0.3, end: 0.72 };
const LEG2_WINDOW = { start: 0.68, end: 1.0 };

export interface ReindeerPovPose {
  /** Clamped 0..1 insert progress. */
  progress: number;
  /** True for a mirrored reindeer (sweeps right -> left). */
  mirrored: boolean;
  /** Sweep direction: 1 = left -> right (normal), -1 = right -> left. */
  direction: 1 | -1;
  /** First front leg screen x (fraction of width; off-screen <0 or >1). */
  firstLegX: number;
  /** Upside-down reindeer face screen x (fraction of width). */
  headX: number;
  /** Second front leg screen x (fraction of width). */
  secondLegX: number;
  firstLegVisible: boolean;
  headVisible: boolean;
  secondLegVisible: boolean;
  /** Strictly translational: head never rotates (kept 0 for the renderer). */
  headTilt: number;
  /** Reindeer pupils glance -1..1. */
  eyeGlance: number;
  /** Reindeer eye openness 0..1 (silly blinking). */
  reindeerEyeOpen: number;
  /** Caption pop-in scale 0..1 (sound-only nowadays, kept for timeline). */
  captionPop: number;
  /** Caption anchor x (fraction of width), follows the head. */
  captionX: number;
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** Slow-motion sweep of one element across the frame in the given direction. */
function sweepLinearX(progress: number, start: number, end: number, dir: 1 | -1): number {
  const t = clamp01((progress - start) / (end - start));
  const from = dir > 0 ? -0.3 : 1.3;
  const to = dir > 0 ? 1.3 : -0.3;
  return from + (to - from) * t;
}

/** Deterministic slow-motion timeline for the POV insert. */
export function reindeerPovPose(progressRaw: number, mirrored = false): ReindeerPovPose {
  const valid = Number.isFinite(progressRaw) ? progressRaw : 0;
  const progress = clamp01(valid);
  const dir: 1 | -1 = mirrored ? -1 : 1;

  const firstLegX = sweepLinearX(progress, LEG1_WINDOW.start, LEG1_WINDOW.end, dir);
  const headX = sweepLinearX(progress, HEAD_WINDOW.start, HEAD_WINDOW.end, dir);
  const secondLegX = sweepLinearX(progress, LEG2_WINDOW.start, LEG2_WINDOW.end, dir);

  const firstLegVisible = progress >= LEG1_WINDOW.start && progress <= LEG1_WINDOW.end;
  const headVisible = progress >= HEAD_WINDOW.start && progress <= HEAD_WINDOW.end;
  const secondLegVisible = progress >= LEG2_WINDOW.start && progress <= LEG2_WINDOW.end;

  // Curious reindeer eyes dart around (strictly internal, no body movement).
  const eyeGlance = Math.sin(progress * Math.PI * 5 + 0.4) * 0.8;
  // Silly blink twice during the insert.
  const blinkPhase = (progress * 3.2) % 1;
  const blink = blinkPhase > 0.86 ? Math.abs((blinkPhase - 0.93) / 0.07) : 1;
  const reindeerEyeOpen = Math.max(0.08, Math.min(1, blink));
  // Caption timeline (sound-only now, still deterministic).
  const captionPop = smoothstep(clamp01((progress - 0.34) / 0.12));
  const captionX = Math.max(0.2, Math.min(0.8, headX));

  return {
    progress,
    mirrored,
    direction: dir,
    firstLegX,
    headX,
    secondLegX,
    firstLegVisible,
    headVisible,
    secondLegVisible,
    headTilt: 0,
    eyeGlance,
    reindeerEyeOpen,
    captionPop,
    captionX,
  };
}

/* ====================================================================== */
/*                              DRAWING                                   */
/* ====================================================================== */

/** URL of the editable static POV picture (bundled as an asset by Vite). */
export const REINDEER_POV_IMAGE_URL = new URL(
  '../reindeer-pov-duck.svg',
  import.meta.url,
).href;

let cachedPovImage: HTMLImageElement | null = null;

/** Lazily created (and preloaded once) image of the static POV picture. */
function reindeerPovImage(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (!cachedPovImage) {
    const img = new Image();
    img.decoding = 'async';
    img.src = REINDEER_POV_IMAGE_URL;
    cachedPovImage = img;
  }
  return cachedPovImage;
}

// Start loading as soon as the module is used in a browser (long before the
// 10th reindeer duck triggers the insert).
if (typeof Image !== 'undefined') reindeerPovImage();

/**
 * Full-screen New Year slow-motion POV: what Ded Moroz sees from under a reindeer.
 * Draws the static wide picture (3x frame width) and drags it linearly across
 * the frame: left -> right for a normal reindeer, right -> left when mirrored.
 */
export function drawReindeerPovCutscene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  progress: number,
  mirrored = false,
): void {
  const p = reindeerPovPose(progress, mirrored);
  ctx.save();

  // Snow background while the picture is still loading (no sky, only snow).
  ctx.fillStyle = '#e3eef9';
  ctx.fillRect(0, 0, w, h);

  const img = reindeerPovImage();
  if (img && img.complete && img.naturalWidth > 0) {
    const pictureWidth = w * REINDEER_POV_IMAGE_WIDTH_FACTOR;
    const pictureX = reindeerPovImageOffset(p.progress, p.direction, w);
    // Strictly translational pan: only x changes, picture height equals frame.
    ctx.drawImage(img, pictureX, 0, pictureWidth, h);
  }

  // Soft vignette to focus on the comical reindeer.
  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    Math.min(w, h) * 0.32,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(2, 6, 16, 0.5)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}
