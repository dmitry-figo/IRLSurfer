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
  private _smoothedVelY: number = 0.0;
  private _lastTimestamp: number | null = null;

  // Cooldown & hold timers
  private _lastJumpTime: number = -1e9;
  private _lastDuckTime: number = -1e9;
  private _lastHoverboardTime: number = -1e9;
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
  }

  setSpeedMultiplier(scale: number): void {
    const clamped = Math.max(0.5, Math.min(2.5, scale));
    this.speedMultiplier = clamped;
    this.jumpVelThresh = this.baseJumpVelThresh * clamped;
    this.duckVelThresh = this.baseDuckVelThresh * clamped;
    this.jumpCooldownSec = this.baseJumpCooldownSec / clamped;
    this.duckCooldownSec = this.baseDuckCooldownSec / clamped;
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
    this.lastDy = 0.0;
    this.lastVelY = 0.0;
    this._smoothedVelY = 0.0;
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
      this._smoothedVelY = 0.0;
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

    // Displacements normalized by baseline shoulder width
    const dx = (shoulderX - this.baseShoulderX) / this.baseSw;
    // Upward motion: y decreases, so baseY - rawY > 0 (jump)
    // Downward motion: y increases, so baseY - rawY < 0 (duck)
    const dy = (this.baseShoulderY - shoulderY) / this.baseSw;
    const previousDy = this.lastDy;

    // Vertical velocity, low-pass filtered in wall-clock time. Frame-to-frame
    // differences at the 10-30 Hz the worker actually delivers (with jittery
    // 35-115 ms inference gaps) are dominated by landmark noise: raw spikes of
    // ±10 shoulder widths/s opened the velocity gate on their own.
    const dt =
      this._lastTimestamp !== null ? timestamp - this._lastTimestamp : 0.0;
    const rawVelY = dt > 1e-4 ? (dy - previousDy) / dt : 0.0;
    if (dt > 1e-4) {
      const velDt = Math.min(dt, VELOCITY_MAX_DT);
      const velAlpha = 1.0 - Math.exp(-velDt / VELOCITY_SMOOTH_TAU);
      this._smoothedVelY += velAlpha * (rawVelY - this._smoothedVelY);
    }
    const velY = dt > 1e-4 ? this._smoothedVelY : 0.0;

    this.lastDy = dy;
    this.lastVelY = velY;
    this._lastTimestamp = timestamp;

    // 1. Lane detection with hysteresis
    const laneEvents = this._updateLane(dx);
    for (const ev of laneEvents) {
      events.push(ev);
    }

    // 2. Jump detection. A strong displacement fires immediately; a marginal
    // one needs the previous frame to back it up, so a single noisy frame
    // cannot trigger a gesture.
    const jumpConfirmed =
      dy >= this.config.jump_dy_thresh * GESTURE_STRONG_FACTOR ||
      previousDy >= this.config.jump_dy_thresh * GESTURE_CONFIRM_FACTOR;
    if (
      dy >= this.config.jump_dy_thresh &&
      jumpConfirmed &&
      velY >= this.jumpVelThresh &&
      timestamp - this._lastJumpTime >= this.jumpCooldownSec
    ) {
      events.push(GestureEvent.JUMP);
      this._lastJumpTime = timestamp;
    }
    // 3. Duck detection
    else if (
      dy <= this.config.duck_dy_thresh &&
      (dy <= this.config.duck_dy_thresh * GESTURE_STRONG_FACTOR ||
        previousDy <= this.config.duck_dy_thresh * GESTURE_CONFIRM_FACTOR) &&
      velY <= this.duckVelThresh &&
      timestamp - this._lastDuckTime >= this.duckCooldownSec
    ) {
      events.push(GestureEvent.DUCK);
      this._lastDuckTime = timestamp;
    }

    // 4. Hoverboard detection (wrists together hold)
    const hoverboardEvent = this._checkHoverboard(frame, timestamp);
    if (hoverboardEvent !== null) {
      events.push(hoverboardEvent);
    }

    // 5. Dynamic recenter: slow baseline drift when stationary in center lane
    const isIdleInCenter =
      this.currentLane === 0 &&
      Math.abs(dx) < this.config.exit_lane_thresh &&
      Math.abs(dy) < this.config.jump_dy_thresh * 0.5 &&
      Math.abs(velY) < this.config.jump_vel_thresh * 0.5;

    if (isIdleInCenter) {
      // Recentering is defined per wall-clock time, not per frame: the
      // configured alpha was tuned for a 30 fps camera, so a throttled or
      // jittery stream must not slow the baseline drift down (or a burst of
      // frames must not speed it up). Long gaps are clamped.
      const clampedDt = Math.min(Math.max(dt, 0.0), RECENTER_MAX_DT);
      const alpha =
        1.0 - Math.pow(1.0 - this.config.recenter_alpha, clampedDt * RECENTER_REFERENCE_FPS);
      this.baseShoulderX = (1.0 - alpha) * this.baseShoulderX + alpha * shoulderX;
      this.baseShoulderY = (1.0 - alpha) * this.baseShoulderY + alpha * shoulderY;
      this.baseX = (1.0 - alpha) * this.baseX + alpha * torsoX;
      this.baseY = (1.0 - alpha) * this.baseY + alpha * torsoY;
    }

    return events;
  }

  private _updateLane(dx: number): GestureEvent[] {
    const events: GestureEvent[] = [];

    if (this.currentLane === 0) {
      if (dx >= this.config.enter_lane_thresh) {
        this.currentLane = 1;
        events.push(GestureEvent.LANE_RIGHT);
      } else if (dx <= -this.config.enter_lane_thresh) {
        this.currentLane = -1;
        events.push(GestureEvent.LANE_LEFT);
      }
    } else if (this.currentLane === 1) {
      if (dx <= this.config.exit_lane_thresh) {
        if (dx <= -this.config.enter_lane_thresh) {
          this.currentLane = -1;
          events.push(GestureEvent.LANE_LEFT);
          events.push(GestureEvent.LANE_LEFT);
        } else {
          this.currentLane = 0;
          events.push(GestureEvent.LANE_LEFT);
        }
      }
    } else if (this.currentLane === -1) {
      if (dx >= -this.config.exit_lane_thresh) {
        if (dx >= this.config.enter_lane_thresh) {
          this.currentLane = 1;
          events.push(GestureEvent.LANE_RIGHT);
          events.push(GestureEvent.LANE_RIGHT);
        } else {
          this.currentLane = 0;
          events.push(GestureEvent.LANE_RIGHT);
        }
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
