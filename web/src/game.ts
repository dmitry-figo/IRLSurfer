/**
 * HTML5 Canvas 3-Lane California Beach Surfer Arcade Runner.
 * Venice Beach & Pacific Coast Highway aesthetic:
 * Sun-bleached wooden boardwalk pier, rolling Pacific turquoise waves,
 * distant warm coastal cliffs & fan palm trees, warm golden California sun,
 * retro wood-grain longboard with water spray droplets, beach obstacles,
 * sparkling golden starfish, and mellow beach chimes / ocean whooshes.
 */

import { t } from './i18n';
import { Skin, isSkin, loadSkin, saveSkin, usesNewYearObstacles } from './skins';
import {
  HUD_H,
  HUD_X,
  HUD_Y,
  drawSkinMenu,
  drawSkinMenuButton,
  drawSkinMenuButtonHint,
  hitSkinMenu,
  hoverSkinMenuHint,
  hudScoreX,
  skinMenuLayout,
} from './skinMenu';
import { fxPalette, isWinterFxSkin } from './skinFx';
import { drawSurferHead } from './surferLook';
import { OBSTACLE_SIGN_KEYS, drawObstacleSign, type ObstacleSignKind } from './obstacleSigns';
import { levelForCoins, planRowForCoins } from './difficulty';
import {
  REINDEER_POV_DURATION_SEC,
  drawReindeerPovCutscene,
  readReindeerDucks,
  saveReindeerDucks,
  shouldShowReindeerPov,
} from './reindeerPov';
import {
  ShopState,
  ShopEntrySource,
  isItemOwned,
  loadShopState,
  loadWallet,
  saveWallet,
} from './shop';
import {
  drawHudPauseButton,
  hoverHudPause,
  hudPauseButtonRect,
  hudPauseHintRect,
  hudPauseHintText,
  hudPauseMode,
} from './hudPause';
import {
  drawReportShopButton,
  drawShopHoverButton,
  hoverReportShopEntry,
  hoverShopEntry,
  reportShopButtonRect,
  reportShopHintRect,
  SHOP_BTN_W,
  shopButtonRect,
} from './shopHud';
import type { HudRect } from './hudLayout';
import {
  SnowImpactSound,
  carveSoundForSkin,
  defeatSnowCrunchDue,
  reindeerKickDue,
  snowImpactSound,
} from './snowAudio';
import {
  HUD_PAUSE_SLOT_W,
  hudLevelSlots,
  hudScoreSlots,
  hoverSpeedHint,
  layoutHud,
  speedHintRect,
  speedPillRect,
} from './hudLayout';
import {
  DefeatAnimation,
  defeatAnimationFor,
  defeatPose,
  defeatSpeed,
  dizzyStars,
  impactSlideZ,
  reindeerBiteAmount,
  reindeerKickAmount,
  reindeerThrowDirection,
  sceneStillMoving,
  showsScorePanel,
} from './defeat';
import {
  TrackProjection,
  drawSnowfall,
  drawWinterSky,
  drawWinterTrack,
  trackProjectX,
  trackProjectY,
  trackScale,
} from './winter';
import { drawSantaPlayer, drawWinterObstacles, drawWinterOrnaments } from './winterActors';
import { drawAuroraSky, drawNorthernVillage } from './winterVillage';
import {
  drawSnowmanCollectibles,
  drawSnowmanObstacles,
  drawSnowmanPlayer,
  drawSnowWilds,
} from './snowmanActors';
import { drawMoscowOnSevenHills, drawNewYearSky } from './newyear';
import { drawDedMorozPlayer, drawNewYearGifts, drawSnowdriftMound } from './newyearActors';

export type Lane = -1 | 0 | 1;

/** Number of prizes (coins) making up one complete coin trail. */
export const COIN_TRAIL_SIZE = 3;

export enum ObstacleType {
  HIGH_BEAM = 'HIGH_BEAM',   // Must duck under (Surf Shack canopy awning)
  LOW_HURDLE = 'LOW_HURDLE', // Must jump over (Driftwood log / Beach volleyball net)
  TALL_BLOCK = 'TALL_BLOCK', // Must dodge to another lane (Lifeguard tower / Surfboard rack)
}

export interface Obstacle {
  id: number;
  lane: Lane;
  type: ObstacleType;
  z: number; // 0 (horizon) to 1.0 (player position)
  cleared: boolean;
  /** Absorbed by the Super-Surf shield: hidden immediately (unlike cleared). */
  absorbed?: boolean;
  /** Art is drawn horizontally flipped; hint badges always stay direct. */
  mirrored?: boolean;
}

/** Depth Z at which the player character sits on the track. */
export const PLAYER_Z = 0.88;

/**
 * Depth layering against the hero: an obstacle at z > PLAYER_Z is closer to the
 * camera than the hero (already passed), so it is painted on top of the hero
 * and stays there until the end of its track.
 */
export function splitObstaclesByPlayerDepth<T extends { z: number }>(
  obstacles: T[],
): { behind: T[]; front: T[] } {
  const behind: T[] = [];
  const front: T[] = [];
  for (const obs of obstacles) {
    if (obs.z > PLAYER_Z) front.push(obs);
    else behind.push(obs);
  }
  return { behind, front };
}

export interface Coin {
  id: number;
  lane: Lane;
  z: number;
  collected: boolean;
  /** Coin trail (set of coins) this coin belongs to. */
  trailId?: number;
  /** How many coins make up the full set (defaults to 1 for a lone coin). */
  trailSize?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
  life: number;
  maxLife: number;
  scale: number;
  vy: number;
}

export interface GameOptions {
  soundEnabled?: boolean;
}

/** Duration (seconds) of the level-up congratulation insert (pause + fanfare). */
export const LEVEL_UP_CELEBRATION_SEC = 4.0;

export class GameState {
  score: number = 0;
  highScore: number = 0;
  coins: number = 0;
  speed: number = 0.55;
  speedMultiplier: number = 0.5;
  isGameOver: boolean = false;
  isPaused: boolean = false;
  isNewHighScore: boolean = false;

  // Level-up congratulation insert: pauses the run for a few seconds with a
  // victorious melody, fireworks, applause and an approving whistle, then the
  // run continues automatically.
  level: number = 1;
  celebrationLevel: number = 0;
  celebrationRemaining: number = 0;

  // New Year slow-motion POV insert: every 10th duck under a reindeer pauses
  // the run, shows the cutscene with the «ыэЭ???» voice, then auto-resumes.
  reindeerDucks: number = 0;
  reindeerPovRemaining: number = 0;
  /** Art of the reindeer that triggered the insert was mirrored (sweeps right -> left). */
  reindeerPovMirrored: boolean = false;

  // Player state
  targetLane: Lane = 0;
  currentLaneX: number = 0; // Continuous x for smooth lerp (-1 to 1)

  // Vertical movement (Jump)
  isJumping: boolean = false;
  jumpY: number = 0; // 0 to 1 elevation
  jumpVelocity: number = 0;
  /** Bonk: descending contact with a hurdle holds the descent at its top. */
  bonkHold: boolean = false;

  // Duck movement (Surf Tuck)
  isDucking: boolean = false;
  duckTimer: number = 0;

  // Super-Surf Wave Shield
  isHoverboardActive: boolean = false;
  hoverboardRemainingSec: number = 0;

  // Dynamic Series System (combo = consecutive fully collected coin trails)
  combo: number = 0;
  maxCombo: number = 0;
  jumpsPerformed: number = 0;
  ducksPerformed: number = 0;
  obstaclesCleared: number = 0;
  screenShake: number = 0;

  // Visual skin: drives colors of popup labels and special effects
  skin: Skin = 'classic';

  // Defeat pause: scene stays frozen ~3 s before the score panel appears
  defeatKind: DefeatAnimation = 'none';
  defeatElapsed: number = 0;
  /** Art of the obstacle that caused the defeat was mirrored (reindeer kicks right). */
  defeatMirrored: boolean = false;
  /** Id of the obstacle that caused the defeat (only that reindeer kicks/bites). */
  defeatObstacleId: number | null = null;

  // Entities
  obstacles: Obstacle[] = [];
  coinsList: Coin[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];

  // Internal counters
  private _nextEntityId = 1;
  private _spawnTimer = 0;
  private _coinTrailSpawned = false;
  private _coinTrails = new Map<number, { total: number; collected: number }>();

  // Tracks the last pause state so releasing any pause re-reads the duck counter.
  private _wasPaused = false;

  // Unpersisted demo run (Masterclass): progress is shown in the HUD for show
  // but never written to storage, and is rolled back on exit.
  private _unpersisted = false;
  private _unpersistedSnapshot: {
    score: number;
    isNewHighScore: boolean;
    celebrationLevel: number;
    celebrationRemaining: number;
    isPaused: boolean;
  } | null = null;

  // Constants
  // Apex height = v0^2 / (2|g|): v0 = 2.4 * sqrt(1.1) gives +10% height over
  // the original 2.4 / 6.5 tuning while keeping gravity (and thus the feel).
  readonly JUMP_INITIAL_VELOCITY = 2.4 * Math.sqrt(1.1);
  readonly GRAVITY = -6.5;
  /** Height above which a hurdle is cleared (bonk holds the descent here). */
  readonly JUMP_CLEAR_HEIGHT = 0.22;
  /** Obstacle collision zone in depth Z (narrowed for fairer timing). */
  readonly COLLISION_Z_MIN = 0.86;
  readonly COLLISION_Z_MAX = 0.95;
  readonly DUCK_DURATION = 0.8;
  readonly HOVERBOARD_DURATION = 10.0;
  readonly LERP_SPEED = 14.0;

  onRestart?: () => void;

  constructor() {
    this.loadHighScore();
    // The surfcoin wallet lives in storage and survives restarts/reloads.
    this.coins = loadWallet();
    this.level = levelForCoins(this.coins);
    // The reindeer duck total is persistent: every 10th duck of the whole
    // career (not just the current run) shows the POV insert.
    this.syncReindeerDucks();
  }

  /**
   * Re-reads the persistent reindeer duck counter from storage. Storage is the
   * single source of truth: called on start, restart and whenever a pause is
   * released, so a stale in-memory value never overwrites an external change.
   */
  syncReindeerDucks(): void {
    const stored = readReindeerDucks();
    if (stored !== null) this.reindeerDucks = stored;
  }

  /** Re-reads the wallet balance from storage (shop purchase / external change). */
  syncWallet(balance?: number): void {
    this.coins = balance === undefined ? loadWallet() : Math.max(0, Math.floor(balance));
    this.level = levelForCoins(this.coins);
  }

