/**
 * Pure (DOM-free) rules of the «Ягодки-3D» mini-game.
 *
 * The game itself is a camera squat trainer: the CV controller (the same
 * detector + DuckGate as the main game) reports a deep squat, and every deep
 * squat credits the shared shop wallet with surfcoins. There is deliberately
 * no manual "add coin" path — the only way to earn is a measured deep squat.
 */

import { DUCK_DEEP_SW } from '../../src/duckGate';

/** Deep-squat threshold in shoulder widths (negative = shoulders down). */
export const SQUAT_DEEP_SW = DUCK_DEEP_SW;
/** A counted deep squat always gives this many surfcoins. */
export const COINS_PER_SQUAT = 1;
/** Minimal time between two counted squats (a real squat cycle is slower). */
export const BERRIES_MIN_SQUAT_GAP_MS = 350;
/** Share of the deep threshold where the "almost there" hint appears. */
export const SQUAT_ALMOST_RATIO = 0.4;
/** How long the "counted!" hint stays up after a deep squat. */
export const CELEBRATE_MS = 1200;

export type BerriesLang = 'ru' | 'en';

export interface CoinWalletPort {
  load(): number;
  save(balance: number): void;
}

export interface SquatResult {
  counted: boolean;
  coinsAdded: number;
  balance: number;
  count: number;
}

/** True when the measured shoulder dip reaches the deep-squat threshold. */
export function isDeepSquat(dy: number): boolean {
  return dy <= -SQUAT_DEEP_SW;
}

/** 0 = standing upright, 1 = at or below the deep-squat threshold. */
export function squatDepth(dy: number): number {
  const raw = -dy / SQUAT_DEEP_SW;
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(1, raw);
}

export type SquatHintKind =
  | 'noPose'
  | 'calibrating'
  | 'ready'
  | 'almost'
  | 'deep'
  | 'counted';

export interface SquatHintInput {
  poseValid: boolean;
  calibrating: boolean;
  dy: number;
  duckPending: boolean;
  nowMs: number;
  lastCountedAtMs: number | null;
}

export function squatHintKind(input: SquatHintInput): SquatHintKind {
  if (
    input.lastCountedAtMs !== null &&
    input.nowMs - input.lastCountedAtMs >= 0 &&
    input.nowMs - input.lastCountedAtMs < CELEBRATE_MS
  ) {
    return 'counted';
  }
  if (!input.poseValid) return 'noPose';
  if (input.calibrating) return 'calibrating';
  const depth = squatDepth(input.dy);
  if (depth >= 1) return 'deep';
  if (input.duckPending || depth >= SQUAT_ALMOST_RATIO) return 'almost';
  return 'ready';
}

export interface BerriesTexts {
  title: string;
  back: string;
  hudAria: string;
  hintNoPose: string;
  hintCalibrating: string;
  hintReady: string;
  hintAlmost: string;
  hintDeep: string;
  hintCounted: string;
  techniqueTitle: string;
  technique: string[];
  wallet: string;
  cameraStarting: string;
  cameraError: string;
  retry: string;
  shopCardBadge: string;
  shopCardTitle: string;
  shopCardDesc: string;
  shopCardBtn: string;
  shopCardBtnTitle: string;
}

