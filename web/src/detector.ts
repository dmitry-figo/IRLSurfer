/**
 * Pure state machine gesture detector for IRLSurfer Web Runtime.
 * Exact mathematical and state port of irlsurfer/detector.py.
 */

import { DEFAULT_GESTURE_CONFIG, GestureConfig } from './config';
import { Frame } from './landmarks';

export enum GestureEvent {
  LANE_LEFT = 'LANE_LEFT',
  LANE_RIGHT = 'LANE_RIGHT',
  JUMP = 'JUMP',
  DUCK = 'DUCK',
  HOVERBOARD = 'HOVERBOARD',
}

export enum DistanceStatus {
  OPTIMAL = 'OPTIMAL',
  TOO_CLOSE = 'TOO_CLOSE',
  TOO_FAR = 'TOO_FAR',
  UNKNOWN = 'UNKNOWN',
}

export enum DetectorState {
  CALIBRATING = 'CALIBRATING',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
}

/** Frame rate `recenter_alpha` was tuned for; baseline drift is scaled from it. */
const RECENTER_REFERENCE_FPS = 30.0;
/** Upper bound on the dt used for recentering so one stale frame cannot jump the baseline. */
const RECENTER_MAX_DT = 0.1;
/** Time constant of the vertical-velocity low-pass filter (seconds). */
const VELOCITY_SMOOTH_TAU = 0.06;
/** Upper bound on the dt fed to the velocity filter (a stale frame must not spike it). */
const VELOCITY_MAX_DT = 0.1;
/**
 * A displacement this many times the threshold is a real gesture and fires on
 * the first frame; a weaker (marginal) displacement must persist for one more
 * frame, which rejects isolated single-frame landmark spikes.
 */
const GESTURE_STRONG_FACTOR = 1.3;
/** Fraction of the threshold the previous frame must already have covered. */
const GESTURE_CONFIRM_FACTOR = 0.8;
/** Fraction of the threshold within which the vertical channel re-arms. */
const REARM_FACTOR = 0.5;
/** Time constant of the live shoulder-width normalization (seconds). */
const SCALE_SMOOTH_TAU = 0.5;
/** The live width used for normalization is clamped to this range around baseSw. */
const SCALE_MIN_FACTOR = 0.5;
const SCALE_MAX_FACTOR = 2.0;
/**
 * A persistent distance change re-seats the baseline: the player stepped
 * towards or away from the camera and the calibrated width is stale (journal
 * 13.12.log: baseSw 0.25 vs live 0.41 for 70 s, `lsw/base` out of range in 298
 * frames, dx/dy normalized by the wrong body size).
 */
const DISTANCE_RESEAT_UP = 1.4;
const DISTANCE_RESEAT_DOWN = 0.7;
const DISTANCE_RESEAT_SEC = 1.0;
/**
 * How long a displaced but motionless person is accepted as the new neutral
 * pose. Without this a one-off posture change (leaning, stepping closer, a
 * nudged camera) leaves `dy` permanently above the threshold and every tiny
 * wobble fires a gesture.
 */
const STILL_ABSORB_SEC = 1.2;
/**
 * Stillness threshold as a multiple of `jump_vel_thresh`, expressed in shoulder
 * widths per second. The previous 0.5 factor (0.3 widths/s) sat inside the
 * landmark jitter band (0.35-0.5 widths/s at 14 Hz), so the absorb timer kept
 * resetting and a displaced pose stuck for tens of seconds.
 */
const QUIET_VEL_FACTOR = 1.25;
/**
 * Upper bound on normalized displacement. With a live shoulder width at the
 * `min_shoulder_width` floor (0.14) a raw offset of half the frame would
 * otherwise normalize to 3.5+ shoulder widths.
 */
const MAX_ABS_DISPLACEMENT = 2.5;
/** Upper bound on the smoothed vertical velocity (shoulder widths / s). */
const MAX_ABS_VELOCITY = 6.0;
/**
 * Minimum spacing between lane events. Hysteresis alone let the lane flag
 * chatter when the body hovered at the threshold (journal 13.12.log: LANE
 * events 0.27 s apart, and two events inside one frame on a centre crossing).
 */