  /** 0..1 progress of the reindeer-duck POV insert (0 when inactive). */
  get reindeerPovProgress(): number {
    if (this.reindeerPovRemaining <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.reindeerPovRemaining / REINDEER_POV_DURATION_SEC));
  }

  setSpeedMultiplier(multiplier: number): void {
    this.speedMultiplier = Math.max(0.5, Math.min(2.5, multiplier));
  }

  loadHighScore(): void {
    this.highScore = 0;
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem('irlsurfer_high_score');
        if (saved) {
          this.highScore = parseInt(saved, 10) || 0;
        }
      }
    } catch {
      // LocalStorage unavailable in sandbox
    }
  }

  /** True while Masterclass demo scoring is active (nothing is persisted). */
  get isUnpersisted(): boolean {
    return this._unpersisted;
  }

  /**
   * Enter the Masterclass demo mode: score, surfcoins, levels and the high
   * score keep growing in the HUD for show, but nothing is written to storage.
   */
  beginUnpersistedRun(): void {
    if (this._unpersisted) return;
    this._unpersisted = true;
    this._unpersistedSnapshot = {
      score: this.score,
      isNewHighScore: this.isNewHighScore,
      celebrationLevel: this.celebrationLevel,
      celebrationRemaining: this.celebrationRemaining,
      isPaused: this.isPaused,
    };
  }

  /**
   * Leave Masterclass demo mode: roll the HUD back to the real saved picture
   * (wallet, level, high score from storage; score and cutscene from the entry
   * snapshot) so inflated progress neither lingers nor survives a reload.
   */
  endUnpersistedRun(): void {
    const snapshot = this._unpersistedSnapshot;
    if (!this._unpersisted || !snapshot) return;
    this._unpersisted = false;
    this._unpersistedSnapshot = null;
    this.score = snapshot.score;
    this.isNewHighScore = snapshot.isNewHighScore;
    this.celebrationLevel = snapshot.celebrationLevel;
    this.celebrationRemaining = snapshot.celebrationRemaining;
    this.isPaused = snapshot.isPaused;
    this.coins = loadWallet();
    this.level = levelForCoins(this.coins);
    this.loadHighScore();
  }

  /** Writes the wallet to storage unless this is an unpersisted demo run. */
  persistWallet(): void {
    if (this._unpersisted) return;
    saveWallet(this.coins);
  }

  saveHighScore(): void {
    if (this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
      this.isNewHighScore = true;
      if (this._unpersisted) return;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('irlsurfer_high_score', this.highScore.toString());
        }
      } catch {
        // Ignore
      }
    }
  }

  restart(): void {
    this.score = 0;
    this.coins = loadWallet();
    this.level = levelForCoins(this.coins);
    this.celebrationLevel = 0;
    this.celebrationRemaining = 0;
    this.reindeerPovRemaining = 0;
    this.reindeerPovMirrored = false;
    this._wasPaused = false;
    this.syncReindeerDucks();
    this.speed = 0.55;
    this.isGameOver = false;
    this.isPaused = false;
    this.isNewHighScore = false;
    this.defeatKind = 'none';
    this.defeatElapsed = 0;
    this.defeatMirrored = false;
    this.defeatObstacleId = null;
    this.targetLane = 0;
    this.currentLaneX = 0;
    this.isJumping = false;
    this.jumpY = 0;
    this.jumpVelocity = 0;
    this.bonkHold = false;
    this.isDucking = false;
    this.duckTimer = 0;
    this.isHoverboardActive = false;
    this.hoverboardRemainingSec = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.jumpsPerformed = 0;
    this.ducksPerformed = 0;
    this.obstaclesCleared = 0;
    this.screenShake = 0;
    this.obstacles = [];
    this.coinsList = [];
    this._coinTrails.clear();
    this.particles = [];
    this.floatingTexts = [];
    this._spawnTimer = 0;
    this._coinTrailSpawned = false;
    this.onRestart?.();
  }

  moveLeft(): void {
    if (this.isGameOver || this.isPaused) return;
    if (this.targetLane > -1) {
      this.targetLane = (this.targetLane - 1) as Lane;
    }
  }

  moveRight(): void {
    if (this.isGameOver || this.isPaused) return;
    if (this.targetLane < 1) {
      this.targetLane = (this.targetLane + 1) as Lane;
    }
  }

  jump(): void {
    if (this.isGameOver) {
      // Restart only once the defeat pause has played out
      if (showsScorePanel(this.defeatElapsed)) this.restart();
      return;
    }
    if (this.isPaused) return;
    if (!this.isJumping) {
      this.isJumping = true;
      this.isDucking = false;
      this.duckTimer = 0;
      this.bonkHold = false;
      this.jumpVelocity = this.JUMP_INITIAL_VELOCITY;
    }
  }

  duck(): void {
    if (this.isGameOver || this.isPaused) return;
    if (this.isJumping) {
      // Fast fall when tucking in air
      this.jumpVelocity = -4.0;
    }
    this.isDucking = true;
    this.duckTimer = this.DUCK_DURATION;
  }

  activateHoverboard(): void {
    if (this.isGameOver || this.isPaused) return;
    this.isHoverboardActive = true;
    this.hoverboardRemainingSec = this.HOVERBOARD_DURATION;
    this.spawnFloatingText(t('float.shield'), 0, -50, fxPalette(this.skin).shieldLabel, 18);
  }

  addCombo(amount: number = 1): void {
    this.combo += amount;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
    }
    if (this.combo >= 1) {
      const colors = fxPalette(this.skin).comboColors;
      const color = colors[(Math.max(1, this.combo) - 1) % colors.length];
      this.spawnFloatingText(
        t('float.combo', { prizes: COIN_TRAIL_SIZE, trails: this.combo }),
        0,
        -110,
        color,
        20,
      );
    }
  }

  spawnFloatingText(
    text: string,
    x: number,
    y: number,
    color: string = '#ffffff',
    fontSize: number = 16,
  ): void {
    this.floatingTexts.push({
      id: this._nextEntityId++,
      text,
      x,
      y,
      color,
      fontSize,
      life: 0,
      maxLife: 0.9,
      scale: 1.3,
      vy: 45,
    });
  }

  update(dt: number): {
    collision: boolean;
    shieldAbsorbed: boolean;
    coinCollected: boolean;
    levelUp: number;
    celebrationEnded: boolean;
    reindeerPovStarted: boolean;
    reindeerPovEnded: boolean;
  } {
    const clampedDt = Math.max(0.0, Math.min(dt, 0.1));

    // Releasing any pause re-reads the duck counter from storage.
    if (this._wasPaused && !this.isPaused) this.syncReindeerDucks();
    this._wasPaused = this.isPaused;

    // Update Particles (celebratory confetti & sea spray) even during game over / pause
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * clampedDt * this.speedMultiplier;
      p.y += p.vy * clampedDt * this.speedMultiplier;
      p.life += clampedDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }

    // Update Floating Texts (fadeouts & celebratory popups) even during game over / pause
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= ft.vy * clampedDt;
      ft.life += clampedDt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
      }
    }

    // Congratulation insert: the scene stays frozen while fireworks, fanfare,
    // applause and the whistle play; afterwards the run continues by itself.
    if (this.celebrationRemaining > 0) {
      this.celebrationRemaining = Math.max(0, this.celebrationRemaining - clampedDt);
      if (this.celebrationRemaining <= 0) {
        this.celebrationRemaining = 0;
        this.celebrationLevel = 0;
        this.isPaused = false;
        this.screenShake = 0;
        this.syncReindeerDucks();
        return {
          collision: false,
          shieldAbsorbed: false,
          coinCollected: false,
          levelUp: 0,
          celebrationEnded: true,
          reindeerPovStarted: false,
          reindeerPovEnded: false,
        };
      }
      this.screenShake = 0;
      return {
        collision: false,
        shieldAbsorbed: false,
        coinCollected: false,
        levelUp: 0,
        celebrationEnded: false,
        reindeerPovStarted: false,
        reindeerPovEnded: false,
      };
    }

    // New Year POV insert: slow-motion reindeer cutscene freezes the run and
    // resumes by itself once the insert is over.
    if (this.reindeerPovRemaining > 0) {
      this.reindeerPovRemaining = Math.max(0, this.reindeerPovRemaining - clampedDt);
      if (this.reindeerPovRemaining <= 0) {
        this.reindeerPovRemaining = 0;
        this.isPaused = false;
        this.screenShake = 0;
        this.syncReindeerDucks();
        return {
          collision: false,
          shieldAbsorbed: false,
          coinCollected: false,
          levelUp: 0,
          celebrationEnded: false,
          reindeerPovStarted: false,
          reindeerPovEnded: true,
        };
      }
      this.screenShake = 0;
      return {
        collision: false,
        shieldAbsorbed: false,
        coinCollected: false,
        levelUp: 0,
        celebrationEnded: false,
        reindeerPovStarted: false,
        reindeerPovEnded: false,
      };
    }

    if (this.isGameOver || this.isPaused) {
      if (this.isGameOver) {
        const prevElapsed = this.defeatElapsed;
        this.defeatElapsed += clampedDt;
        // Impact slide-in: obstacles and coins glide a little further into the
        // hero so the contact is obvious before the scene freezes completely.
        // Generic crashes run 5x faster than the base timeline.
        const speedScale = defeatSpeed(this.defeatKind);
        const dz = impactSlideZ(prevElapsed * speedScale, this.defeatElapsed * speedScale);
        if (dz > 0) {
          for (const obs of this.obstacles) obs.z = Math.min(0.98, obs.z + dz);
          for (const coin of this.coinsList) coin.z = Math.min(1.04, coin.z + dz);
        }
      }
      this.screenShake = 0;
      return {
        collision: false,
        shieldAbsorbed: false,
        coinCollected: false,
        levelUp: 0,
        celebrationEnded: false,
        reindeerPovStarted: false,
        reindeerPovEnded: false,
      };
    }

    // Increase score with time: the cruise speed multiplier is not applied to
    // score (it only changes pace), so runs stay comparable across speeds.
    this.score += clampedDt * 10 * (1 + this.speed);
    this.speed = Math.min(1.2, 0.55 + this.score * 0.0003);

    // 1. Horizontal Lane Lerp Interpolation
    const laneDiff = this.targetLane - this.currentLaneX;
    this.currentLaneX += laneDiff * Math.min(1.0, this.LERP_SPEED * clampedDt);

    // 2. Vertical Jump Physics
    if (this.isJumping) {
      if (this.bonkHold) {
        // Bonk: the board rests on the hurdle top, descent is suspended.
        this.jumpVelocity = 0;
      } else {
        this.jumpY += this.jumpVelocity * clampedDt;
        this.jumpVelocity += this.GRAVITY * clampedDt;
        if (this.jumpY <= 0) {
          this.jumpY = 0;
          this.jumpVelocity = 0;
          this.isJumping = false;
        }
      }
    }

    // 3. Duck Timer (Surf Tuck)
    if (this.isDucking) {
      this.duckTimer -= clampedDt;
      if (this.duckTimer <= 0) {
        this.isDucking = false;
        this.duckTimer = 0;
      }
    }

    // 4. Super-Surf Shield Timer
    if (this.isHoverboardActive) {
      this.hoverboardRemainingSec -= clampedDt;
      if (this.hoverboardRemainingSec <= 0) {
        this.isHoverboardActive = false;
        this.hoverboardRemainingSec = 0;
      }
    }

    // 6. Screen Shake Decay
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - clampedDt * 3.5);
    }

    // 7. Spawn Obstacles and Coins
    // Prize trails spawn halfway between two obstacle rows, so coins always sit
    // in the empty stretch of track and never share a row with an obstacle.
    this._spawnTimer += clampedDt * (0.8 + this.speed) * this.speedMultiplier;
    if (this._spawnTimer >= 1.5) {
      this._spawnTimer = 0;
      this._coinTrailSpawned = false;
      this.spawnWave();
    } else if (!this._coinTrailSpawned && this._spawnTimer >= 0.75) {
      this._coinTrailSpawned = true;
      this.spawnCoinTrail();
    }

    // 10. Update Obstacles and check collisions
    let shieldAbsorbed = false;
    let collision = false;
    let clearedBonus = 0;
    let clearedMessageKey: string | null = null;
    let clearedMessageColor = '#ffffff';
    let reindeerPovStarted = false;
    let bonkSupport = false;

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.z += clampedDt * (0.45 + this.speed * 0.4) * this.speedMultiplier;

      // Check collision zone (player is at z = 0.88, corridor 0.86 - 0.95)
      if (!obs.cleared && obs.z >= this.COLLISION_Z_MIN && obs.z <= this.COLLISION_Z_MAX) {
        const laneDist = Math.abs(this.currentLaneX - obs.lane);
        if (laneDist < 0.55) {
          let hit = false;

          switch (obs.type) {
            case ObstacleType.HIGH_BEAM:
              if (!this.isDucking) {
                hit = true;
              }
              break;
            case ObstacleType.LOW_HURDLE: {
              // Descending contact (or already held) is a soft "bonk":
              // no hit, the descent is suspended at the clearance height
              // until the hurdle leaves the collision zone.
              const descending = this.jumpVelocity < 0 || this.bonkHold;
              if (!this.isJumping) {
                hit = true;
              } else if (this.jumpY < this.JUMP_CLEAR_HEIGHT) {
                if (descending) {
                  bonkSupport = true;
                  this.jumpY = this.JUMP_CLEAR_HEIGHT;
                  this.jumpVelocity = 0;
                } else {
                  hit = true; // still rising: late jump
                }
              } else if (descending && this.jumpY <= this.JUMP_CLEAR_HEIGHT + 1e-9) {
                // Already resting on the hurdle top from a previous bonk frame.
                bonkSupport = true;
              }
              break;
            }
            case ObstacleType.TALL_BLOCK:
              hit = true;
              break;
          }

          if (hit) {
            if (this.isHoverboardActive) {
              this.isHoverboardActive = false;
              this.hoverboardRemainingSec = 0;
              obs.cleared = true;
              obs.absorbed = true;
              shieldAbsorbed = true;
              this.screenShake = 0.5;
              this.createShieldAbsorptionParticles();
              this.spawnFloatingText(t('float.deflect'), 0, -60, fxPalette(this.skin).deflectLabel, 18);
            } else {
              collision = true;
              // Two obstacles in the corridor on the same frame: the first one
              // stays the crash cause (id / mirrored art must not be rewritten).
              if (!this.isGameOver) {
                this.isGameOver = true;
                this.defeatKind = defeatAnimationFor(this.skin, obs.type);
                this.defeatElapsed = 0;
                this.defeatMirrored = obs.mirrored === true;
                this.defeatObstacleId = obs.id;
                this.screenShake = 0;
                this.combo = 0;
                this.saveHighScore();
              }
            }
          }
        }
      }

      // Safely cleared past player
      if (!obs.cleared && obs.z > 0.98) {
        obs.cleared = true;
        this.obstaclesCleared++;
        // Actions and bonuses only count obstacles the player actually dealt
        // with: leaps/tucks in the player's lane, carve blocks dodged sideways.
        const inLane = Math.abs(this.currentLaneX - obs.lane) < 0.55;
        if (!this.isGameOver) {
          const palette = fxPalette(this.skin);
          const multiplier = Math.max(1, this.combo);
          if (obs.type === ObstacleType.LOW_HURDLE && inLane) {
            this.jumpsPerformed++;
            clearedBonus += 30 * multiplier;
            if (clearedMessageKey === null) {
              clearedMessageKey = 'float.cleanLeap';
              clearedMessageColor = palette.cleanLeapLabel;
            }
          } else if (obs.type === ObstacleType.HIGH_BEAM && inLane) {
            this.ducksPerformed++;
            // New Year: the high beam is a reindeer across the track. Every
            // tenth duck under its belly triggers the slow-motion POV insert.
            if (this.skin === 'newyear') {
              // Read-modify-write: storage stays the source of truth, with the
              // in-memory counter as fallback when storage is unavailable.
              const stored = readReindeerDucks();
              const nextDucks = (stored === null ? this.reindeerDucks : stored) + 1;
              if (shouldShowReindeerPov(nextDucks)) {
                // Cycle limit reached: reset the counter in memory AND storage
                // so the next 10 ducks start a fresh cycle.
                this.reindeerDucks = 0;
                saveReindeerDucks(0);
                this.reindeerPovRemaining = REINDEER_POV_DURATION_SEC;
                this.reindeerPovMirrored = obs.mirrored === true;
                this.isPaused = true;
                reindeerPovStarted = true;
              } else {
                this.reindeerDucks = nextDucks;
                saveReindeerDucks(nextDucks);
              }
            }
            clearedBonus += 30 * multiplier;
            if (clearedMessageKey === null) {
              clearedMessageKey = 'float.perfectTuck';
              clearedMessageColor = palette.perfectTuckLabel;
            }
          } else if (obs.type === ObstacleType.TALL_BLOCK && !inLane) {
            clearedBonus += 40 * multiplier;
            if (clearedMessageKey === null) {
              clearedMessageKey = 'float.sweetCarve';
              clearedMessageColor = palette.sweetCarveLabel;
            }
          }
        }
      }

      if (obs.z > 1.1) {
        this.obstacles.splice(i, 1);
      }
    }

    // One merged message per frame: honest total bonus, never a stack of popups.
    if (clearedMessageKey !== null && clearedBonus > 0) {
      this.score += clearedBonus;
      this.spawnFloatingText(
        t(clearedMessageKey, { bonus: clearedBonus }),
        0,
        -75,
        clearedMessageColor,
        16,
      );
    }

    this.bonkHold = bonkSupport && this.isJumping;

    // 11. Update Coins (Golden Starfish)
    let coinCollected = false;
    let levelUp = 0;
    for (let i = this.coinsList.length - 1; i >= 0; i--) {
      const coin = this.coinsList[i];
      coin.z += clampedDt * (0.45 + this.speed * 0.4) * this.speedMultiplier;

      // A series breaks as soon as a coin is left behind uncollected.
      if (!coin.collected && coin.z > 0.96) {
        const trailKey = coin.trailId ?? coin.id;
        const st = this._coinTrailState(coin);
        if (st.collected < st.total) {
          this._coinTrails.delete(trailKey);
          this.combo = 0;
        }
      }

      if (!coin.collected && coin.z >= 0.80 && coin.z <= 0.96) {
        const laneDist = Math.abs(this.currentLaneX - coin.lane);
        if (laneDist < 0.5 && this.jumpY < 0.5) {
          coin.collected = true;
          coinCollected = true;
          this.coins += 1;
          // A collected surfcoin goes straight into the persistent wallet
          // (except in Masterclass demo mode, where nothing is saved).
          this.persistWallet();
          // Crossing a difficulty threshold triggers the congratulation insert:
          // pause the run, play the fanfare/fireworks, then auto-resume.
          const newLevel = levelForCoins(this.coins);
          if (newLevel > this.level && !this.isGameOver) {
            this.level = newLevel;
            this.celebrationLevel = newLevel;
            this.celebrationRemaining = LEVEL_UP_CELEBRATION_SEC;
            this.isPaused = true;
            levelUp = newLevel;
          }
          const trailKey = coin.trailId ?? coin.id;
          const st = this._coinTrailState(coin);
          st.collected += 1;
          const bonus = 50 * Math.max(1, this.combo);
          this.score += bonus;
          this.createCoinParticles(coin.lane);
          this.spawnFloatingText(`+${bonus}`, (coin.lane - this.currentLaneX) * 110, -45, fxPalette(this.skin).coinLabel, 17);
          // Series grows only when the whole coin set (trail) is complete.
          if (st.collected >= st.total) {
            this._coinTrails.delete(trailKey);
            this.addCombo(1);
          }
        }
      }

      if (coin.z > 1.1) {
        this.coinsList.splice(i, 1);
      }
    }

    return {
      collision,
      shieldAbsorbed,
      coinCollected,
      levelUp,
      celebrationEnded: false,
      reindeerPovStarted,
      reindeerPovEnded: false,
    };
  }

  private _coinTrailState(coin: Coin): { total: number; collected: number } {
    const trailKey = coin.trailId ?? coin.id;
    let st = this._coinTrails.get(trailKey);
    if (!st) {
      st = { total: coin.trailSize ?? (coin.trailId === undefined ? 1 : 3), collected: 0 };
      this._coinTrails.set(trailKey, st);
    }
    return st;
  }

  spawnWave(): void {
    // Difficulty is set by earned surfcoins (1 prize = 1 surfcoin): each level
    // defines its row shape, obstacles land on distinct random lanes.
    for (const planned of planRowForCoins(this.coins)) {
      this.obstacles.push({
        id: this._nextEntityId++,
        lane: planned.lane as Lane,
        type: planned.type as ObstacleType,
        z: 0.05,
        cleared: false,
        mirrored: planned.mirrored,
      });
    }
  }

  spawnCoinTrail(): void {
    const lanes: Lane[] = [-1, 0, 1];
    const coinLane = lanes[Math.floor(Math.random() * lanes.length)];
    const trailId = this._nextEntityId++;
    const trailSize = COIN_TRAIL_SIZE;
    this._coinTrails.set(trailId, { total: trailSize, collected: 0 });
    for (let c = 0; c < trailSize; c++) {
      this.coinsList.push({
        id: this._nextEntityId++,
        lane: coinLane,
        z: 0.05 + c * 0.06,
        collected: false,
        trailId,
        trailSize,
      });
    }
  }

  createShieldAbsorptionParticles(): void {
    const colors = fxPalette(this.skin).shieldParticles;
    for (let i = 0; i < 45; i++) {
      const angle = (i / 45) * Math.PI * 2;
      const speed = 140 + Math.random() * 180;
      this.particles.push({
        x: 0,
        y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 3 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  createCoinParticles(lane: Lane): void {
    const colors = fxPalette(this.skin).coinParticles;
    for (let i = 0; i < 14; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 80;
      this.particles.push({
        x: lane * 100,
        y: 0,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 50,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 2.5 + Math.random() * 2.5,
        life: 0,
        maxLife: 0.38,
      });
    }
  }

  createConfetti(): void {
    const colors = fxPalette(this.skin).confettiColors;
    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 220;
      this.particles.push({
        x: 0,
        y: -100,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 3 + Math.random() * 4,
        life: 0,
        maxLife: 1.2 + Math.random() * 0.8,
      });
    }
  }
}

/**
 * Web Audio Synthesized Sound Effects (Gentle, Mellow Beach Chimes & Ocean Waves)
 */
const SNOW_IMPACT_URLS: Record<SnowImpactSound, string> = {
  short: new URL('../sounds/sfxmint-snow-impact-06.mp3', import.meta.url).href,
  long: new URL('../sounds/sfxmint-snow-impact-01.mp3', import.meta.url).href,
};

export class SoundEffects {
  private ctx: AudioContext | null = null;
  enabled: boolean = true;
  private _sampleCache = new Map<string, AudioBuffer>();
  private _sampleLoading = new Map<string, Promise<AudioBuffer | null>>();
  private _noiseBuffer: AudioBuffer | null = null;

  get isMuted(): boolean {
    return !this.enabled;
  }

  set isMuted(value: boolean) {
    this.enabled = !value;
  }

  toggleMute(): boolean {
    this.enabled = !this.enabled;
    return this.isMuted;
  }

  resume(): void {
    this.initCtx();
    this.preloadSample(SNOW_IMPACT_URLS.short);
    this.preloadSample(SNOW_IMPACT_URLS.long);
  }

  /** Fetch and decode an audio sample once; safe to call repeatedly. */
  preloadSample(url: string): void {
    if (this._sampleCache.has(url) || this._sampleLoading.has(url)) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const promise = (async (): Promise<AudioBuffer | null> => {
        const res = await fetch(url);
        if (!res.ok) return null;
        const data = await res.arrayBuffer();
        return ctx.decodeAudioData(data);
      })().catch(() => {
        this._sampleLoading.delete(url);
        return null;
      });
      this._sampleLoading.set(url, promise);
      void promise.then((buffer) => {
        if (buffer) this._sampleCache.set(url, buffer);
      });
    } catch {
      // Suppress audio error
    }
  }

  private startSample(buffer: AudioBuffer, volume: number): void {
    if (!this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  private playSample(url: string, volume: number): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const cached = this._sampleCache.get(url);
      if (cached) {
        this.startSample(cached, volume);
        return;
      }
      this.preloadSample(url);
      const pending = this._sampleLoading.get(url);
      if (pending) {
        void pending.then((loaded) => {
          if (loaded && this.enabled && this.ctx) this.startSample(loaded, volume);
        });
      }
    } catch {
      // Suppress audio error
    }
  }

  /** Snow impact sample: short hit or long head-first fall. */
  playSnowImpact(kind: SnowImpactSound): void {
    this.playSample(SNOW_IMPACT_URLS[kind], 0.85);
  }

  initCtx(): void {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playJump(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Gentle mellow rising sunny chime
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(329.63, now); // E4
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.16); // E5
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Suppress audio error
    }
  }

  playDuck(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Soft mellow acoustic swoop
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // Suppress audio error
    }
  }

  playWhoosh(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Gentle ocean breeze / surf carving whoosh
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.08);
      filter.frequency.exponentialRampToValueAtTime(200, now + 0.18);
      filter.Q.setValueAtTime(1.5, now);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Suppress audio error
    }
  }

  /** White-noise burst with a moving filter — base texture for snow sounds. */
  private playNoiseBurst(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    peakGain: number,
    q: number = 1,
  ): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    filter.Q.setValueAtTime(q, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
  }

  /** Crisp squeaky snow under the board when carving in winter skins. */
  playSnowCarve(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.playNoiseBurst(0.15, 'bandpass', 1100, 2600, 0.09, 6);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(2100, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(1250, now + 0.14);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {
      // Suppress audio error
    }
  }

  playCoin(combo: number = 1): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Warm sunny beach marimba chime (Pentatonic G Major scale)
      const pentatonic = [
        392.0, 440.0, 493.88, 587.33, 659.25,
        783.99, 880.0, 987.77, 1174.66, 1318.51,
      ];
      const baseIdx = (Math.max(1, combo) - 1) % pentatonic.length;
      const f1 = pentatonic[baseIdx];
      const f2 = pentatonic[(baseIdx + 2) % pentatonic.length];

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(f1, now);
      osc2.frequency.setValueAtTime(f2, now + 0.04);

      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.ctx.destination);

      osc1.start(now);
      osc1.stop(now + 0.16);
      osc2.start(now + 0.04);
      osc2.stop(now + 0.24);
    } catch {
      // Suppress audio error
    }
  }

  playShieldAbsorb(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Resonant warm ocean chime with gentle bell decay
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(261.63, now + 0.35);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Suppress audio error
    }
  }

  playGameOver(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // Gentle mellow ocean wave swell receding
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.45);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    } catch {
      // Suppress audio error
    }
  }

  /** Simple synthesized tone with a soft attack and exponential decay. */
  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    freq: number,
    start: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  /** Shared white-noise buffer for claps, pops and applause. */
  private noiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this._noiseBuffer) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuffer = buffer;
    }
    return this._noiseBuffer;
  }

  /** Band-passed noise burst: firework crackle or a single clap. */
  private playFilteredNoise(
    ctx: AudioContext,
    start: number,
    duration: number,
    volume: number,
    freq: number,
    q: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.02, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(start);
    src.stop(start + duration + 0.02);
  }

  /** Firework burst: low boom + bright crackle + sparkle cascade. */
  private playFireworkPop(ctx: AudioContext, start: number, index: number): void {
    this.playFilteredNoise(ctx, start, 0.2, 0.22, 280 + index * 70, 0.7);
    this.playFilteredNoise(ctx, start + 0.02, 0.3, 0.13, 4200, 0.9);
    for (let i = 0; i < 5; i++) {
      this.playFilteredNoise(
        ctx,
        start + 0.09 + i * 0.06,
        0.035,
        0.07,
        5200 + Math.random() * 2200,
        1.5,
      );
    }
  }

  /** Stormy applause: dense stream of clap bursts swelling and fading. */
  playApplause(ctx: AudioContext, start: number): void {
    const claps = 52;
    const span = 2.8;
    for (let i = 0; i < claps; i++) {
      const offset = Math.random() * span;
      const t = start + offset;
      const swell = Math.sin((Math.PI * offset) / span);
      const volume = (0.05 + 0.12 * swell) * (0.65 + Math.random() * 0.35);
      this.playFilteredNoise(
        ctx,
        t,
        0.045 + Math.random() * 0.05,
        volume,
        1500 + Math.random() * 2400,
        1.2,
      );
    }
  }

  /** Approving whistle: quick rising glide with vibrato, then a playful dip. */
  playWhistle(ctx: AudioContext, start: number): void {
    const whistle = (
      t: number,
      f0: number,
      f1: number,
      duration: number,
      volume: number,
    ): void => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(28, t);
      lfoGain.gain.setValueAtTime(35, t);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + duration * 0.85);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + duration + 0.02);
      lfo.start(t);
      lfo.stop(t + duration + 0.02);
    };
    whistle(start, 1250, 2350, 0.42, 0.14);
    whistle(start + 0.48, 2100, 1450, 0.34, 0.1);
  }

  /** Reindeer's puzzled voice «ыэЭ???»: nasal glide rising into a question. */
  playReindeerPovVoice(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // «ыэЭ» — vowels sliding up with cartoon nasal formants (two bandpasses).
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.setValueAtTime(126, now + 0.28);
      osc.frequency.linearRampToValueAtTime(196, now + 0.62);
      osc.frequency.exponentialRampToValueAtTime(392, now + 1.05);
      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.Q.setValueAtTime(3.5, now);
      f1.frequency.setValueAtTime(320, now);
      f1.frequency.linearRampToValueAtTime(520, now + 0.62);
      f1.frequency.linearRampToValueAtTime(820, now + 1.05);
      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.Q.setValueAtTime(5, now);
      f2.frequency.setValueAtTime(1150, now);
      f2.frequency.linearRampToValueAtTime(1900, now + 1.05);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.34, now + 0.06);
      gain.gain.setValueAtTime(0.3, now + 0.95);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.12);
      osc.connect(f1);
      osc.connect(f2);
      f1.connect(gain);
      f2.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.15);

      // Goofy second voice a hair lower under the main yelp.
      this.playTone(ctx, 'triangle', 96, now + 0.02, 1.0, 0.16);

      // «???» — three rising questioning blips.
      [0, 1, 2].forEach((i) => {
        const t = now + 1.28 + i * 0.2;
        const freq = 420 + i * 120;
        const q = ctx.createOscillator();
        const qg = ctx.createGain();
        q.type = 'sine';
        q.frequency.setValueAtTime(freq, t);
        q.frequency.exponentialRampToValueAtTime(freq * 1.45, t + 0.16);
        qg.gain.setValueAtTime(0.0001, t);
        qg.gain.linearRampToValueAtTime(0.16, t + 0.02);
        qg.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        q.connect(qg);
        qg.connect(ctx.destination);
        q.start(t);
        q.stop(t + 0.2);
      });

      // Slow-motion airy whoosh underneath the voice.
      this.playFilteredNoise(ctx, now, 2.6, 0.07, 700, 0.5);
    } catch {
      // Suppress audio error
    }
  }

  /** Level-up insert: victorious fanfare, fireworks, stormy applause, whistle. */
  playLevelUpCelebration(): void {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Victorious melody: bright rising C-major fanfare + held chord.
      const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      melody.forEach((freq, i) => {
        const t = now + i * 0.13;
        this.playTone(ctx, 'triangle', freq, t, 0.36, 0.2);
        this.playTone(ctx, 'sine', freq * 2, t, 0.26, 0.06);
      });
      [1046.5, 1318.5, 1567.98].forEach((freq) => {
        this.playTone(ctx, 'triangle', freq, now + 0.68, 1.15, 0.13);
      });
      this.playTone(ctx, 'sine', 261.63, now + 0.68, 1.15, 0.12);

      // Fireworks bursting across the insert.
      for (let i = 0; i < 5; i++) {
        this.playFireworkPop(ctx, now + 0.2 + i * 0.42, i);
      }

      // Stormy applause swelling under the fanfare.
      this.playApplause(ctx, now + 0.55);

      // Approving whistle at the peak of the applause.
      this.playWhistle(ctx, now + 1.25);
    } catch {
      // Suppress audio error
    }
  }
}