const TEXTS: Record<BerriesLang, BerriesTexts> = {
  ru: {
    title: 'Ягодки-3D',
    back: 'Вернуться',
    hudAria: 'Засчитанные глубокие приседания',
    hintNoPose: 'Встань в кадр целиком — я тебя не вижу',
    hintCalibrating: 'Калибровка... стой ровно, руки вдоль тела',
    hintReady: 'Приседай глубже: каждое глубокое приседание = монетка ★',
    hintAlmost: 'Ещё чуть-чуть — и засчитаю!',
    hintDeep: 'Глубоко! Возвращайся вверх и повторяй',
    hintCounted: 'Засчитано! +{coins} ★',
    techniqueTitle: 'Техника приседания',
    technique: [
      'Встань ровно в кадре, ноги на ширине плеч',
      'Приседай вниз до глубокого приседа, таз назад',
      'Глубокий присед засчитывается как монетка ★',
      'Вернись вверх — и можно приседать снова',
    ],
    wallet: '★ {coins}',
    cameraStarting: 'Включаю камеру...',
    cameraError: 'Камера недоступна — разреши доступ и попробуй снова',
    retry: 'Повторить',
    shopCardBadge: 'Мини-игра',
    shopCardTitle: 'Как ещё поднять монеты',
    shopCardDesc:
      '«Ягодки-3D»: приседай перед камерой — каждое настоящее глубокое приседание приносит серфкоин в общий кошелёк.',
    shopCardBtn: 'Наприседать',
    shopCardBtnTitle: 'Приседай реально - зарабатывай технично!',
  },
  en: {
    title: 'Berries 3D',
    back: 'Back',
    hudAria: 'Counted deep squats',
    hintNoPose: 'Step into the frame — I cannot see you',
    hintCalibrating: 'Calibrating... stand still, arms down',
    hintReady: 'Squat deeper: every deep squat earns a coin ★',
    hintAlmost: 'Almost there — one more inch and I count it!',
    hintDeep: 'Deep! Stand back up and repeat',
    hintCounted: 'Counted! +{coins} ★',
    techniqueTitle: 'Squat technique',
    technique: [
      'Stand straight in the frame, feet shoulder-width apart',
      'Squat down deep, hips back',
      'A deep squat is counted as a coin ★',
      'Stand back up — then squat again',
    ],
    wallet: '★ {coins}',
    cameraStarting: 'Starting the camera...',
    cameraError: 'Camera unavailable — allow access and try again',
    retry: 'Retry',
    shopCardBadge: 'Mini-game',
    shopCardTitle: 'Another way to earn coins',
    shopCardDesc:
      '“Berries 3D”: squat in front of the camera — every real deep squat adds a surfcoin to the shared wallet.',
    shopCardBtn: 'Squat to earn',
    shopCardBtnTitle: 'Squat for real - earn with technique!',
  },
};

export function berriesTexts(lang: BerriesLang): BerriesTexts {
  return TEXTS[lang] ?? TEXTS.ru;
}

export function formatSquatCount(count: number): string {
  return `× ${Math.max(0, Math.floor(count))}`;
}

export function squatHintText(kind: SquatHintKind, lang: BerriesLang): string {
  const texts = berriesTexts(lang);
  switch (kind) {
    case 'noPose':
      return texts.hintNoPose;
    case 'calibrating':
      return texts.hintCalibrating;
    case 'ready':
      return texts.hintReady;
    case 'almost':
      return texts.hintAlmost;
    case 'deep':
      return texts.hintDeep;
    case 'counted':
      return texts.hintCounted.replace('{coins}', String(COINS_PER_SQUAT));
  }
}

/**
 * Session counter + wallet bridge. Coins only move when the CV controller
 * confirms a deep squat (`dy <= -SQUAT_DEEP_SW`); shallow attempts are
 * rejected without touching storage.
 */
export class SquatSession {
  count = 0;
  coinsEarned = 0;
  private wallet: number;
  private lastCountedAtMs: number | null = null;

  constructor(private readonly port: CoinWalletPort) {
    const loaded = port.load();
    this.wallet = Number.isFinite(loaded) ? Math.max(0, Math.floor(loaded)) : 0;
  }

  get balance(): number {
    return this.wallet;
  }

  get lastCountedAt(): number | null {
    return this.lastCountedAtMs;
  }

  /**
   * Award a deep squat detected at `nowMs`. Returns `counted: false` for
   * shallow dips and for duplicate triggers inside one squat cycle.
   */
  registerDeepSquat(dy: number, nowMs: number): SquatResult {
    const reject: SquatResult = {
      counted: false,
      coinsAdded: 0,
      balance: this.wallet,
      count: this.count,
    };
    if (!isDeepSquat(dy)) return reject;
    if (
      this.lastCountedAtMs !== null &&
      nowMs - this.lastCountedAtMs < BERRIES_MIN_SQUAT_GAP_MS
    ) {
      return reject;
    }

    this.count += 1;
    this.coinsEarned += COINS_PER_SQUAT;
    this.wallet += COINS_PER_SQUAT;
    this.lastCountedAtMs = nowMs;
    this.port.save(this.wallet);

    return {
      counted: true,
      coinsAdded: COINS_PER_SQUAT,
      balance: this.wallet,
      count: this.count,
    };
  }
}