const LANE_COOLDOWN_SEC = 0.35;
function clampAbs(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export class GestureDetector {
  readonly config: GestureConfig;
  state: DetectorState = DetectorState.CALIBRATING;
  private _previousState: DetectorState = DetectorState.CALIBRATING;

  // Baseline calibration values (torso center: reference / diagnostics)
  baseX: number = 0.5;
  baseY: number = 0.5;
  baseSw: number = 0.2;

  // Tracking anchor baseline: mirrored X and raw Y of the shoulder midpoint.
  // Gesture displacement is measured from here — the hips fade in and out of
  // detection and would otherwise drag the tracked point around.
  baseShoulderX: number = 0.5;
  baseShoulderY: number = 0.4;

  /**
   * Smoothed live shoulder width used to normalize displacements: gestures are
   * body-relative, so stepping towards the camera must not rescale them (the
   * frozen `baseSw` from calibration did exactly that: a player standing 0.3
   * wide after calibrating at 0.19 had every displacement inflated 1.6x).
   */
  scaleSw: number = 0.2;

  /** Vertical channel arms again once the player is back near neutral. */
  private _verticalArmed: boolean = true;
  /**
   * Side of the baseline the pose was on when the last vertical gesture fired
   * (+1 jump, -1 duck, 0 armed). A countermovement jump leaves a duck faster
   * than the sampling rate: the pose crosses the neutral band between two
   * frames and was never sampled inside it, so the channel stayed disarmed and
   * a real jump produced DUCK and no JUMP at all (journal 14.38 + webcam
   * harness). Crossing to the other side re-arms it in one frame.
   */
  private _verticalArmedSide: number = 0;
  /** How long the vertical channel has been motionless (seconds). */
  private _verticalQuietTime: number = 0.0;
  /** Smoothed velocity of the anchor itself (not of dy, which the baseline moves). */
  private _smoothedAnchorVelY: number = 0.0;
  private _prevShoulderY: number | null = null;
  /** How long the live body scale has been far from the calibrated one. */
  private _distanceDriftTime: number = 0.0;

  // Calibration accumulation
  private _calibStartTime: number | null = null;
  private _calibAccumulatedTime: number = 0.0;
  private _calibLastTime: number | null = null;
  private _calibWasInterrupted: boolean = false;
  private _calibXSamples: number[] = [];
  private _calibYSamples: number[] = [];
  private _calibShoulderXSamples: number[] = [];
  private _calibShoulderYSamples: number[] = [];
  private _calibSwSamples: number[] = [];

  // Distance tracking
  lastDistanceStatus: DistanceStatus = DistanceStatus.UNKNOWN;

  // Tracking state
  currentLane: number = 0; // -1: left, 0: center, +1: right
  lastDy: number = 0.0;
  lastVelY: number = 0.0;
  /** Normalized lateral displacement actually used for lane decisions. */
  lastDx: number = 0.0;
  /** Shoulder-width divisor actually used to normalize `dx`/`dy`. */
  lastNorm: number = 0.2;
  private _smoothedVelY: number = 0.0;
  private _lastTimestamp: number | null = null;

  // Cooldown & hold timers
  private _lastJumpTime: number = -1e9;
  private _lastDuckTime: number = -1e9;
  private _lastHoverboardTime: number = -1e9;
  private _lastLaneTime: number = -1e9;
  private _wristTouchStartTime: number | null = null;
  private _hoverboardFiredForTouch: boolean = false;

  // Speed and sensitivity scaling
  readonly baseJumpVelThresh: number;
  readonly baseDuckVelThresh: number;
  readonly baseJumpCooldownSec: number;
  readonly baseDuckCooldownSec: number;

  speedMultiplier: number = 1.0;
  jumpVelThresh: number;
  duckVelThresh: number;
  jumpCooldownSec: number;
  duckCooldownSec: number;
  laneCooldownSec: number;

  constructor(config?: Partial<GestureConfig>) {
    this.config = {
      ...DEFAULT_GESTURE_CONFIG,
      ...config,
    };
    this.baseJumpVelThresh = this.config.jump_vel_thresh;
    this.baseDuckVelThresh = this.config.duck_vel_thresh;
    this.baseJumpCooldownSec = this.config.jump_cooldown_sec;
    this.baseDuckCooldownSec = this.config.duck_cooldown_sec;

    this.jumpVelThresh = this.baseJumpVelThresh;
    this.duckVelThresh = this.baseDuckVelThresh;
    this.jumpCooldownSec = this.baseJumpCooldownSec;
    this.duckCooldownSec = this.baseDuckCooldownSec;
    this.laneCooldownSec = LANE_COOLDOWN_SEC;
  }

  setSpeedMultiplier(scale: number): void {
    const clamped = Math.max(0.5, Math.min(2.5, scale));
    this.speedMultiplier = clamped;
    this.jumpVelThresh = this.baseJumpVelThresh * clamped;
    this.duckVelThresh = this.baseDuckVelThresh * clamped;
    this.jumpCooldownSec = this.baseJumpCooldownSec / clamped;
    this.duckCooldownSec = this.baseDuckCooldownSec / clamped;
    this.laneCooldownSec = LANE_COOLDOWN_SEC / clamped;
  }

  get calibrationProgress(): number {
    if (this.state !== DetectorState.CALIBRATING) {
      return 1.0;
    }
    if (this.config.calibration_seconds <= 0) {
      return 1.0;
    }
    return Math.min(
      1.0,
      Math.max(0.0, this._calibAccumulatedTime / this.config.calibration_seconds),
    );
  }

  get distanceGuidanceMessage(): string {
    switch (this.lastDistanceStatus) {
      case DistanceStatus.OPTIMAL:
        return 'DISTANCE OK';
      case DistanceStatus.TOO_CLOSE:
        return 'STEP BACK - TOO CLOSE';
      case DistanceStatus.TOO_FAR:
        return 'STEP CLOSER - TOO FAR';
      case DistanceStatus.UNKNOWN:
      default:
        return 'NO PERSON DETECTED';
    }
  }

  getDistanceStatus(frame: Frame | null): DistanceStatus {
    if (!frame || !frame.isValid(this.config.min_visibility)) {
      return DistanceStatus.UNKNOWN;
    }
    const sw = frame.shoulderWidth;
    if (sw < this.config.min_shoulder_width) {
      return DistanceStatus.TOO_FAR;
    }
    if (sw > this.config.max_shoulder_width) {
      return DistanceStatus.TOO_CLOSE;
    }
    return DistanceStatus.OPTIMAL;
  }

  pause(): void {
    if (this.state !== DetectorState.PAUSED) {
      this._previousState = this.state;
      this.state = DetectorState.PAUSED;
    }
  }

  resume(): void {
    if (this.state === DetectorState.PAUSED) {
      this.state = this._previousState;
    }
  }

  resetLane(): void {
    this.currentLane = 0;
    this._lastLaneTime = -1e9;
  }

  recalibrate(): void {
    this.state = DetectorState.CALIBRATING;
    this._calibStartTime = null;
    this._calibAccumulatedTime = 0.0;
    this._calibLastTime = null;
    this._calibWasInterrupted = false;
    this._calibXSamples = [];
    this._calibYSamples = [];
    this._calibShoulderXSamples = [];
    this._calibShoulderYSamples = [];
    this._calibSwSamples = [];
    this.currentLane = 0;
    this._lastLaneTime = -1e9;
    this.lastDy = 0.0;
    this.lastVelY = 0.0;
    this.lastDx = 0.0;
    this.lastNorm = this.baseSw;
    this._smoothedVelY = 0.0;
    this.scaleSw = this.baseSw;
    this._verticalArmed = true;
    this._verticalArmedSide = 0;
    this._verticalQuietTime = 0.0;
    this._smoothedAnchorVelY = 0.0;
    this._prevShoulderY = null;
    this._distanceDriftTime = 0.0;
    this._wristTouchStartTime = null;
    this._hoverboardFiredForTouch = false;
    this.lastDistanceStatus = DistanceStatus.UNKNOWN;
  }

  processFrame(frame: Frame): GestureEvent[] {
    this.lastDistanceStatus = this.getDistanceStatus(frame);

    if (this.state === DetectorState.PAUSED) {
      return [];
    }

    // Validate landmark visibility and torso integrity
    if (!frame.isValid(this.config.min_visibility)) {
      this._wristTouchStartTime = null;
      this._hoverboardFiredForTouch = false;
      return [];
    }

    // Mirror horizontal coordinate: physical step right moves right
    const torsoX = 1.0 - frame.centerX;
    const torsoY = frame.centerY;
    const torsoSw = frame.shoulderWidth;

    if (this.state === DetectorState.CALIBRATING) {
      if (this.lastDistanceStatus !== DistanceStatus.OPTIMAL) {
        this._calibLastTime = null;
        this._calibWasInterrupted = true;
        return [];
      }
      return this._handleCalibration(
        torsoX,
        torsoY,
        1.0 - frame.shoulderCenterX,
        frame.shoulderCenterY,
        torsoSw,
        frame.timestamp,
      );
    }

    return this._handleActive(frame, torsoX, torsoY, frame.timestamp);
  }

  private _handleCalibration(
    torsoX: number,
    torsoY: number,
    shoulderX: number,
    shoulderY: number,
    rawSw: number,
    timestamp: number,
  ): GestureEvent[] {
    if (this._calibStartTime === null) {
      this._calibStartTime = timestamp;
      this._calibLastTime = timestamp;
      this._calibAccumulatedTime = 0.0;
    } else if (this._calibLastTime !== null) {
      const dt = Math.max(0.0, timestamp - this._calibLastTime);
      this._calibAccumulatedTime += dt;
      this._calibLastTime = timestamp;
    } else if (
      this._calibAccumulatedTime === 0.0 &&
      timestamp > this._calibStartTime &&
      !this._calibWasInterrupted
    ) {
      this._calibAccumulatedTime = timestamp - this._calibStartTime;
      this._calibLastTime = timestamp;
    } else {
      this._calibLastTime = timestamp;
    }

    this._calibXSamples.push(torsoX);
    this._calibYSamples.push(torsoY);
    this._calibShoulderXSamples.push(shoulderX);
    this._calibShoulderYSamples.push(shoulderY);
    this._calibSwSamples.push(rawSw);
    this._lastTimestamp = timestamp;

    const elapsed = this._calibAccumulatedTime;
    if (elapsed >= this.config.calibration_seconds && this._calibXSamples.length >= 2) {
      this.baseX = mean(this._calibXSamples);
      this.baseY = mean(this._calibYSamples);
      this.baseShoulderX = mean(this._calibShoulderXSamples);
      this.baseShoulderY = mean(this._calibShoulderYSamples);
      this.baseSw = mean(this._calibSwSamples);

      if (this.baseSw <= 1e-4) {
        this.baseSw = 0.2;
      }

      this.currentLane = 0;
      this.lastDy = 0.0;
      this.lastVelY = 0.0;
      this.lastDx = 0.0;
      this.lastNorm = this.baseSw;
      this._smoothedVelY = 0.0;
      this.scaleSw = this.baseSw;
      this._verticalArmed = true;
      this._verticalArmedSide = 0;
      this._verticalQuietTime = 0.0;
        this._smoothedAnchorVelY = 0.0;
      this._prevShoulderY = null;
      this._lastTimestamp = timestamp;
      this.state = DetectorState.ACTIVE;
    }

    return [];
  }

  private _handleActive(
    frame: Frame,
    torsoX: number,
    torsoY: number,
    timestamp: number,
  ): GestureEvent[] {
    const events: GestureEvent[] = [];

    // Gesture geometry is anchored on the shoulder midpoint. The hips drift in
    // and out of the lite model's detections; letting them contribute to the
    // tracked point moved it by ~0.5 shoulder widths whenever their visibility
    // changed, which read as a phantom jump/duck while standing still.
    const shoulderX = 1.0 - frame.shoulderCenterX;
    const shoulderY = frame.shoulderCenterY;

    const dt =
      this._lastTimestamp !== null ? timestamp - this._lastTimestamp : 0.0;

    // Body scale from the live shoulder width (smoothed, clamped so a garbage
    // frame cannot blow the normalization up)
    const rawSw = frame.shoulderWidth;
    if (rawSw > 1e-4 && dt > 1e-4) {
      const scaleDt = Math.min(dt, RECENTER_MAX_DT);
      const scaleAlpha = 1.0 - Math.exp(-scaleDt / SCALE_SMOOTH_TAU);
      this.scaleSw += scaleAlpha * (rawSw - this.scaleSw);
    }
    // Persistent distance change: re-seat the whole baseline on the new body
    // size instead of normalizing a 0.41-wide body by a 0.25-wide reference.
    const scaleRatio = this.baseSw > 1e-4 ? this.scaleSw / this.baseSw : 1.0;
    if (scaleRatio > DISTANCE_RESEAT_UP || scaleRatio < DISTANCE_RESEAT_DOWN) {
      this._distanceDriftTime += Math.min(Math.max(dt, 0.0), RECENTER_MAX_DT);
    } else {
      this._distanceDriftTime = 0.0;
    }
    if (this._distanceDriftTime >= DISTANCE_RESEAT_SEC) {
      this.baseSw = rawSw > 1e-4 ? rawSw : this.scaleSw;
      this.baseShoulderX = shoulderX;
      this.baseShoulderY = shoulderY;
      this.baseX = torsoX;
      this.baseY = torsoY;
      this.currentLane = 0;
      this._distanceDriftTime = 0.0;
      this._verticalQuietTime = 0.0;
      this._verticalArmed = true;
      this._verticalArmedSide = 0;
      this._smoothedVelY = 0.0;
        this.lastDy = 0.0;
    }

    const swMin = this.baseSw * SCALE_MIN_FACTOR;
    const swMax = this.baseSw * SCALE_MAX_FACTOR;
    const norm = Math.min(Math.max(this.scaleSw, swMin), swMax);

    // Displacements normalized by the current body scale, clamped so a
    // collapsed live width cannot inflate them without bound
    const dx = clampAbs((shoulderX - this.baseShoulderX) / norm, MAX_ABS_DISPLACEMENT);
    // Upward motion: y decreases, so baseY - rawY > 0 (jump)
    // Downward motion: y increases, so baseY - rawY < 0 (duck)
    const dy = clampAbs(
      (this.baseShoulderY - shoulderY) / norm,
      MAX_ABS_DISPLACEMENT,
    );
    const previousDy = this.lastDy;

    // Vertical velocity, low-pass filtered in wall-clock time. Frame-to-frame
    // differences at the 10-30 Hz the worker actually delivers (with jittery
    // 35-115 ms inference gaps) are dominated by landmark noise: raw spikes of
    // ±10 shoulder widths/s opened the velocity gate on their own.
    const rawVelY = dt > 1e-4 ? (dy - previousDy) / dt : 0.0;
    if (dt > 1e-4) {
      const velDt = Math.min(dt, VELOCITY_MAX_DT);
      const velAlpha = 1.0 - Math.exp(-velDt / VELOCITY_SMOOTH_TAU);
      this._smoothedVelY += velAlpha * (rawVelY - this._smoothedVelY);
    }
    const velY = dt > 1e-4 ? clampAbs(this._smoothedVelY, MAX_ABS_VELOCITY) : 0.0;

    // Velocity of the body itself (anchor motion), independent of the baseline
    // so that recentering cannot switch itself off by moving dy.
    const anchorRawVelY =
      dt > 1e-4 && this._prevShoulderY !== null
        ? (this._prevShoulderY - shoulderY) / dt
        : 0.0;
    if (dt > 1e-4) {
      const velDt = Math.min(dt, VELOCITY_MAX_DT);
      const velAlpha = 1.0 - Math.exp(-velDt / VELOCITY_SMOOTH_TAU);
      this._smoothedAnchorVelY += velAlpha * (anchorRawVelY - this._smoothedAnchorVelY);
    }
    const anchorVelY = dt > 1e-4 ? this._smoothedAnchorVelY : 0.0;
    this._prevShoulderY = shoulderY;

    this.lastDy = dy;
    this.lastVelY = velY;
    this.lastDx = dx;
    this.lastNorm = norm;
    this._lastTimestamp = timestamp;

    // 1. Lane detection with hysteresis
    const laneEvents = this._updateLane(dx, timestamp);
    for (const ev of laneEvents) {
      events.push(ev);
    }

    // 2. Vertical gestures. A frame that just moved the player sideways must
    // not also fire JUMP/DUCK: a single noisy frame used to deliver both
    // LANE_* and a vertical event at once (journal: 31 such pairs).
    // Jump detection: a strong displacement fires immediately; a marginal one
    // needs the previous frame to back it up, so a single noisy frame cannot
    // trigger a gesture. Both directions share one arming flag: while the
    // player is still displaced the channel stays disarmed, so wobbling or
    // dipping deeper in the same pose cannot fire again.
    const laneFired = laneEvents.length > 0;
    const jumpConfirmed =
      dy >= this.config.jump_dy_thresh * GESTURE_STRONG_FACTOR ||
      previousDy >= this.config.jump_dy_thresh * GESTURE_CONFIRM_FACTOR;
    if (
      !laneFired &&
      this._verticalArmed &&
      dy >= this.config.jump_dy_thresh &&
      jumpConfirmed &&
      velY >= this.jumpVelThresh &&
      timestamp - this._lastJumpTime >= this.jumpCooldownSec
    ) {
      events.push(GestureEvent.JUMP);
      this._lastJumpTime = timestamp;
      this._verticalArmed = false;
      this._verticalArmedSide = 1;
      this._verticalQuietTime = 0.0;
    }
    // 3. Duck detection
    else if (
      !laneFired &&
      this._verticalArmed &&
      dy <= this.config.duck_dy_thresh &&
      (dy <= this.config.duck_dy_thresh * GESTURE_STRONG_FACTOR ||
        previousDy <= this.config.duck_dy_thresh * GESTURE_CONFIRM_FACTOR) &&
      velY <= this.duckVelThresh &&
      timestamp - this._lastDuckTime >= this.duckCooldownSec
    ) {
      events.push(GestureEvent.DUCK);
      this._lastDuckTime = timestamp;
      this._verticalArmed = false;
      this._verticalArmedSide = -1;
      this._verticalQuietTime = 0.0;
    }

    // 4. Hoverboard detection (wrists together hold)
    const hoverboardEvent = this._checkHoverboard(frame, timestamp);
    if (hoverboardEvent !== null) {
      events.push(hoverboardEvent);
    }

    // 5. Dynamic recenter.
    //    Horizontal: only while standing in the centre lane, so a lane the
    //    player deliberately holds never becomes the new centre.
    //    Stillness is measured in shoulder widths per second (the same units
    //    as `jumpVelThresh`), and a long frame gap (skipped frames, a stalled
    //    worker) counts as at most one normal frame instead of free stillness.
    const bodyVelY = anchorVelY / norm;
    const verticalQuiet =
      Math.abs(bodyVelY) < this.jumpVelThresh * QUIET_VEL_FACTOR;
    if (verticalQuiet) {
      this._verticalQuietTime += Math.min(Math.max(dt, 0.0), RECENTER_MAX_DT);
    } else {
      this._verticalQuietTime = 0.0;
    }
    const nearNeutral = Math.abs(dy) <= this.config.jump_dy_thresh * REARM_FACTOR;
    // A posture that is held motionless for a while is the new neutral pose:
    // the player leaned, stepped closer, nudged the camera. Accepting it keeps
    // dy near zero so small wobbles do not cross the threshold.
    const absorbed = this._verticalQuietTime >= STILL_ABSORB_SEC;
    // The pose reached the other side of the baseline: the previous vertical
    // move is over (it was released, not repeated), so the channel is armed
    // again even if the neutral band fell between two samples.
    const crossedOver =
      this._verticalArmedSide !== 0 &&
      Math.sign(dy) !== 0 &&
      Math.sign(dy) !== this._verticalArmedSide;
    if (nearNeutral || absorbed || crossedOver) {
      this._verticalArmed = true;
      this._verticalArmedSide = 0;
    }

    const idleInCenter =
      this.currentLane === 0 &&
      Math.abs(dx) < this.config.exit_lane_thresh &&
      verticalQuiet;

    // Recentering is defined per wall-clock time, not per frame: the
    // configured alpha was tuned for a 30 fps camera, so a throttled or
    // jittery stream must not slow the baseline drift down (or a burst of
    // frames must not speed it up). Long gaps are clamped.
    const clampedDt = Math.min(Math.max(dt, 0.0), RECENTER_MAX_DT);
    const alpha =
      1.0 - Math.pow(1.0 - this.config.recenter_alpha, clampedDt * RECENTER_REFERENCE_FPS);

    // Vertical: no lane requirement — a player standing slightly off-centre
    // still has a drifting neutral pose, and freezing the baseline there was
    // what kept dy parked at 0.6-0.9 for seconds.
    if (verticalQuiet && (nearNeutral || absorbed)) {
      this.baseShoulderY = (1.0 - alpha) * this.baseShoulderY + alpha * shoulderY;
      this.baseY = (1.0 - alpha) * this.baseY + alpha * torsoY;
    }
    if (idleInCenter && nearNeutral) {
      this.baseShoulderX = (1.0 - alpha) * this.baseShoulderX + alpha * shoulderX;
      this.baseX = (1.0 - alpha) * this.baseX + alpha * torsoX;
    }

    return events;
  }

  private _updateLane(dx: number, timestamp: number): GestureEvent[] {
    const events: GestureEvent[] = [];
    // One step per frame: a move across the centre is two steps (into the
    // centre, then into the far lane), and the second one waits for the
    // cooldown. The lane index always reflects what was actually reported,
    // so the game and the detector cannot drift apart.
    if (timestamp - this._lastLaneTime < this.laneCooldownSec) {
      return events;
    }
    const emit = (ev: GestureEvent): void => {
      this._lastLaneTime = timestamp;
      events.push(ev);
    };

    if (this.currentLane === 0) {
      if (dx >= this.config.enter_lane_thresh) {
        this.currentLane = 1;
        emit(GestureEvent.LANE_RIGHT);
      } else if (dx <= -this.config.enter_lane_thresh) {
        this.currentLane = -1;
        emit(GestureEvent.LANE_LEFT);
      }
    } else if (this.currentLane === 1) {
      if (dx <= this.config.exit_lane_thresh) {
        // Crossing the centre stops at lane 0 for this frame; the next frame
        // (dx still <= -enter) turns it into a second LANE_LEFT after the
        // cooldown — or nothing at all if the player came back.
        this.currentLane = 0;
        emit(GestureEvent.LANE_LEFT);
      }
    } else if (this.currentLane === -1) {
      if (dx >= -this.config.exit_lane_thresh) {
        this.currentLane = 0;
        emit(GestureEvent.LANE_RIGHT);
      }
    }

    return events;
  }

  private _checkHoverboard(frame: Frame, timestamp: number): GestureEvent | null {
    const minVis = this.config.min_visibility;
    if (
      (frame.leftWrist.visibility ?? 1.0) < minVis ||
      (frame.rightWrist.visibility ?? 1.0) < minVis
    ) {
      this._wristTouchStartTime = null;
      this._hoverboardFiredForTouch = false;
      return null;
    }

    const dist = Math.hypot(
      frame.leftWrist.x - frame.rightWrist.x,
      frame.leftWrist.y - frame.rightWrist.y,
    );
    const threshold = this.config.hoverboard_dist_thresh * this.baseSw;

    if (dist <= threshold) {
      if (this._wristTouchStartTime === null) {
        this._wristTouchStartTime = timestamp;
      }

      const holdTime = timestamp - this._wristTouchStartTime;
      const cooldownOk =
        timestamp - this._lastHoverboardTime >= this.config.hoverboard_cooldown_sec;

      if (
        holdTime >= this.config.hoverboard_hold_sec &&
        !this._hoverboardFiredForTouch &&
        cooldownOk
      ) {
        this._lastHoverboardTime = timestamp;
        this._hoverboardFiredForTouch = true;
        return GestureEvent.HOVERBOARD;
      }
    } else {
      this._wristTouchStartTime = null;
      this._hoverboardFiredForTouch = false;
    }

    return null;
  }
}