/**
 * California Beach Surfer Canvas Renderer and Game Controller.
 */
export class RunnerGame {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  readonly state: GameState;
  readonly sounds: SoundEffects;

  readonly virtualWidth: number = 800;
  readonly virtualHeight: number = 600;
  private dpr: number = 1;
  private _skin: Skin = 'classic';
  private _skinMenuOpen: boolean = false;
  /** Pointer position in virtual-canvas coordinates (null until the mouse moves). */
  private _hudPointer: { x: number; y: number } | null = null;
  /** Cached shop ownership (re-read from storage on every purchase / open). */
  private _shopState: ShopState = loadShopState();
  /** Last drawn «В магазин» hover button rect under the coins indicator. */
  private _hudShopRect: HudRect | null = null;
  private _reportShopRect: HudRect | null = null;
  private _reportShopHintRect: HudRect | null = null;
  private _hudPauseRect: HudRect | null = null;
  private _hudPauseHintRect: HudRect | null = null;

  /** Called when the player enters the shop from the HUD or the skin menu. */
  onOpenShop?: (source: ShopEntrySource) => void;
  /** Called when a new difficulty level starts its congratulation insert. */
  onLevelUp?: (level: number) => void;
  /** Called when the level-up insert is over and the run auto-resumes. */
  onCelebrationEnd?: () => void;
  /** Called when the New Year reindeer-duck POV insert starts. */
  onReindeerPovStart?: () => void;
  /** Called when the reindeer-duck POV insert is over and the run resumes. */
  onReindeerPovEnd?: () => void;

  /** Called when the HUD pause/play button is clicked (same as the P hotkey). */
  onHudPauseClick?: () => void;

  speedMultiplier: number = 1.0;

  get skin(): Skin {
    return this._skin;
  }

  /** True while the skin dropdown under the scoreboard is open. */
  get skinMenuOpen(): boolean {
    return this._skinMenuOpen;
  }

  /** True while the level-up congratulation insert is on screen. */
  get isCelebrating(): boolean {
    return this.state.celebrationRemaining > 0;
  }

  /** True while the New Year reindeer-duck POV insert is on screen. */
  get isReindeerPov(): boolean {
    return this.state.reindeerPovRemaining > 0;
  }

  setSkinMenuOpen(open: boolean): void {
    this._skinMenuOpen = open;
    if (this._animationFrameId !== null) this.render();
  }

  /**
   * True when a client-space point lands on an interactive on-canvas HUD
   * control (skin menu, shop entry, pause button). Touch swipes starting
   * there are treated as taps/clicks rather than gameplay gestures.
   */
  isHudControlAt(clientX: number, clientY: number): boolean {
    const point = this.canvasPoint({ clientX, clientY });
    if (!point) return true;
    const hit = hitSkinMenu(skinMenuLayout(), point.x, point.y);
    if (hit?.kind === 'button' || hit?.kind === 'item') return true;
    if (this._skinMenuOpen) return true;
    const shopRect = this._hudShopRect;
    if (
      shopRect &&
      point.x >= shopRect.x &&
      point.x <= shopRect.x + shopRect.w &&
      point.y >= shopRect.y &&
      point.y <= shopRect.y + shopRect.h
    ) {
      return true;
    }
    if (
      this._reportShopRect &&
      this._reportShopHintRect &&
      hoverReportShopEntry(this._reportShopRect, this._reportShopHintRect, point.x, point.y)
    ) {
      return true;
    }
    if (
      this._hudPauseRect !== null &&
      this._hudPauseHintRect !== null &&
      hoverHudPause(this._hudPauseRect, this._hudPauseHintRect, point.x, point.y)
    ) {
      return true;
    }
    return false;
  }

  /** Reloads shop ownership/wallet from storage and syncs the HUD wallet. */
  refreshShopState(): void {
    this._shopState = loadShopState();
    this.state.syncWallet(this._shopState.wallet);
    if (this._animationFrameId !== null) this.render();
  }

  isSkinOwned(skin: Skin): boolean {
    return isItemOwned(this._shopState, skin);
  }

  /**
   * Switch the visual skin live and persist the choice. Skin management lives
   * entirely in the game: the gesture/message controller knows nothing of it.
   * Only skins that are bought or gifted may be selected.
   */
  setSkin(skin: Skin): void {
    if (!isSkin(skin)) return;
    if (!this.isSkinOwned(skin)) return;
    saveSkin(skin);
    this.state.skin = skin;
    if (this._skin === skin) return;
    this._skin = skin;
    if (this._animationFrameId !== null) this.render();
  }

  get isMuted(): boolean {
    return this.sounds.isMuted;
  }

  set isMuted(value: boolean) {
    this.sounds.isMuted = value;
  }

  toggleMute(): boolean {
    return this.sounds.toggleMute();
  }

  resumeAudio(): void {
    this.sounds.resume();
  }

  get onRestart(): (() => void) | undefined {
    return this.state.onRestart;
  }

  set onRestart(callback: (() => void) | undefined) {
    this.state.onRestart = callback;
  }

  restart(): void {
    this.state.restart();
  }

  /** Carving sound: squeaky snow on winter skins, breeze whoosh on classic. */
  playCarveSound(): void {
    if (carveSoundForSkin(this._skin) === 'snow') {
      this.sounds.playSnowCarve();
    } else {
      this.sounds.playWhoosh();
    }
  }

  private _animationFrameId: number | null = null;
  private _lastTimestamp: number = 0;
  private _trackOffset: number = 0;
  private _birds: Array<{ x: number; y: number; speed: number; size: number; phase: number }> = [];

  constructor(canvas: HTMLCanvasElement, options?: GameOptions) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Canvas 2D context not supported');
    }
    this.ctx = context;
    this.state = new GameState();
    // Restore the persisted shop state and skin: the game owns the whole
    // skin lifecycle, and an unowned skin is never selectable.
    this._shopState = loadShopState();
    this.state.syncWallet(this._shopState.wallet);
    const savedSkin = loadSkin();
    this._skin = isItemOwned(this._shopState, savedSkin) ? savedSkin : 'classic';
    if (this._skin !== savedSkin) saveSkin(this._skin);
    this.state.skin = this._skin;
    this.sounds = new SoundEffects();
    if (options?.soundEnabled !== undefined) {
      this.sounds.enabled = options.soundEnabled;
    }

    this.resize();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.resize());
    }

    this.initSeabirds();
    this.bindKeyboard();
    this.bindCanvasEvents();
  }

  resize(): void {
    this.dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;
    if (this.canvas) {
      this.canvas.width = Math.round(this.virtualWidth * this.dpr);
      this.canvas.height = Math.round(this.virtualHeight * this.dpr);
    }
  }

  private initSeabirds(): void {
    for (let i = 0; i < 4; i++) {
      this._birds.push({
        x: (i * 0.28) % 1.0,
        y: 0.05 + (i * 0.04),
        speed: 0.025 + (i * 0.01),
        size: 5 + i * 2,
        phase: i * 1.5,
      });
    }
  }

  setSpeedMultiplier(multiplier: number): void {
    this.speedMultiplier = Math.max(0.5, Math.min(2.5, multiplier));
    this.state.setSpeedMultiplier(this.speedMultiplier);
  }

  private bindKeyboard(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('keydown', (e) => {
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
          this.state.moveLeft();
          this.playCarveSound();
          break;
        case 'ArrowRight':
        case 'KeyD':
          this.state.moveRight();
          this.playCarveSound();
          break;
        case 'ArrowUp':
        case 'KeyW':
        case 'Space':
          e.preventDefault();
          this.state.jump();
          this.sounds.playJump();
          break;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          this.state.duck();
          this.sounds.playDuck();
          break;
        case 'KeyH':
          this.state.activateHoverboard();
          break;
      }
    });
  }

  /** Convert a pointer position to virtual-canvas coordinates (800x600). */
  private canvasPoint(ev: { clientX: number; clientY: number }): { x: number; y: number } | null {
    const rect =
      typeof this.canvas.getBoundingClientRect === 'function'
        ? this.canvas.getBoundingClientRect()
        : null;
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((ev.clientX - rect.left) / rect.width) * this.virtualWidth,
      y: ((ev.clientY - rect.top) / rect.height) * this.virtualHeight,
    };
  }

  private bindCanvasEvents(): void {
    if (!this.canvas || typeof this.canvas.addEventListener !== 'function') return;
    // Pointer hover drives the HUD hint chips (no hover, no hint).
    this.canvas.addEventListener('mousemove', (ev: MouseEvent) => {
      this._hudPointer = this.canvasPoint(ev);
    });
    this.canvas.addEventListener('mouseleave', () => {
      this._hudPointer = null;
    });
    this.canvas.addEventListener('click', (ev: MouseEvent) => {
      // Skin hat button in the scoreboard bar and its dropdown menu
      const point = this.canvasPoint(ev);
      if (point) {
        const hit = hitSkinMenu(skinMenuLayout(), point.x, point.y);
        if (hit?.kind === 'button') {
          this._skinMenuOpen = !this._skinMenuOpen;
          return;
        }
        if (hit?.kind === 'item') {
          this._skinMenuOpen = false;
          if (this.isSkinOwned(hit.skin)) {
            this.setSkin(hit.skin);
          } else {
            // Locked skin: a click opens the shop instead of selecting it.
            this.onOpenShop?.('skinMenu');
          }
          return;
        }
        if (this._skinMenuOpen) {
          this._skinMenuOpen = false;
          return;
        }
        // Hover-revealed «В магазин» button under the coins indicator.
        const shopRect = this._hudShopRect;
        if (
          shopRect &&
          point.x >= shopRect.x &&
          point.x <= shopRect.x + shopRect.w &&
          point.y >= shopRect.y &&
          point.y <= shopRect.y + shopRect.h
        ) {
          this.onOpenShop?.('hud');
          return;
        }
        // Cart button in the final report coins line (+ its hover tooltip).
        if (
          hoverReportShopEntry(
            this._reportShopRect,
            this._reportShopHintRect,
            point.x,
            point.y,
          )
        ) {
          this.onOpenShop?.('gameOver');
          return;
        }
        // HUD pause / play button (same slot, two states).
        if (
          this._hudPauseRect !== null &&
          this._hudPauseHintRect !== null &&
          hoverHudPause(
            this._hudPauseRect,
            this._hudPauseHintRect,
            point.x,
            point.y,
          )
        ) {
          this.onHudPauseClick?.();
          return;
        }
      }
      if (this.state.isGameOver && showsScorePanel(this.state.defeatElapsed)) {
        this.state.restart();
      }
    });
  }

  start(): void {
    if (this._animationFrameId !== null) return;
    this._lastTimestamp = performance.now();
    this.loop = this.loop.bind(this);
    this._animationFrameId = requestAnimationFrame(this.loop);
  }

  stop(): void {
    if (this._animationFrameId !== null) {
      cancelAnimationFrame(this._animationFrameId);
      this._animationFrameId = null;
    }
  }

  private loop(now: number): void {
    const rawDt = (now - this._lastTimestamp) / 1000.0;
    const dt = Math.max(0.0, Math.min(rawDt, 0.1));
    this._lastTimestamp = now;

    const prevDefeatElapsed = this.state.defeatElapsed;
    const outcome = this.state.update(dt);
    if (outcome.coinCollected) {
      this.sounds.playCoin(this.state.combo);
    }
    if (outcome.shieldAbsorbed) {
      this.sounds.playShieldAbsorb();
    }
    if (outcome.levelUp > 0) {
      this.sounds.playLevelUpCelebration();
      this.onLevelUp?.(outcome.levelUp);
    }
    if (outcome.celebrationEnded) {
      this.onCelebrationEnd?.();
    }
    if (outcome.reindeerPovStarted) {
      this.sounds.playReindeerPovVoice();
      this.onReindeerPovStart?.();
    }
    if (outcome.reindeerPovEnded) {
      this.onReindeerPovEnd?.();
    }
    if (outcome.collision) {
      this.sounds.playGameOver();
      if (this.state.isNewHighScore) {
        this.state.createConfetti();
      }
    }
    if (
      this.state.isGameOver &&
      defeatSnowCrunchDue(
        this._skin,
        this.state.defeatKind,
        prevDefeatElapsed,
        this.state.defeatElapsed,
      )
    ) {
      const impact = snowImpactSound(this._skin, this.state.defeatKind);
      if (impact) this.sounds.playSnowImpact(impact);
    }
    if (
      this.state.isGameOver &&
      reindeerKickDue(this.state.defeatKind, prevDefeatElapsed, this.state.defeatElapsed)
    ) {
      // Short hoof strike: the reindeer's hind leg kicks the hero mid-flight.
      this.sounds.playSnowImpact('short');
    }

    if (
      (!this.state.isGameOver && !this.state.isPaused) ||
      (this.state.isGameOver &&
        sceneStillMoving(this.state.defeatElapsed * defeatSpeed(this.state.defeatKind)))
    ) {
      this._trackOffset =
        (this._trackOffset +
          dt * (1.2 + this.state.speed * 1.5) * this.speedMultiplier) %
        1.0;
    }

    // Update seabirds
    for (const bird of this._birds) {
      bird.x = (bird.x + dt * bird.speed) % 1.2;
    }

    this.render();
    this._animationFrameId = requestAnimationFrame(this.loop);
  }

  render(): void {
    const ctx = this.ctx;
    const w = this.virtualWidth;
    const h = this.virtualHeight;
    const now = performance.now();

    ctx.save();
    if (this.dpr !== 1 && typeof ctx.scale === 'function') {
      ctx.scale(this.dpr, this.dpr);
    }

    // Subtle natural camera sway on shield deflect
    if (!this.state.isGameOver && !this.state.isPaused && this.state.screenShake > 0 && typeof ctx.translate === 'function') {
      const shakeMag = Math.min(4, this.state.screenShake * 4);
      const sx = (Math.random() - 0.5) * shakeMag;
      const sy = (Math.random() - 0.5) * shakeMag;
      ctx.translate(sx, sy);
    }

    // Horizon line at 30% from top
    const horizonY = h * 0.30;
    const vanishX = w * 0.5;

    // Generic defeat choreography for every crash except the New Year reindeer:
    // impact lean, tumble over a low hurdle, bounce back from a high obstacle.
    const genericPose =
      this.state.isGameOver && this.state.defeatKind !== 'reindeer-throw'
        ? defeatPose(this.state.defeatKind, this.state.defeatElapsed)
        : null;
    const canTransform =
      typeof ctx.translate === 'function' && typeof ctx.rotate === 'function';
    const drawHero = (drawPlayer: () => void) => {
      const pose = genericPose;
      if (!pose) {
        drawPlayer();
        return;
      }
      const anchorX = this.getTrackX(this.state.currentLaneX, PLAYER_Z, w, vanishX);
      const anchorY = this.getTrackY(PLAYER_Z, h, horizonY);
      const dx = pose.x * w;
      const dy = -pose.y * h;
      const pivotY = anchorY - 14 + dy;
      const drawPosed = () => {
        if (!canTransform) {
          drawPlayer();
          return;
        }
        ctx.save();
        ctx.translate(dx, dy);
        ctx.translate(anchorX, anchorY - 14);
        ctx.rotate(pose.rotation);
        ctx.translate(-anchorX, -(anchorY - 14));
        drawPlayer();
        ctx.restore();
      };
      if (pose.buried > 0) {
        // Head-first in the snow: hide everything below the snow line and
        // cover it with a drift so only the legs with the board stick out.
        const crestY = anchorY + dy - 2;
        if (canTransform && typeof ctx.clip === 'function' && typeof ctx.rect === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, w, crestY);
          ctx.clip();
          drawPosed();
          ctx.restore();
        } else {
          drawPosed();
        }
        drawSnowdriftMound(ctx, anchorX + dx, anchorY + dy, w, pose.buried);
      } else {
        drawPosed();
      }
      if (pose.stars > 0) {
        const headDist = Math.max(44, h * 0.082);
        const headX = anchorX + dx + Math.sin(pose.rotation) * headDist;
        const headY = pivotY - Math.cos(pose.rotation) * headDist;
        this.drawDizzyStars(ctx, headX, headY, this.state.defeatElapsed, pose.stars);
      }
    };

    // Obstacles split into the far layer (behind the hero) and the near layer
    // (already passed the hero, painted on top of it until they leave track).
    const { behind: obstaclesBehind, front: obstaclesFront } = splitObstaclesByPlayerDepth(
      this.state.obstacles,
    );

    if (this._skin === 'christmas') {
      const proj: TrackProjection = {
        x: (lane, z, ww, vx) => this.getTrackX(lane, z, ww, vx),
        y: (z, hh, hy) => this.getTrackY(z, hh, hy),
        scale: (z) => this.getTrackScale(z),
      };
      // 1. Winter night sky, moon, snowy hills & distant Christmas town
      drawWinterSky(ctx, w, horizonY, now, -this.state.currentLaneX * 12);

      // 2. Snow-covered three-lane track, snowy meadows, forests & lanterns
      drawWinterTrack(ctx, w, h, horizonY, vanishX, now, this._trackOffset, proj);

      // 3. Hanging ornament collectibles
      drawWinterOrnaments(ctx, w, h, horizonY, vanishX, now, this.state.coinsList, proj);

      // 4. Festive obstacles (garland arch, gifts, Christmas tree)
      drawWinterObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesBehind, proj, false);

      // 5. Santa riding a snowboard with a snow spray trail
      drawHero(() => drawSantaPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj));

      // 5b. Passed obstacles pop to the top layer above the hero
      drawWinterObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesFront, proj, false);

      // 6. Snow spray / confetti particles
      this.drawParticles(ctx, w, h, horizonY, vanishX);

      // 7. Falling snow over the scene
      drawSnowfall(ctx, w, h, now);

      // 8. Floating popups
      this.drawFloatingTexts(ctx, w, h, horizonY, vanishX);
    } else if (this._skin === 'newyear') {
      const proj: TrackProjection = {
        x: (lane, z, ww, vx) => this.getTrackX(lane, z, ww, vx),
        y: (z, hh, hy) => this.getTrackY(z, hh, hy),
        scale: (z) => this.getTrackScale(z),
      };
      // 1. Festive night sky with salute bursts
      drawNewYearSky(ctx, w, horizonY, now, -this.state.currentLaneX * 12);

      // 2. Snowy Moscow on seven hills: Kremlin, Spasskaya tower, onion domes
      drawMoscowOnSevenHills(ctx, w, horizonY, now, -this.state.currentLaneX * 12);

      // 3. Snowy three-lane track, meadows & forests (no lanterns in New Year)
      drawWinterTrack(ctx, w, h, horizonY, vanishX, now, this._trackOffset, proj, false);

      // 4. Wrapped gift collectibles
      drawNewYearGifts(ctx, w, h, horizonY, vanishX, now, this.state.coinsList, proj);

      // New Year defeat scene: on a reindeer crash the road freezes while the
      // reindeer throws Ded Moroz by teeth, then kicks him into a snowdrift.
      const reindeerDefeat =
        this.state.isGameOver && this.state.defeatKind === 'reindeer-throw';
      const defeat = reindeerDefeat
        ? defeatPose(
            this.state.defeatKind,
            this.state.defeatElapsed,
            reindeerThrowDirection(this.state.defeatMirrored),
          )
        : null;
      const reindeerKick = reindeerDefeat
        ? reindeerKickAmount(this.state.defeatElapsed)
        : 0;
      const reindeerBite = reindeerDefeat ? reindeerBiteAmount(this.state.defeatElapsed) : 0;
      // Only the reindeer the player crashed into kicks and bites.
      const reindeerHitId = reindeerDefeat ? this.state.defeatObstacleId : null;

      // 5. Russian New Year obstacles: reindeer across the lane, sleigh with the Snow Maiden, tree
      drawWinterObstacles(
        ctx,
        w,
        h,
        horizonY,
        vanishX,
        now,
        obstaclesBehind,
        proj,
        usesNewYearObstacles(this._skin),
        reindeerKick,
        reindeerBite,
        reindeerHitId,
      );

      // 6. Ded Moroz riding a snowboard with a staff and snow spray
      const playerZ = PLAYER_Z;
      const playerBaseX = proj.x(this.state.currentLaneX, playerZ, w, vanishX);
      const playerGroundY = proj.y(playerZ, h, horizonY);
      const defeatPosePx = defeat
        ? {
            // Keep the hero on screen: a mirrored reindeer kicks him to the right,
            // the direct one to the left.
            dx: Math.max(
              -(playerBaseX - 42),
              Math.min(w - 42 - playerBaseX, defeat.x * w),
            ),
            dy: defeat.y * h,
            rotation: defeat.rotation,
            buried: defeat.buried,
          }
        : undefined;
      if (defeat && defeatPosePx && defeat.buried > 0) {
        // Buried head-first: clip everything below the snow line so neither
        // the head nor the torso shows — only legs and board stick out.
        const crestY = playerGroundY - 2;
        if (typeof ctx.clip === 'function' && typeof ctx.rect === 'function') {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, w, crestY);
          ctx.clip();
          drawDedMorozPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj, defeatPosePx);
          ctx.restore();
        } else {
          drawDedMorozPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj, defeatPosePx);
        }
        drawSnowdriftMound(
          ctx,
          playerBaseX + defeatPosePx.dx,
          playerGroundY,
          w,
          defeat.buried,
        );
      } else if (defeat && defeatPosePx) {
        // Reindeer throw in progress (lean, drag, small arc, big arc):
        // Ded Moroz must be drawn with the scripted pose, not the generic one.
        drawDedMorozPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj, defeatPosePx);
      } else {
        drawHero(() => drawDedMorozPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj));
      }

      // 6b. Passed obstacles pop to the top layer above Ded Moroz
      drawWinterObstacles(
        ctx,
        w,
        h,
        horizonY,
        vanishX,
        now,
        obstaclesFront,
        proj,
        usesNewYearObstacles(this._skin),
        reindeerKick,
        reindeerBite,
        reindeerHitId,
      );

      // 7. Snow spray / confetti particles
      this.drawParticles(ctx, w, h, horizonY, vanishX);

      // 8. Falling snow over the scene
      drawSnowfall(ctx, w, h, now);

      // 9. Floating popups
      this.drawFloatingTexts(ctx, w, h, horizonY, vanishX);
    } else if (this._skin === 'winter') {
      const proj: TrackProjection = {
        x: (lane, z, ww, vx) => this.getTrackX(lane, z, ww, vx),
        y: (z, hh, hy) => this.getTrackY(z, hh, hy),
        scale: (z) => this.getTrackScale(z),
      };
      // 1. Polar aurora night sky
      drawAuroraSky(ctx, w, horizonY, now, -this.state.currentLaneX * 12);

      // 2. Northern Russian village on three hills: church with onion domes,
      //    warm cozy houses, chimney smoke, well, woman with a yoke, kids on the pond
      drawNorthernVillage(ctx, w, horizonY, now, -this.state.currentLaneX * 12);

      // 3. Snowy three-lane track, meadows & forests (no lanterns in Winter)
      drawWinterTrack(ctx, w, h, horizonY, vanishX, now, this._trackOffset, proj, false);

      // 4. Sparkling snowdrifts near the frame edges & marsh cattails
      drawSnowWilds(ctx, w, h, horizonY, vanishX, now, this._trackOffset, proj);

      // 5. Snowman collectibles: mitten, pom-pom beanie and sock
      drawSnowmanCollectibles(ctx, w, h, horizonY, vanishX, now, this.state.coinsList, proj);

      // 6. Winter obstacles: snow boulders to jump, semicircular ice-brick gates to duck,
      //    wind-bent pines to dodge
      drawSnowmanObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesBehind, proj);

      // 7. Snowman in a scarf, compact black Miami sunglasses and knitted SPORT hat
      drawHero(() => drawSnowmanPlayer(ctx, w, h, horizonY, vanishX, now, this.state, proj));

      // 7b. Passed obstacles pop to the top layer above the snowman
      drawSnowmanObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesFront, proj);

      // 8. Snow spray / confetti particles
      this.drawParticles(ctx, w, h, horizonY, vanishX);

      // 9. Falling snow over the scene
      drawSnowfall(ctx, w, h, now);

      // 10. Floating popups
      this.drawFloatingTexts(ctx, w, h, horizonY, vanishX);
    } else {
      // 1. Warm Golden Hour California Sky, Mountains, Palms & Sun
      this.drawSky(ctx, w, horizonY, vanishX, now);

      // 2. Pacific Ocean Waves on the sides & Sun-Bleached Wooden Pier Boardwalk
      this.drawTrack(ctx, w, h, horizonY, vanishX, now);

      // 3. Sparkling Golden Starfish Collectibles
      this.drawCoins(ctx, w, h, horizonY, vanishX, now);

      // 4. Beach Obstacles (Driftwood hurdle, Surf Shack awning, Lifeguard tower)
      this.drawObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesBehind);

      // 5. Retro Wood-Grain Longboard Surfer & Water Spray
      drawHero(() => this.drawPlayer(ctx, w, h, horizonY, vanishX, now));

      // 5b. Passed obstacles pop to the top layer above the surfer
      this.drawObstacles(ctx, w, h, horizonY, vanishX, now, obstaclesFront);

      // 6. Natural Ocean Spray Particles
      this.drawParticles(ctx, w, h, horizonY, vanishX);

      // 7. Floating Beach Popups
      this.drawFloatingTexts(ctx, w, h, horizonY, vanishX);
    }

    // 8. Sunset Run Summary Overlay (shown only after the defeat pause).
    // Drawn before the HUD so the final report never dims the scoreboard.
    this._reportShopRect = null;
    this._reportShopHintRect = null;
    if (this.state.isGameOver && showsScorePanel(this.state.defeatElapsed)) {
      this.drawGameOver(ctx, w, h);
    }

    // 9. Frosted Sea-Glass Glassmorphic Scoreboard HUD (always bright, even
    // while the final report is on screen)
    this.drawHUD(ctx, w);

    // 9.5 Level-up congratulation insert (fireworks + banner over the paused scene)
    if (this.state.celebrationRemaining > 0) {
      this.drawLevelUpCelebration(ctx, w, h);
    }

    // 10. Skin dropdown (always on top of the scene and the summary overlay)
    drawSkinMenu(
      ctx,
      skinMenuLayout(),
      this._skin,
      this._skinMenuOpen,
      (skin) => this.isSkinOwned(skin),
    );

    // 11. New Year slow-motion POV insert (every 10th duck under a reindeer)
    if (this.state.reindeerPovRemaining > 0) {
      drawReindeerPovCutscene(
        ctx,
        w,
        h,
        this.state.reindeerPovProgress,
        this.state.reindeerPovMirrored,
      );
    }

    ctx.restore();
  }

  /** Level-up insert overlay: fireworks bursts + congratulation banner. */
  private drawLevelUpCelebration(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const remaining = this.state.celebrationRemaining;
    if (remaining <= 0) return;
    const elapsed = LEVEL_UP_CELEBRATION_SEC - remaining;
    const fadeOut = Math.min(1, remaining / 0.45);
    const colors = ['#fbbf24', '#f472b6', '#38bdf8', '#a3e635', '#fb923c', '#c084fc'];
    const bursts = [
      { x: 0.16, y: 0.3, start: 0.05, scale: 0.95 },
      { x: 0.84, y: 0.26, start: 0.35, scale: 1.05 },
      { x: 0.3, y: 0.62, start: 0.7, scale: 0.85 },
      { x: 0.7, y: 0.58, start: 1.0, scale: 0.9 },
      { x: 0.5, y: 0.16, start: 1.35, scale: 1.1 },
      { x: 0.12, y: 0.78, start: 1.7, scale: 0.75 },
      { x: 0.88, y: 0.76, start: 2.0, scale: 0.8 },
    ];

    ctx.save();
    bursts.forEach((burst, index) => {
      const age = elapsed - burst.start;
      if (age <= 0 || age >= 1.25) return;
      const progress = age / 1.25;
      const radius = (18 + progress * 96) * burst.scale;
      const alpha = (1 - progress) * (1 - progress) * fadeOut;
      const color = colors[index % colors.length];
      const bx = w * burst.x;
      const by = h * burst.y;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2 * i) / 16 + index * 0.4;
        const inner = radius * 0.35;
        const outer = radius * (0.88 + ((i * 7 + index) % 3) * 0.06);
        ctx.beginPath();
        ctx.moveTo(bx + Math.cos(angle) * inner, by + Math.sin(angle) * inner);
        ctx.lineTo(bx + Math.cos(angle) * outer, by + Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(1.5, radius * 0.12 * (1 - progress)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      for (let i = 0; i < 12; i++) {
        const angle = (Math.PI * 2 * i) / 12 + index * 0.7;
        const dist = radius * (1.02 + 0.08 * ((i % 3) - 1));
        ctx.beginPath();
        ctx.arc(
          bx + Math.cos(angle) * dist,
          by + Math.sin(angle) * dist,
          2.4 * (1 - progress) + 0.6,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;

    // Congratulation banner popping in at the centre of the screen.
    const popIn = Math.min(1, elapsed / 0.28);
    const scale = 0.72 + 0.28 * (1 - Math.pow(1 - popIn, 3));
    ctx.globalAlpha = Math.min(1, popIn) * fadeOut;
    ctx.save();
    ctx.translate(w * 0.5, h * 0.42);
    ctx.scale(scale, scale);
    const bw = Math.min(520, w * 0.78);
    const bh = 128;
    const grad = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
    grad.addColorStop(0, 'rgba(255, 246, 214, 0.96)');
    grad.addColorStop(1, 'rgba(255, 214, 112, 0.96)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 24);
    } else {
      ctx.rect(-bw / 2, -bh / 2, bw, bh);
    }
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c2d12';
    ctx.font = 'bold 36px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(t('levelUp.title', { level: this.state.celebrationLevel }), 0, -18);
    ctx.fillStyle = '#9a3412';
    ctx.font = '600 20px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(t('levelUp.subtitle'), 0, 28);
    ctx.restore();
    ctx.restore();
  }

  private drawSky(
    ctx: CanvasRenderingContext2D,
    w: number,
    horizonY: number,
    vanishX: number,
    now: number,
  ): void {
    // 1. Rich Pacific Golden Hour Gradient:
    // Deep Pacific oceanic blue -> vibrant coastal azure -> golden peach -> sunset yellow
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, '#0284c7');     // Deep Pacific blue
    skyGrad.addColorStop(0.38, '#38bdf8');  // Coastal sky azure
    skyGrad.addColorStop(0.72, '#fed7aa');  // Golden peach
    skyGrad.addColorStop(1.0, '#fef08a');   // Sunset golden yellow
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY);

    // 2. Radiant California Sun with layered soft corona & specular glow
    const sunX = vanishX + Math.sin(now * 0.0002) * 20;
    const sunY = horizonY - 16;
    const sunRadius = 28;

    ctx.save();
    // Wide warm ambient corona
    const outerCorona = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 110);
    outerCorona.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
    outerCorona.addColorStop(0.35, 'rgba(254, 215, 170, 0.28)');
    outerCorona.addColorStop(0.75, 'rgba(245, 158, 11, 0.1)');
    outerCorona.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = outerCorona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
    ctx.fill();

    // Mid warm radiant corona
    const midCorona = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 55);
    midCorona.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    midCorona.addColorStop(0.4, 'rgba(254, 240, 138, 0.6)');
    midCorona.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = midCorona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 55, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright golden sun core
    const sunCoreGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunRadius);
    sunCoreGrad.addColorStop(0, '#ffffff');
    sunCoreGrad.addColorStop(0.45, '#fef08a');
    sunCoreGrad.addColorStop(0.85, '#fbbf24');
    sunCoreGrad.addColorStop(1.0, '#f59e0b');
    ctx.fillStyle = sunCoreGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Distant warm coastal mountain ridges (Malibu / Big Sur coastline)
    const distantParallax = -this.state.currentLaneX * 12;
    ctx.save();

    // Far mountain bluffs (soft warm terra-cotta with atmospheric haze)
    ctx.fillStyle = '#9a3412';
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(0, horizonY - 26);
    ctx.quadraticCurveTo(w * 0.16 + distantParallax * 0.7, horizonY - 50, w * 0.34 + distantParallax * 0.7, horizonY - 28);
    ctx.quadraticCurveTo(w * 0.52 + distantParallax * 0.7, horizonY - 44, w * 0.70 + distantParallax * 0.7, horizonY - 22);
    ctx.quadraticCurveTo(w * 0.86 + distantParallax * 0.7, horizonY - 46, w + 40, horizonY - 20);
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();

    // Mid-ground coastal cliffs
    ctx.fillStyle = '#78350f';
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(0, horizonY - 14);
    ctx.quadraticCurveTo(w * 0.22 + distantParallax, horizonY - 30, w * 0.44 + distantParallax, horizonY - 12);
    ctx.quadraticCurveTo(w * 0.76 + distantParallax, horizonY - 32, w, horizonY - 10);
    ctx.lineTo(w, horizonY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 4. Swaying California fan palm trees along the coastline
    this.drawPalmTrees(ctx, w, horizonY, distantParallax, now);

    // 5. Gentle soaring seabirds / pelicans with natural wing physics
    this.drawSeabirds(ctx, w, horizonY, now);

    // 6. Horizon line with warm ocean shimmer
    ctx.save();
    const shimmerGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
    shimmerGrad.addColorStop(0, 'rgba(254, 240, 138, 0.2)');
    shimmerGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.85)');
    shimmerGrad.addColorStop(1, 'rgba(254, 240, 138, 0.2)');
    ctx.strokeStyle = shimmerGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w, horizonY);
    ctx.stroke();
    ctx.restore();
  }

  private drawPalmTrees(
    ctx: CanvasRenderingContext2D,
    w: number,
    horizonY: number,
    parallax: number,
    now: number,
  ): void {
    ctx.save();
    const palmPositions = [
      { x: w * 0.07, height: 42, lean: -0.15 },
      { x: w * 0.15, height: 32, lean: 0.1 },
      { x: w * 0.85, height: 36, lean: -0.12 },
      { x: w * 0.93, height: 46, lean: 0.18 },
    ];

    for (const palm of palmPositions) {
      const px = palm.x + parallax * 1.4;
      const py = horizonY;
      const sway = Math.sin(now * 0.0016 + palm.x) * 4;

      // Curved wooden palm trunk
      ctx.strokeStyle = '#5c320d';
      ctx.lineWidth = 3.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      const midX = px + palm.lean * 12 + sway * 0.4;
      const topX = px + palm.lean * 24 + sway;
      const topY = py - palm.height;
      ctx.quadraticCurveTo(midX, py - palm.height * 0.55, topX, topY);
      ctx.stroke();

      // Palm fronds crown (Deep Pacific emerald / warm palm green)
      ctx.lineWidth = 2.0;
      const frondAngles = [-1.0, -0.65, -0.3, 0.0, 0.35, 0.7, 1.05];
      for (const fa of frondAngles) {
        ctx.strokeStyle = Math.abs(fa) > 0.5 ? '#15803d' : '#166534';
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        const fLen = 16;
        const fx = topX + fa * fLen;
        const fy = topY + (1 - Math.abs(fa) * 0.35) * (Math.abs(fa) > 0.6 ? 7 : -5);
        ctx.quadraticCurveTo(topX + fa * (fLen * 0.55), topY - 7, fx, fy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawSeabirds(
    ctx: CanvasRenderingContext2D,
    w: number,
    horizonY: number,
    now: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (const bird of this._birds) {
      const bx = (bird.x * w) % (w + 40) - 20;
      const by = horizonY * bird.y;
      const wingSway = Math.sin(now * 0.0055 + bird.phase) * (bird.size * 0.38);

      ctx.beginPath();
      ctx.moveTo(bx - bird.size, by + wingSway);
      ctx.quadraticCurveTo(bx - bird.size * 0.5, by - wingSway * 0.7, bx, by);
      ctx.quadraticCurveTo(bx + bird.size * 0.5, by - wingSway * 0.7, bx + bird.size, by + wingSway);
      ctx.stroke();
    }
    ctx.restore();
  }

  private getTrackX(lane: number, z: number, w: number, vanishX: number): number {
    return trackProjectX(lane, z, w, vanishX);
  }

  private getTrackY(z: number, h: number, horizonY: number): number {
    return trackProjectY(z, h, horizonY);
  }

  private getTrackScale(z: number): number {
    return trackScale(z);
  }

  private drawTrack(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
    now: number,
  ): void {
    // 1. Deep Layered Pacific Ocean:
    // Pacific oceanic blue -> turquoise swells -> beach sea-glass teal
    const oceanGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    oceanGrad.addColorStop(0, '#0c4a6e');  // Deep Pacific horizon
    oceanGrad.addColorStop(0.45, '#0284c7'); // Rich Pacific azure
    oceanGrad.addColorStop(1.0, '#0f766e');  // Coastal sea-glass teal
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // 2. Glowing Golden Specular Sunbeam Refractions on Ocean
    const sunX = vanishX + Math.sin(now * 0.0002) * 20;
    ctx.save();
    for (let r = 0; r < 8; r++) {
      const rZ = 0.08 + r * 0.11;
      const ry = this.getTrackY(rZ, h, horizonY);
      const rSway = Math.sin(now * 0.003 + r * 1.5) * (14 * rZ);
      const rWidth = (35 + r * 20) * rZ;

      const glintGrad = ctx.createLinearGradient(sunX + rSway - rWidth, ry, sunX + rSway + rWidth, ry);
      glintGrad.addColorStop(0, 'rgba(254, 240, 138, 0)');
      glintGrad.addColorStop(0.5, `rgba(254, 240, 138, ${0.45 * (1 - rZ * 0.4)})`);
      glintGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = glintGrad;
      ctx.fillRect(sunX + rSway - rWidth, ry - 1.5, rWidth * 2, 3);
    }
    ctx.restore();

    // 3. Animated Translucent Ocean Wave Swells with Seafoam Crests
    ctx.save();
    for (let wave = 0; wave < 7; wave++) {
      const waveZ = ((wave * 0.14 + now * 0.00028) % 1.0);
      if (waveZ < 0.04) continue;
      const waveY = this.getTrackY(waveZ, h, horizonY);
      const waveAlpha = Math.sin(waveZ * Math.PI) * 0.55;

      // Swell body & white foam crest
      ctx.strokeStyle = `rgba(240, 253, 250, ${waveAlpha})`;
      ctx.lineWidth = Math.max(1.8, 5 * waveZ);

      // Left ocean wave swell
      const lLeft = 0;
      const lRight = this.getTrackX(-1.5, waveZ, w, vanishX);
      if (lRight > lLeft) {
        ctx.beginPath();
        const crestOffset = Math.sin(now * 0.0035 + wave * 1.2) * (10 * waveZ);
        ctx.moveTo(lLeft, waveY + crestOffset);
        ctx.quadraticCurveTo(lRight * 0.5, waveY - 6 * waveZ + crestOffset, lRight, waveY);
        ctx.stroke();

        // Seafoam spray specks
        if (waveZ > 0.3) {
          ctx.fillStyle = `rgba(255, 255, 255, ${waveAlpha * 0.8})`;
          for (let s = 0; s < 3; s++) {
            const sx = lLeft + (lRight - lLeft) * (0.3 + s * 0.25);
            const sy = waveY - 4 * waveZ + crestOffset + Math.sin(now * 0.008 + s) * 3;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(1, 2.5 * waveZ), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Right ocean wave swell
      const rLeft = this.getTrackX(1.5, waveZ, w, vanishX);
      const rRight = w;
      if (rRight > rLeft) {
        ctx.beginPath();
        const crestOffset = Math.cos(now * 0.0035 + wave * 1.2) * (10 * waveZ);
        ctx.moveTo(rLeft, waveY);
        ctx.quadraticCurveTo(rLeft + (rRight - rLeft) * 0.5, waveY - 6 * waveZ + crestOffset, rRight, waveY + crestOffset);
        ctx.stroke();

        // Seafoam spray specks
        if (waveZ > 0.3) {
          ctx.fillStyle = `rgba(255, 255, 255, ${waveAlpha * 0.8})`;
          for (let s = 0; s < 3; s++) {
            const sx = rLeft + (rRight - rLeft) * (0.2 + s * 0.28);
            const sy = waveY - 4 * waveZ + crestOffset + Math.cos(now * 0.008 + s) * 3;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(1, 2.5 * waveZ), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();

    // 4. Sun-bleached Wooden Boardwalk Pier with Realistic Plank Variations
    const leftEdgeTop = this.getTrackX(-1.5, 0, w, vanishX);
    const leftEdgeBottom = this.getTrackX(-1.5, 1, w, vanishX);
    const rightEdgeTop = this.getTrackX(1.5, 0, w, vanishX);
    const rightEdgeBottom = this.getTrackX(1.5, 1, w, vanishX);

    // Warm wooden plank boardwalk base fill
    const pierGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    pierGrad.addColorStop(0, '#78431b');   // Warm oak at horizon
    pierGrad.addColorStop(0.5, '#ad753b'); // Sun-bleached teak
    pierGrad.addColorStop(1.0, '#cda06a'); // Golden bleached wood foreground
    ctx.beginPath();
    ctx.moveTo(leftEdgeTop, horizonY);
    ctx.lineTo(rightEdgeTop, horizonY);
    ctx.lineTo(rightEdgeBottom, h);
    ctx.lineTo(leftEdgeBottom, h);
    ctx.closePath();
    ctx.fillStyle = pierGrad;
    ctx.fill();

    // 5. Individual Timber Planks with Tonal Variation, Seams & Nail Rivets
    ctx.save();
    const numPlanks = 22;
    const plankTones = ['#b47e43', '#8c5828', '#cda06a', '#a16834'];

    for (let i = 0; i < numPlanks; i++) {
      const zNorm = ((i + this._trackOffset) % numPlanks) / numPlanks;
      if (zNorm < 0.03 || zNorm > 0.98) continue;
      const nextZ = Math.min(0.99, zNorm + 0.95 / numPlanks);

      const py1 = this.getTrackY(zNorm, h, horizonY);
      const py2 = this.getTrackY(nextZ, h, horizonY);
      const plx1 = this.getTrackX(-1.5, zNorm, w, vanishX);
      const prx1 = this.getTrackX(1.5, zNorm, w, vanishX);
      const plx2 = this.getTrackX(-1.5, nextZ, w, vanishX);
      const prx2 = this.getTrackX(1.5, nextZ, w, vanishX);

      // Plank body with subtle tonal variation
      ctx.fillStyle = plankTones[i % plankTones.length];
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(plx1, py1);
      ctx.lineTo(prx1, py1);
      ctx.lineTo(prx2, py2);
      ctx.lineTo(plx2, py2);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1.0;

      // Deep plank seam shadow line
      ctx.strokeStyle = 'rgba(45, 25, 10, 0.55)';
      ctx.lineWidth = Math.max(1, 3 * zNorm);
      ctx.beginPath();
      ctx.moveTo(plx1, py1);
      ctx.lineTo(prx1, py1);
      ctx.stroke();

      // Top bevel specular highlight line
      ctx.strokeStyle = 'rgba(255, 248, 220, 0.25)';
      ctx.lineWidth = Math.max(0.6, 1.5 * zNorm);
      ctx.beginPath();
      ctx.moveTo(plx1, py1 - Math.max(0.8, 1.8 * zNorm));
      ctx.lineTo(prx1, py1 - Math.max(0.8, 1.8 * zNorm));
      ctx.stroke();

      // Iron nail rivets on both plank edges
      if (zNorm > 0.2) {
        const rivetRadius = Math.max(1, 2.2 * zNorm);
        const lOffset = (prx1 - plx1) * 0.04;
        const rOffset = (prx1 - plx1) * 0.96;

        // Dark iron rivet
        ctx.fillStyle = '#291e13';
        ctx.beginPath();
        ctx.arc(plx1 + lOffset, py1 + (py2 - py1) * 0.5, rivetRadius, 0, Math.PI * 2);
        ctx.arc(plx1 + rOffset, py1 + (py2 - py1) * 0.5, rivetRadius, 0, Math.PI * 2);
        ctx.fill();

        // Rivet specular metallic glint
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(plx1 + lOffset - 0.5, py1 + (py2 - py1) * 0.5 - 0.5, rivetRadius * 0.4, 0, Math.PI * 2);
        ctx.arc(plx1 + rOffset - 0.5, py1 + (py2 - py1) * 0.5 - 0.5, rivetRadius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Clean White Painted Lane Marks (Soft weathered paint)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([14, 18]);
    for (const laneDiv of [-0.5, 0.5]) {
      const topX = this.getTrackX(laneDiv, 0, w, vanishX);
      const bottomX = this.getTrackX(laneDiv, 1, w, vanishX);
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 7. Clean, Open-Concept Boardwalk Borders (Wide-open to Pacific Ocean)
    for (const laneDiv of [-1.5, 1.5]) {
      const topX = this.getTrackX(laneDiv, 0, w, vanishX);
      const bottomX = this.getTrackX(laneDiv, 1, w, vanishX);

      // Sleek outer timber curb edge
      ctx.strokeStyle = '#3d1d06';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();

      // Polished teak top-rail highlight
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();

      // Warm coastal sunlit inner bevel line
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.4)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      const bevelOffset = laneDiv < 0 ? 1.5 : -1.5;
      ctx.moveTo(topX + bevelOffset, horizonY);
      ctx.lineTo(bottomX + bevelOffset * 1.8, h);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawCoins(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
    now: number,
  ): void {
    ctx.save();
    for (const coin of this.state.coinsList) {
      if (coin.collected || coin.z < 0.05 || coin.z > 1.05) continue;

      const cx = this.getTrackX(coin.lane, coin.z, w, vanishX);
      const groundY = this.getTrackY(coin.z, h, horizonY);
      const s = this.getTrackScale(coin.z);
      const floatOffset = Math.sin(now * 0.005 + coin.id * 1.5) * (4 * s);
      const cy = groundY - 20 * s + floatOffset;
      const radius = Math.max(4.5, 17 * s);

      // 3D spin rotation
      const spinAngle = now * 0.0045 + coin.id * 1.2;
      const cosSpin = Math.cos(spinAngle);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(Math.max(0.18, Math.abs(cosSpin)), 1.0);

      // Ambient occlusion drop shadow on boardwalk
      ctx.fillStyle = 'rgba(60, 35, 15, 0.45)';
      this.drawStarShape(ctx, 4 * s, radius * 1.05, radius * 0.5);
      ctx.fill();

      // Shaded 3D golden starfish body
      const starGrad = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius);
      starGrad.addColorStop(0, '#fef08a'); // Warm golden center
      starGrad.addColorStop(0.5, '#fbbf24');
      starGrad.addColorStop(1.0, '#d97706'); // Deep amber edges
      ctx.fillStyle = starGrad;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 10 * s;
      this.drawStarShape(ctx, 0, radius, radius * 0.48);
      ctx.fill();

      // Raised arm ridges & center disc
      ctx.fillStyle = '#fef08a';
      ctx.shadowBlur = 0;
      this.drawStarShape(ctx, 0, radius * 0.58, radius * 0.28);
      ctx.fill();

      // Center starfish nodule
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, 2.5 * s), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Animated specular glint sparkles
      const sparkleAngle = now * 0.004 + coin.id;
      const sRadius = radius * 1.25;
      for (let s2 = 0; s2 < 3; s2++) {
        const a = sparkleAngle + (s2 * Math.PI * 2) / 3;
        const sx = cx + Math.cos(a) * sRadius * 0.8;
        const sy = cy + Math.sin(a) * sRadius * 0.5;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1, 2 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawStarShape(
    ctx: CanvasRenderingContext2D,
    offsetY: number,
    outerR: number,
    innerR: number,
  ): void {
    ctx.beginPath();
    const points = 5;
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r + offsetY;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  private drawObstacles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
    _now: number,
    obstacles: Obstacle[],
  ): void {
    ctx.save();
    for (const obs of obstacles) {
      if (obs.absorbed || obs.z < 0.02 || obs.z > 1.05) continue;

      const cx = this.getTrackX(obs.lane, obs.z, w, vanishX);
      const groundY = this.getTrackY(obs.z, h, horizonY);
      const s = this.getTrackScale(obs.z);
      const width = Math.max(10, (w * 0.24) * s);

      // Randomly mirrored art: flip the obstacle body around its lane centre.
      // The hint badge below is drawn after restoring, so it stays direct.
      if (obs.mirrored) {
        ctx.save();
        ctx.translate(cx, 0);
        ctx.scale(-1, 1);
        ctx.translate(-cx, 0);
      }

      let signY = -Infinity;
      let signKind: ObstacleSignKind = 'jump';

      switch (obs.type) {
        case ObstacleType.HIGH_BEAM: {
          // Beach Canopy Umbrella Awning / Hanging "SURF SHACK" sign (Must duck)
          const beamY = groundY - Math.max(24, 70 * s);
          const awningH = Math.max(8, 26 * s);

          // Support bamboo/weathered cedar poles with rope bindings
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = Math.max(1.8, 4 * s);
          ctx.beginPath();
          ctx.moveTo(cx - width * 0.5, groundY);
          ctx.lineTo(cx - width * 0.5, beamY);
          ctx.moveTo(cx + width * 0.5, groundY);
          ctx.lineTo(cx + width * 0.5, beamY);
          ctx.stroke();

          // Rope bindings on poles
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = Math.max(1, 2 * s);
          for (const px of [cx - width * 0.5, cx + width * 0.5]) {
            ctx.beginPath();
            ctx.moveTo(px - 3 * s, beamY + 6 * s);
            ctx.lineTo(px + 3 * s, beamY + 6 * s);
            ctx.stroke();
          }

          // Striped beach canopy awning (Pacific Coral & Vintage Cream)
          const numStripes = 6;
          const stripeW = width / numStripes;
          for (let s = 0; s < numStripes; s++) {
            ctx.fillStyle = s % 2 === 0 ? '#f97316' : '#fffbeb';
            const sx = cx - width * 0.5 + s * stripeW;
            ctx.fillRect(sx, beamY, stripeW, awningH);

            // Scalloped bottom fringe on awning
            ctx.beginPath();
            ctx.arc(sx + stripeW * 0.5, beamY + awningH, stripeW * 0.45, 0, Math.PI);
            ctx.fill();
          }

          // Weathered timber hanging "SURF SHACK" wooden sign
          const signH = Math.max(6, 18 * s);
          const boardY = beamY + awningH + 4 * s;
          const signW = width * 0.82;

          // Iron chain links holding the sign
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = Math.max(1, 1.8 * s);
          ctx.beginPath();
          ctx.moveTo(cx - signW * 0.35, beamY + awningH);
          ctx.lineTo(cx - signW * 0.35, boardY);
          ctx.moveTo(cx + signW * 0.35, beamY + awningH);
          ctx.lineTo(cx + signW * 0.35, boardY);
          ctx.stroke();

          // Timber board
          ctx.fillStyle = '#92400e';
          this.drawRoundedRect(ctx, cx - signW * 0.5, boardY, signW, signH, 3);
          ctx.fill();
          ctx.strokeStyle = '#5c320d';
          ctx.lineWidth = 1.2;
          this.drawRoundedRect(ctx, cx - signW * 0.5, boardY, signW, signH, 3);
          ctx.stroke();

          // "SURF SHACK ▼ DUCK ▼" hint badge on the timber board (high contrast)
          signY = boardY + signH * 0.5;
          signKind = 'duck';
          break;
        }

        case ObstacleType.LOW_HURDLE: {
          // Sun-bleached driftwood log & beach volleyball net (Must jump over)
          const hurdleH = Math.max(8, 29 * s);

          // Weathered volleyball driftwood posts on sides
          ctx.fillStyle = '#6b421a';
          const postW = Math.max(2.5, 6 * s);
          ctx.fillRect(cx - width * 0.5, groundY - hurdleH - 5 * s, postW, hurdleH + 5 * s);
          ctx.fillRect(cx + width * 0.5 - postW, groundY - hurdleH - 5 * s, postW, hurdleH + 5 * s);

          // Flutter ribbons on top of posts
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(cx - width * 0.5, groundY - hurdleH - 5 * s);
          ctx.lineTo(cx - width * 0.5 - 6 * s, groundY - hurdleH - 8 * s);
          ctx.lineTo(cx - width * 0.5, groundY - hurdleH - 2 * s);
          ctx.fill();

          // Beach Volleyball Net Mesh with translucent braided netting
          ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
          ctx.fillRect(cx - width * 0.5 + postW, groundY - hurdleH, width - postW * 2, hurdleH * 0.78);

          // Net mesh crosslines
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          const meshSpacing = Math.max(4, 8 * s);
          for (let mx = cx - width * 0.45; mx < cx + width * 0.45; mx += meshSpacing) {
            ctx.moveTo(mx, groundY - hurdleH);
            ctx.lineTo(mx, groundY - hurdleH * 0.22);
          }
          ctx.stroke();

          // Top tape banner in warm coastal coral
          ctx.fillStyle = '#fb7185';
          ctx.fillRect(cx - width * 0.5, groundY - hurdleH - 2 * s, width, Math.max(2.5, 5.5 * s));

          // Driftwood log on boardwalk base
          ctx.fillStyle = '#854d0e';
          this.drawRoundedRect(ctx, cx - width * 0.48, groundY - 6.5 * s, width * 0.96, 6.5 * s, 3);
          ctx.fill();

          signY = groundY - hurdleH - Math.max(10, 16 * s);
          signKind = 'jump';
          break;
        }

        case ObstacleType.TALL_BLOCK: {
          // Lifeguard Rescue Stand & Vintage Surfboards (Must switch lane)
          const blockH = Math.max(18, 82 * s);

          // Elevated Lifeguard observation tower (Santa Monica white clapboard with Pacific blue trim)
          ctx.fillStyle = '#f8fafc';
          this.drawRoundedRect(ctx, cx - width * 0.44, groundY - blockH, width * 0.88, blockH, 4);
          ctx.fill();

          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = Math.max(1.5, 3 * s);
          this.drawRoundedRect(ctx, cx - width * 0.44, groundY - blockH, width * 0.88, blockH, 4);
          ctx.stroke();

          // Lifeguard tower window with sky reflection
          const winW = width * 0.5;
          const winH = blockH * 0.28;
          ctx.fillStyle = '#38bdf8';
          this.drawRoundedRect(ctx, cx - winW * 0.5, groundY - blockH * 0.88, winW, winH, 2);
          ctx.fill();

          // Red Lifeguard Cross
          const crossSize = Math.max(4, 15 * s);
          const crossY = groundY - blockH * 0.42;
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(cx - crossSize * 0.5, crossY - crossSize * 0.16, crossSize, crossSize * 0.32);
          ctx.fillRect(cx - crossSize * 0.16, crossY - crossSize * 0.5, crossSize * 0.32, crossSize);

          // Orange rescue can / torpedo buoy hanging on right side
          ctx.fillStyle = '#f97316';
          this.drawRoundedRect(ctx, cx + width * 0.32, groundY - blockH * 0.65, Math.max(3, 7 * s), Math.max(6, 16 * s), 2);
          ctx.fill();

          // Leaning colorful retro surfboards against the tower
          const boardW = Math.max(3, 8 * s);
          const boardH = blockH * 0.72;

          // Left surfboard (Pacific Teal with gold stripe)
          ctx.fillStyle = '#0d9488';
          ctx.beginPath();
          ctx.ellipse(cx - width * 0.26, groundY - boardH * 0.5, boardW, boardH * 0.5, -0.16, 0, Math.PI * 2);
          ctx.fill();

          // Right surfboard (California Coral)
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.ellipse(cx + width * 0.22, groundY - boardH * 0.48, boardW, boardH * 0.48, 0.16, 0, Math.PI * 2);
          ctx.fill();

          signY = groundY - blockH - Math.max(10, 16 * s);
          signKind = 'dodge';
          break;
        }
      }

      if (obs.mirrored) ctx.restore();

      // Hint badge: always drawn unmirrored, above the obstacle
      if (obs.z > 0.32 && Number.isFinite(signY)) {
        drawObstacleSign(
          ctx,
          t(OBSTACLE_SIGN_KEYS[signKind]),
          cx,
          signY,
          Math.max(0.68, s),
          'classic',
        );
      }
    }
    ctx.restore();
  }

  /** Dizzy stars orbiting the head after the hero lands on his back. */
  private drawDizzyStars(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    elapsed: number,
    amount: number,
  ): void {
    if (typeof ctx.translate !== 'function') return;
    const stars = dizzyStars(elapsed);
    const radius = Math.max(17, this.virtualHeight * 0.033);
    const warm = this._skin === 'classic';
    const fill = warm ? '#fde68a' : '#f8fafc';
    const glow = warm ? 'rgba(251, 191, 36, 0.85)' : 'rgba(125, 211, 252, 0.9)';
    const alpha = Math.min(1, amount);
    for (const s of stars) {
      const sx = x + s.x * radius;
      const sy = y + s.y * radius;
      const r = Math.max(3.4, radius * 0.3) * s.size;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.rotate(s.angle * 1.5);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = (i * Math.PI) / 5;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = glow;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
    now: number,
  ): void {
    const playerZ = PLAYER_Z;
    const px = this.getTrackX(this.state.currentLaneX, playerZ, w, vanishX);
    const groundY = this.getTrackY(playerZ, h, horizonY);

    // 1. Hover Float: Levitation oscillation above the boardwalk
    const hoverY = Math.sin(now * 0.008) * 3.5;
    const baseHoverPx = 14;
    const jumpOffsetPx = this.state.jumpY * (h * 0.32);
    const py = groundY - (baseHoverPx + hoverY + jumpOffsetPx);

    ctx.save();

    // 2. Repulsor Underside Glow & Dynamic Ground Shadow
    // Contact shadow beneath hoverboard (scales and softens gracefully when jumping)
    const shadowScale = Math.max(0.32, 1.0 - Math.min(0.65, this.state.jumpY * 0.6));
    const shadowWidth = (w * 0.13) * shadowScale;
    ctx.fillStyle = `rgba(28, 16, 8, ${0.44 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(px, groundY, shadowWidth * 0.58, 6.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dual soft glowing hover thruster discs beneath deck projecting light spots onto ground shadow
    const thrusterGlowAlpha = (0.42 + Math.sin(now * 0.012) * 0.08 + (this.state.jumpY > 0 ? 0.28 : 0)) * shadowScale;
    const spotRadius = Math.max(8, 20 * shadowScale);
    for (const offset of [-shadowWidth * 0.26, shadowWidth * 0.26]) {
      const spotGrad = ctx.createRadialGradient(px + offset, groundY, 0, px + offset, groundY, spotRadius);
      spotGrad.addColorStop(0, `rgba(56, 189, 248, ${thrusterGlowAlpha})`);
      spotGrad.addColorStop(0.5, `rgba(14, 165, 233, ${thrusterGlowAlpha * 0.45})`);
      spotGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(px + offset, groundY, spotRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Smooth Banking when carving into turns & Jump Ollie Pitch
    const laneDiff = this.state.targetLane - this.state.currentLaneX;
    const bankAngle = laneDiff * 0.32;

    const isJumping = this.state.jumpY > 0.02;
    const isDucking = this.state.isDucking;
    // Jump: Hoverboard pitches up slightly in a stylish ollie angle with energetic thruster flare underneath
    const olliePitch = isJumping
      ? (this.state.jumpVelocity > 0 ? -0.15 : 0.06) * Math.min(1, this.state.jumpY * 2.5)
      : 0;

    if (ctx.translate && ctx.rotate) {
      ctx.translate(px, py);
      ctx.rotate(bankAngle + olliePitch);
    }

    const boardWidth = Math.max(68, w * 0.098);

    // 4. Dual Hover Propulsion Vapor Trails Streaming from the Tail
    this.drawHoverboardTrails(ctx, now, isJumping, boardWidth);

    // 5. Underside Hover Thruster Flare Cones (Energetic propulsion beneath deck)
    const flareLen = (isJumping ? 22 : 9) + Math.sin(now * 0.025) * 3;
    for (const tx of [-boardWidth * 0.27, boardWidth * 0.23]) {
      const flareGrad = ctx.createLinearGradient(tx, 4, tx, 4 + flareLen);
      flareGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      flareGrad.addColorStop(0.25, 'rgba(56, 189, 248, 0.85)');
      flareGrad.addColorStop(0.7, 'rgba(14, 165, 233, 0.4)');
      flareGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.moveTo(tx - 6, 4);
      ctx.lineTo(tx + 6, 4);
      ctx.lineTo(tx + 1.5, 4 + flareLen);
      ctx.lineTo(tx - 1.5, 4 + flareLen);
      ctx.closePath();
      ctx.fill();
    }

    // 6. Sleek Aerodynamic Hoverboard Deck
    // Raised kicktail on left (-X), contoured nose on right (+X)
    const kicktailX = -boardWidth * 0.48;
    const kicktailY = -4.5; // Raised kicktail angle
    const noseX = boardWidth * 0.48;
    const noseY = -2.0;     // Contoured aerodynamic nose

    // Aerodynamic composite hull
    ctx.beginPath();
    ctx.moveTo(kicktailX, kicktailY);
    ctx.lineTo(-boardWidth * 0.36, 0);
    ctx.lineTo(boardWidth * 0.36, 0);
    ctx.lineTo(noseX, noseY);
    ctx.quadraticCurveTo(noseX + 4, noseY + 4, boardWidth * 0.38, 7);
    ctx.lineTo(-boardWidth * 0.34, 7);
    ctx.quadraticCurveTo(kicktailX - 2, kicktailY + 6, kicktailX, kicktailY);
    ctx.closePath();

    const hullGrad = ctx.createLinearGradient(0, 0, 0, 7);
    hullGrad.addColorStop(0, '#1e293b');
    hullGrad.addColorStop(0.5, '#334155');
    hullGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = hullGrad;
    ctx.fill();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Dual underside hover thruster emitter discs
    for (const tx of [-boardWidth * 0.27, boardWidth * 0.23]) {
      // Metallic casing ring
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.ellipse(tx, 5.5, 7.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing cyan repulsor core
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(tx, 5.5, 5, 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Bright white plasma emitter center
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(tx, 5.5, 2.5, 1, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Matte charcoal grip tape top deck surface
    ctx.beginPath();
    ctx.moveTo(kicktailX, kicktailY);
    ctx.quadraticCurveTo(-boardWidth * 0.4, kicktailY * 0.5, -boardWidth * 0.34, 0);
    ctx.lineTo(boardWidth * 0.36, 0);
    ctx.quadraticCurveTo(boardWidth * 0.44, noseY * 0.5, noseX, noseY);
    ctx.lineTo(boardWidth * 0.38, 3);
    ctx.lineTo(-boardWidth * 0.36, 3);
    ctx.lineTo(kicktailX, kicktailY + 2.5);
    ctx.closePath();
    ctx.fillStyle = '#18181b';
    ctx.fill();

    // Subway Surfers style deck graphics (Cyan racing chevron & solar orange accent slash)
    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.moveTo(-boardWidth * 0.12, 0);
    ctx.lineTo(-boardWidth * 0.04, 0);
    ctx.lineTo(-boardWidth * 0.14, 3);
    ctx.lineTo(-boardWidth * 0.22, 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(boardWidth * 0.06, 0);
    ctx.lineTo(boardWidth * 0.14, 0);
    ctx.lineTo(boardWidth * 0.04, 3);
    ctx.lineTo(-boardWidth * 0.04, 3);
    ctx.closePath();
    ctx.fill();

    // Sleek glowing neon side accent trim
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(kicktailX, kicktailY);
    ctx.lineTo(-boardWidth * 0.36, 0);
    ctx.lineTo(boardWidth * 0.36, 0);
    ctx.lineTo(noseX, noseY);
    ctx.stroke();

    // 7. Subway Surfers Street Skate Sneakers locked onto hoverboard
    // Rear sneaker (left foot): turned perpendicular across the kicktail
    const rx = -boardWidth * 0.24;
    const ry = -1;
    // White vulcanized sole
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(rx - 7, ry - 3, 14, 3);
    // Red skate shoe canvas upper
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(rx - 6, ry - 7, 12, 5);
    // Heel counter & white shoe laces
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(rx - 6, ry - 6, 3, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(rx - 2, ry - 8, 4, 3);

    // Front sneaker (right foot): angled forward toward the nose
    const fx = boardWidth * 0.20;
    const fy = -1;
    // White vulcanized sole
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fx - 6, fy - 3, 15, 3);
    // Red skate shoe canvas upper angled forward
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(fx - 5, fy - 7, 14, 5);
    // White rubber toe cap
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fx + 6, fy - 6, 3, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(fx, ry - 8, 4, 3);

    // 8. Subway Surfers Character Pose & Street-Surfer Outfit
    if (isDucking) {
      // Duck: Low aerodynamic skateboard slide/crouch with both knees bent deep against the board
      const hipY = -13;

      // Deeply flexed rear leg against deck
      ctx.strokeStyle = '#1e293b'; // Dark urban jogger denim
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 4);
      ctx.lineTo(-boardWidth * 0.12, -9);
      ctx.lineTo(-3, hipY);
      ctx.stroke();

      // Deeply flexed front leg against deck
      ctx.beginPath();
      ctx.moveTo(fx, fy - 4);
      ctx.lineTo(boardWidth * 0.12, -10);
      ctx.lineTo(3, hipY);
      ctx.stroke();

      // Torso hunched low and forward in aerodynamic slide
      ctx.fillStyle = '#0284c7'; // Pacific cyan hoodie
      ctx.beginPath();
      ctx.moveTo(-5, hipY);
      ctx.lineTo(4, hipY);
      ctx.lineTo(12, -19);
      ctx.lineTo(1, -21);
      ctx.closePath();
      ctx.fill();

      // Layered white undershirt hem peeking out
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-4, hipY - 2, 7, 2);

      // Low aerodynamic balance arms
      // Front arm skimming forward low along board
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(10, -19);
      ctx.lineTo(16, -17);
      ctx.lineTo(22, -14);
      ctx.stroke();
      ctx.fillStyle = '#fed7aa'; // Hand
      ctx.beginPath();
      ctx.arc(22, -14, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Rear arm swept back along board
      ctx.strokeStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(1, -19);
      ctx.lineTo(-8, -16);
      ctx.lineTo(-16, -13);
      ctx.stroke();
      ctx.fillStyle = '#fed7aa'; // Hand
      ctx.beginPath();
      ctx.arc(-16, -13, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // Head tucked low and forward (tidy face + backwards cap shared with the menu)
      ctx.save();
      ctx.translate(14, -24);
      drawSurferHead(ctx, 6.5 / 7.5);
      ctx.restore();
    } else {
      // Authentic 3/4 sideways skate/hoverboard stance:
      // Front foot angled forward, rear foot turned perpendicular, bent knees for suspension
      const hipY = -28;

      // Bent rear knee in suspension
      ctx.strokeStyle = '#1e293b'; // Dark urban streetwear pants
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 4);
      ctx.lineTo(-boardWidth * 0.18, -16);
      ctx.lineTo(-6, hipY);
      ctx.stroke();

      // Bent front knee in suspension angled forward
      ctx.beginPath();
      ctx.moveTo(fx, fy - 4);
      ctx.lineTo(boardWidth * 0.15, -16);
      ctx.lineTo(5, hipY);
      ctx.stroke();

      // Knee fabric highlights (separate paths: no straight strut between knees)
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-boardWidth * 0.18, -16, 2, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(boardWidth * 0.15, -16, 2, 0, Math.PI);
      ctx.stroke();

      // Layered white tee hem peeking at waist
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-7, hipY - 2, 14, 2.5);

      // Subway Surfers Street Hoodie (Pacific cyan with front pocket & drawstrings)
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(-8, hipY);
      ctx.lineTo(8, hipY);
      ctx.lineTo(10, -48);
      ctx.lineTo(-10, -48);
      ctx.closePath();
      ctx.fill();

      // Hoodie kangaroo front pocket
      ctx.fillStyle = '#0369a1';
      this.drawRoundedRect(ctx, -5, hipY - 10, 11, 7, 2);
      ctx.fill();

      // White hoodie drawstrings
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -47);
      ctx.lineTo(-1.5, -40);
      ctx.moveTo(4, -47);
      ctx.lineTo(3, -40);
      ctx.stroke();

      // Arm balance: one arm extended forward for steering, rear arm balancing back
      // Trailing rear arm balancing back
      const rearArmRise = isJumping ? -6 : 0;
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(-9, -46);
      ctx.lineTo(-18, -42 + rearArmRise);
      ctx.lineTo(-23, -36 + rearArmRise);
      ctx.stroke();
      ctx.fillStyle = '#fed7aa'; // Rear hand
      ctx.beginPath();
      ctx.arc(-23, -36 + rearArmRise, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Leading front arm extended forward for steering
      const frontArmRise = isJumping ? -8 : 0;
      ctx.strokeStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(9, -46);
      ctx.lineTo(18, -42 + frontArmRise);
      ctx.lineTo(25, -38 + frontArmRise);
      ctx.stroke();
      ctx.fillStyle = '#fed7aa'; // Front hand steering into turn
      ctx.beginPath();
      ctx.arc(25, -38 + frontArmRise, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Head & sun-kissed face with tidy features and the backwards cap
      ctx.save();
      ctx.translate(3, -56);
      drawSurferHead(ctx, 1);
      ctx.restore();
    }

    // 9. Wave Shield (Hoverboard Powerup): Glowing particle energy rings around the hoverboard
    if (this.state.isHoverboardActive) {
      const shieldRadius = Math.max(38, w * 0.092);
      const pulse1 = 1.0 + Math.sin(now * 0.009) * 0.06;
      const pulse2 = 1.0 + Math.cos(now * 0.012) * 0.06;
      const r1 = shieldRadius * pulse1;
      const r2 = shieldRadius * 0.82 * pulse2;
      const centerY = isDucking ? -15 : -30;

      ctx.save();
      // Soft radiant golden-aqua energy aura
      const auraGrad = ctx.createRadialGradient(0, centerY, 6, 0, centerY, r1 * 1.15);
      auraGrad.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
      auraGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.32)');
      auraGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, centerY, r1 * 1.15, 0, Math.PI * 2);
      ctx.fill();

      // Outer Glowing Particle Energy Ring (Perspective elliptical orbit around hoverboard)
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#0284c7';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(0, centerY, r1, r1 * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner Shimmering Golden Sun Energy Ring
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#eab308';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(0, centerY, r2, r2 * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Glowing Particle Nodes orbiting on outer ring
      for (let p = 0; p < 6; p++) {
        const pa = now * 0.004 + (p * Math.PI * 2) / 6;
        const px = Math.cos(pa) * r1;
        const py = centerY + Math.sin(pa) * (r1 * 0.68);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Counter-orbiting golden particles on inner ring
      for (let p = 0; p < 4; p++) {
        const pa = -now * 0.005 + (p * Math.PI * 2) / 4;
        const px = Math.cos(pa) * r2;
        const py = centerY + Math.sin(pa) * (r2 * 0.68);
        ctx.fillStyle = '#fef08a';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(px, py, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    ctx.restore();
  }

  private drawHoverboardTrails(
    ctx: CanvasRenderingContext2D,
    now: number,
    isJumping: boolean,
    boardWidth: number,
  ): void {
    ctx.save();
    // Dual hover propulsion vapor trails streaming from the tail
    const boost = isJumping ? 1.4 : 1.0;
    for (const trailX of [-boardWidth * 0.32, -boardWidth * 0.14]) {
      for (let s = 0; s < 7; s++) {
        const t = (now * 0.007 + s * 0.14 + (trailX < -boardWidth * 0.2 ? 0 : 0.07)) % 1.0;
        const trailY = 5 + t * (28 * boost);
        const spreadX = trailX - t * 12;
        const radius = (2.2 + t * 4.5) * boost;
        const alpha = (1.0 - t) * (isJumping ? 0.75 : 0.52);

        // Outer glowing cyan vapor puff
        ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(spreadX, trailY, radius, 0, Math.PI * 2);
        ctx.fill();

        // Inner bright plasma core
        ctx.fillStyle = `rgba(240, 249, 255, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(spreadX, trailY - 1, radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
  ): void {
    const playerZ = PLAYER_Z;
    const px = this.getTrackX(0, playerZ, w, vanishX);
    const py = this.getTrackY(playerZ, h, horizonY);

    ctx.save();
    for (const p of this.state.particles) {
      const alpha = 1.0 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.beginPath();
      ctx.arc(px + p.x, py + p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFloatingTexts(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    vanishX: number,
  ): void {
    const playerZ = PLAYER_Z;
    const px = this.getTrackX(0, playerZ, w, vanishX);
    const py = this.getTrackY(playerZ, h, horizonY);

    ctx.save();
    for (const ft of this.state.floatingTexts) {
      const progress = ft.life / ft.maxLife;
      const alpha = Math.max(0, 1.0 - progress * progress);
      const popScale = 1.0 + 0.3 * Math.exp(-progress * 6);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ft.color;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 8;
      ctx.font = `bold ${Math.floor(ft.fontSize * popScale)}px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, px + ft.x, py + ft.y);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawHUD(ctx: CanvasRenderingContext2D, w: number): void {
    ctx.save();

    // Floating Frosted Sea-Glass Top Header Bar
    const hudW = w - 32;
    const hudH = HUD_H;
    const hudX = HUD_X;
    const hudY = HUD_Y;

    ctx.fillStyle = 'rgba(8, 19, 37, 0.88)';
    this.drawRoundedRect(ctx, hudX, hudY, hudW, hudH, 12);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = 'rgba(56, 189, 248, 0.2)';
    ctx.shadowBlur = 10;
    this.drawRoundedRect(ctx, hudX, hudY, hudW, hudH, 12);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Skin switcher: hat button of the active character on the left of the bar
    const menuLayout = skinMenuLayout();
    drawSkinMenuButton(ctx, this._skin, menuLayout.button, this._skinMenuOpen);
    // Hint under the hat button: only while the pointer hovers it (or the chip).
    const hovered =
      !this._skinMenuOpen &&
      this._hudPointer !== null &&
      hoverSkinMenuHint(menuLayout, this._skin, this._hudPointer.x, this._hudPointer.y);
    if (hovered) {
      drawSkinMenuButtonHint(ctx, menuLayout, this._skin);
    }

    // Dynamic Spacing Calculation with modern typography
    const mainFont = 'bold 16px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.font = mainFont;
    const scoreValue = Math.floor(this.state.score);
    const scoreText = t('hud.score', { score: scoreValue });
    // Reserve at least 4 digit slots so the HUD bar does not shift as score grows.
    const scoreReserveText = t('hud.score', {
      score: '0'.repeat(hudScoreSlots(scoreValue)),
    });
    const scoreWidth = ctx.measureText ? ctx.measureText(scoreReserveText).width : 100;
    const scoreX = hudScoreX(menuLayout);

    // Score display
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(scoreText, scoreX, hudY + 31);

    // Collectible surfcoins (dynamically placed past score)
    const starfishText = t('hud.prizes', { coins: this.state.coins });
    const starfishWidth = ctx.measureText ? ctx.measureText(starfishText).width : 120;

    // Difficulty level pill (level is set by the earned surfcoins)
    const levelValue = levelForCoins(this.state.coins);
    const levelText = t('hud.level', { level: levelValue });
    // Reserve 3 digit slots so the pill keeps a stable width.
    const levelReserveText = t('hud.level', {
      level: '0'.repeat(hudLevelSlots(levelValue)),
    });
    ctx.font = 'bold 12px "Outfit", "Plus Jakarta Sans", sans-serif';
    const levelTextW = ctx.measureText ? ctx.measureText(levelReserveText).width : 40;
    const comboText =
      this.state.combo >= 1
        ? t('hud.combo', { prizes: COIN_TRAIL_SIZE, trails: this.state.combo })
        : '';
    const comboTextW = ctx.measureText ? ctx.measureText(comboText).width : 60;
    ctx.font = mainFont;
    const bestText = t('hud.best', { best: this.state.highScore });
    const bestWidth = ctx.measureText ? ctx.measureText(bestText).width : 110;

    // Compact speed pill: icon + fixed-width N.NNx caption (widest digits are
    // reserved via '0.00' so the pill stays stable as the pace warms up).
    const speedFont = 'bold 11px "Outfit", "Plus Jakarta Sans", sans-serif';
    const speedIconFont = 'bold 15px "Outfit", "Plus Jakarta Sans", sans-serif';
    const speedIcon = t('hud.cruiseIcon');
    ctx.font = speedIconFont;
    const speedIconW = ctx.measureText ? ctx.measureText(speedIcon).width : 20;
    ctx.font = speedFont;
    const speedCaption = this.state.speed.toFixed(2);
    const speedText = t('hud.cruise', { speed: speedCaption });
    const speedTextW = ctx.measureText ? ctx.measureText(speedText).width : 30;
    const speedHintText = t('hud.cruiseHint', { speed: speedCaption });
    const speedReserveText = t('hud.cruise', { speed: '0.00' });
    const speedGap = 3;
    const speedReserveW =
      (ctx.measureText ? ctx.measureText(speedReserveText).width : 30) + speedIconW + speedGap;
    ctx.font = mainFont;

    const layout = layoutHud({
      hudX,
      hudW,
      scoreX,
      scoreW: scoreWidth,
      coinsW: starfishWidth,
      levelTextW,
      bestW: bestWidth,
      comboTextW,
      cruiseTextW: speedReserveW,
      pauseBtnSlotW: HUD_PAUSE_SLOT_W,
    });

    // Collectible surfcoins / wallet (placed past score)
    const starfishX = layout.starfishX;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(starfishText, starfishX, hudY + 31);

    // Hovering the «Монеты» indicator reveals the «В магазин» button.
    this._hudShopRect = shopButtonRect(layout, hudY, SHOP_BTN_W);
    if (
      this._hudPointer !== null &&
      hoverShopEntry(
        layout,
        hudY,
        starfishWidth,
        SHOP_BTN_W,
        this._hudPointer.x,
        this._hudPointer.y,
      )
    ) {
      drawShopHoverButton(ctx, this._hudShopRect);
    }

    // Difficulty level pill (level is set by the earned surfcoins)
    const levelW = layout.levelW;
    const levelH = 24;
    const levelX = layout.levelX;
    const levelY = hudY + 13;

    ctx.fillStyle = 'rgba(52, 211, 153, 0.18)';
    this.drawRoundedRect(ctx, levelX, levelY, levelW, levelH, 8);
    ctx.fill();

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.2;
    this.drawRoundedRect(ctx, levelX, levelY, levelW, levelH, 8);
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.textAlign = 'center';
    ctx.fillText(levelText, levelX + levelW / 2, levelY + 16);
    ctx.font = mainFont;
    ctx.textAlign = 'left';

    // HUD shows the game's own warming pace (0.55 -> 1.20), which drives the
    // score rate and obstacle tempo; the external adaptation multiplier stays
    // in the CV controller and is not displayed as the game's speed.
    const pill = speedPillRect(layout, hudY);
    const pillW = pill.w;
    const pillH = pill.h;
    const pillX = pill.x;
    const pillY = pill.y;

    ctx.fillStyle = 'rgba(14, 28, 48, 0.8)';
    this.drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fill();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    this.drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.stroke();

    // Pictogram (larger, coin-star yellow) + N.NNx caption, centered as a group.
    const speedGroupW = speedIconW + speedGap + speedTextW;
    const speedGroupX = pillX + (pillW - speedGroupW) / 2;
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24';
    ctx.font = speedIconFont;
    ctx.fillText(speedIcon, speedGroupX, pillY + pillH / 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = speedFont;
    ctx.fillText(speedText, speedGroupX + speedIconW + speedGap, pillY + pillH / 2 + 0.5);
    ctx.restore();

    // Word "speed" lives only in the hover hint; the pill keeps pictogram + N.NNx.
    if (
      this._hudPointer !== null &&
      hoverSpeedHint(layout, hudY, speedHintText, this._hudPointer.x, this._hudPointer.y)
    ) {
      const hint = speedHintRect(layout, hudY, speedHintText);
      ctx.save();
      this.drawRoundedRect(ctx, hint.x, hint.y, hint.w, hint.h, 8);
      ctx.fillStyle = 'rgba(8, 19, 37, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.1;
      this.drawRoundedRect(ctx, hint.x, hint.y, hint.w, hint.h, 8);
      ctx.stroke();
      ctx.font = 'bold 11px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(speedHintText, hint.x + hint.w / 2, hint.y + hint.h / 2 + 4);
      ctx.restore();
    }

    // High score (anchored left of speed pill)
    ctx.font = mainFont;
    const bestX = layout.bestX;

    ctx.fillStyle = '#fed7aa';
    ctx.textAlign = 'right';
    ctx.fillText(bestText, bestX, hudY + 31);

    // Pause / play button at the right end of the HUD bar: pause bars while
    // playing, play triangle on pause or out of game; hint shows on hover.
    const pauseMode = hudPauseMode(this.state.isPaused, this.state.isGameOver);
    const pauseBtn = hudPauseButtonRect(hudX, hudY, hudW);
    const pauseHintText = hudPauseHintText(pauseMode);
    const pauseHint = hudPauseHintRect(pauseBtn, hudX, hudW, pauseHintText);
    this._hudPauseRect = pauseBtn;
    this._hudPauseHintRect = pauseHint;
    const pauseHovered =
      this._hudPointer !== null &&
      hoverHudPause(pauseBtn, pauseHint, this._hudPointer.x, this._hudPointer.y);
    drawHudPauseButton(ctx, pauseBtn, pauseHint, pauseMode, pauseHintText, pauseHovered);
    ctx.font = mainFont;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';

    // Dynamic Swell Streak Pill Badge (reserved center slot, never hidden by digits)
    if (this.state.combo >= 1 && !this.state.isHoverboardActive && layout.combo.w > 0) {
      const comboW = layout.combo.w;
      const comboH = 28;
      const comboX = layout.combo.x;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      this.drawRoundedRect(ctx, comboX, hudY + 11, comboW, comboH, 8);
      ctx.fill();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.4;
      this.drawRoundedRect(ctx, comboX, hudY + 11, comboW, comboH, 8);
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.font = `bold ${layout.combo.fontSize}px "Outfit", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(comboText, comboX + comboW / 2, hudY + 29);
    }

    // Super-Surf Wave Shield status bar
    if (this.state.isHoverboardActive) {
      const remainingPct = this.state.hoverboardRemainingSec / this.state.HOVERBOARD_DURATION;
      const barW = layout.shield.w;
      const barX = layout.shield.x;
      ctx.fillStyle = 'rgba(8, 19, 37, 0.85)';
      this.drawRoundedRect(ctx, barX, hudY + 13, barW, 24, 6);
      ctx.fill();

      ctx.fillStyle = '#0284c7';
      this.drawRoundedRect(ctx, barX + 2, hudY + 15, Math.max(0, (barW - 4) * remainingPct), 20, 4);
      ctx.fill();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      this.drawRoundedRect(ctx, barX, hudY + 13, barW, 24, 6);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "Outfit", "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t('hud.superSurfActive'), barX + barW / 2, hudY + 29);
    }

    ctx.restore();
  }

  private drawGameOver(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    ctx.save();
    // Frosted dark coastal backdrop
    ctx.fillStyle = 'rgba(6, 14, 26, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Sea-Glass Card in center
    const cardW = Math.min(520, w * 0.85);
    const cardH = Math.min(420, h * 0.8);
    const cardX = w * 0.5 - cardW * 0.5;
    const cardY = h * 0.5 - cardH * 0.5;

    ctx.fillStyle = 'rgba(10, 22, 38, 0.96)';
    this.drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.fill();

    const isRecord = this.state.isNewHighScore;
    ctx.strokeStyle = isRecord ? '#fbbf24' : '#f59e0b';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = isRecord ? 'rgba(251, 191, 36, 0.5)' : 'rgba(245, 158, 11, 0.35)';
    ctx.shadowBlur = 16;
    this.drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 18);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Header Title: frosty ice styling for every snow skin, warm sunset for classic
    ctx.textAlign = 'center';
    const isWinterReport = isWinterFxSkin(this._skin);
    const titleFont = 'bold 28px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    if (isWinterReport) {
      const title = isRecord ? t('gameOver.newRecord') : t('gameOver.summarySnow');
      ctx.save();
      ctx.font = titleFont;
      const frostGrad = ctx.createLinearGradient(w / 2 - 170, 0, w / 2 + 170, 0);
      frostGrad.addColorStop(0, '#7dd3fc');
      frostGrad.addColorStop(0.3, '#e0f2fe');
      frostGrad.addColorStop(0.55, '#ffffff');
      frostGrad.addColorStop(0.8, '#bae6fd');
      frostGrad.addColorStop(1, '#38bdf8');
      ctx.fillStyle = frostGrad;
      ctx.shadowColor = 'rgba(186, 230, 253, 0.85)';
      ctx.shadowBlur = 16;
      ctx.fillText(title, w / 2, cardY + 54);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
      ctx.lineWidth = 0.8;
      ctx.strokeText(title, w / 2, cardY + 54);
      // Frost sparkles flanking the title.
      const titleW = ctx.measureText ? ctx.measureText(title).width : 300;
      ctx.font = 'bold 20px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.shadowColor = 'rgba(125, 211, 252, 0.8)';
      ctx.shadowBlur = 10;
      ctx.fillText('❄', w / 2 - titleW / 2 - 18, cardY + 52);
      ctx.fillText('❄', w / 2 + titleW / 2 + 18, cardY + 52);
      ctx.restore();
    } else if (isRecord) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = titleFont;
      ctx.fillText(t('gameOver.newRecord'), w / 2, cardY + 54);
    } else {
      ctx.fillStyle = '#f97316';
      ctx.font = titleFont;
      ctx.fillText(t('gameOver.summary'), w / 2, cardY + 54);
    }

    // Divider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 28, cardY + 76);
    ctx.lineTo(cardX + cardW - 28, cardY + 76);
    ctx.stroke();

    // Run Summary Grid with refined coastal typography
    const statFont = '600 16px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.font = statFont;
    ctx.fillText(t('gameOver.finalScore', { score: Math.floor(this.state.score / 100) }), w / 2, cardY + 115);
    const coinsLine = t('gameOver.starfish', { coins: this.state.coins });
    ctx.fillText(coinsLine, w / 2, cardY + 155);

    // Cart shop button right after the coins amount; its hint shows on hover.
    const coinsTextW = ctx.measureText ? ctx.measureText(coinsLine).width : 280;
    const shopBtnRect = reportShopButtonRect(w / 2, coinsTextW, cardY + 155);
    const shopHintRect = reportShopHintRect(shopBtnRect, cardX, cardW);
    this._reportShopRect = shopBtnRect;
    this._reportShopHintRect = shopHintRect;
    const reportShopHovered =
      this._hudPointer !== null &&
      hoverReportShopEntry(shopBtnRect, shopHintRect, this._hudPointer.x, this._hudPointer.y);
    drawReportShopButton(ctx, shopBtnRect, shopHintRect, reportShopHovered);

    ctx.fillStyle = '#f8fafc';
    ctx.font = statFont;
    ctx.fillText(
      t('gameOver.maxCombo', {
        prizes: COIN_TRAIL_SIZE,
        trails: this.state.maxCombo,
      }),
      w / 2,
      cardY + 205,
    );
    ctx.fillText(t('gameOver.obstacles', { count: this.state.obstaclesCleared }), w / 2, cardY + 240);
    ctx.fillText(
      t('gameOver.leapsTucks', { jumps: this.state.jumpsPerformed, ducks: this.state.ducksPerformed }),
      w / 2,
      cardY + 275,
    );

    // Replay Prompt with smooth breathing pulse
    const pulse = Math.sin(performance.now() * 0.006) * 0.25 + 0.75;
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
    ctx.font = 'bold 15px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(t('gameOver.replay'), w / 2, cardY + cardH - 36);

    ctx.restore();
  }

  private drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
    } else {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + width - radius, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
      ctx.lineTo(x + width, y + height - radius);
      ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
      ctx.lineTo(x + radius, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.closePath();
    }
  }
}

export const GameRunner = RunnerGame;
export type GameRunner = RunnerGame;
