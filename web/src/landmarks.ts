/**
 * Landmark and Frame data structures for IRLSurfer Web Runtime.
 */

export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/**
 * Visibility-weighted average of `[value, visibility]` pairs.
 * Missing visibility counts as fully visible; non-positive weight total falls
 * back to the plain unweighted mean so a totally unseen frame stays finite.
 */
function weightedCenter(points: Array<[number, number | undefined]>): number {
  let sum = 0;
  let weight = 0;
  for (const [value, visibility] of points) {
    const w = Math.max(0, Math.min(1, visibility ?? 1.0));
    sum += value * w;
    weight += w;
  }
  if (weight <= 1e-6) {
    return points.reduce((acc, [value]) => acc + value, 0) / points.length;
  }
  return sum / weight;
}

export interface LandmarkDict {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface FrameDict {
  timestamp: number;
  left_shoulder: LandmarkDict;
  right_shoulder: LandmarkDict;
  left_hip: LandmarkDict;
  right_hip: LandmarkDict;
  left_wrist: LandmarkDict;
  right_wrist: LandmarkDict;
  nose?: LandmarkDict | null;
}

export class Frame {
  readonly timestamp: number;
  readonly leftShoulder: Landmark;
  readonly rightShoulder: Landmark;
  readonly leftHip: Landmark;
  readonly rightHip: Landmark;
  readonly leftWrist: Landmark;
  readonly rightWrist: Landmark;
  readonly nose: Landmark | null;

  constructor(
    timestamp: number,
    leftShoulder: Landmark,
    rightShoulder: Landmark,
    leftHip: Landmark,
    rightHip: Landmark,
    leftWrist: Landmark,
    rightWrist: Landmark,
    nose: Landmark | null = null,
  ) {
    this.timestamp = timestamp;
    this.leftShoulder = leftShoulder;
    this.rightShoulder = rightShoulder;
    this.leftHip = leftHip;
    this.rightHip = rightHip;
    this.leftWrist = leftWrist;
    this.rightWrist = rightWrist;
    this.nose = nose;
  }

  /**
   * 2D Euclidean distance between left and right shoulders.
   */
  get shoulderWidth(): number {
    return Math.hypot(
      this.leftShoulder.x - this.rightShoulder.x,
      this.leftShoulder.y - this.rightShoulder.y,
    );
  }

  /**
   * Horizontal midpoint of the shoulders: the stable tracking anchor.
   *
   * Shoulders are the only landmarks the lite model reports with consistently
   * high visibility, and they carry the whole gesture geometry (position and
   * scale). Tracking them directly means the measured displacement cannot be
   * polluted by the hips fading in and out — a visibility-weighted torso center
   * slides by ~0.15 frame units when the hips drop out, which after normalizing
   * by the ~0.26 shoulder width reads as a 0.5+ vertical jump that never
   * happened.
   */
  get shoulderCenterX(): number {
    return (this.leftShoulder.x + this.rightShoulder.x) / 2;
  }

  /** Vertical midpoint of the shoulders: the stable tracking anchor. */
  get shoulderCenterY(): number {
    return (this.leftShoulder.y + this.rightShoulder.y) / 2;
  }

  /**
   * Horizontal torso midpoint: visibility-weighted average of shoulders and
   * hips. Kept as the calibration/diagnostic reference (the baseline `baseX` is
   * expressed in these units); gesture displacement is measured from the
   * shoulder anchor `shoulderCenterX`, which does not jump when hip visibility
   * changes.
   */
  get centerX(): number {
    return weightedCenter([
      [this.leftShoulder.x, this.leftShoulder.visibility],
      [this.rightShoulder.x, this.rightShoulder.visibility],
      [this.leftHip.x, this.leftHip.visibility],
      [this.rightHip.x, this.rightHip.visibility],
    ]);
  }

  /**
   * Vertical torso midpoint: visibility-weighted average of shoulders and
   * hips. Same role as `centerX`: reference/diagnostic value, while the
   * gesture geometry is anchored on `shoulderCenterY`.
   */
  get centerY(): number {
    return weightedCenter([
      [this.leftShoulder.y, this.leftShoulder.visibility],
      [this.rightShoulder.y, this.rightShoulder.visibility],
      [this.leftHip.y, this.leftHip.visibility],
      [this.rightHip.y, this.rightHip.visibility],
    ]);
  }

  /**
   * Check if essential torso landmarks meet visibility threshold and geometry is valid.
   *
   * Only the shoulders are required: they carry the whole gesture geometry
   * (center + width). Requiring visible hips silently dropped seconds of
   * perfectly usable frames.
   */
  isValid(minVisibility = 0.5): boolean {
    const coreLandmarks = [this.leftShoulder, this.rightShoulder];
    return (
      coreLandmarks.every((lm) => (lm.visibility ?? 1.0) >= minVisibility) &&
      this.shoulderWidth > 1e-4
    );
  }

  /**
   * Create a Frame instance from a dictionary representation.
   */
  static fromDict(data: FrameDict): Frame {
    const toLandmark = (raw: LandmarkDict): Landmark => ({
      x: Number(raw.x),
      y: Number(raw.y),
      z: Number(raw.z ?? 0.0),
      visibility: Number(raw.visibility ?? 1.0),
    });

    return new Frame(
      Number(data.timestamp),
      toLandmark(data.left_shoulder),
      toLandmark(data.right_shoulder),
      toLandmark(data.left_hip),
      toLandmark(data.right_hip),
      toLandmark(data.left_wrist),
      toLandmark(data.right_wrist),
      data.nose ? toLandmark(data.nose) : null,
    );
  }

  /**
   * Create a Frame instance from MediaPipe Pose landmarks list.
   *
   * MediaPipe Pose indices:
   * 0: NOSE
   * 11: LEFT_SHOULDER
   * 12: RIGHT_SHOULDER
   * 15: LEFT_WRIST
   * 16: RIGHT_WRIST
   * 23: LEFT_HIP
   * 24: RIGHT_HIP
   */
  static fromMediaPipe(rawLandmarks: Landmark[], timestamp: number): Frame {
    const getLm = (idx: number): Landmark => {
      const item = rawLandmarks[idx];
      if (!item) {
        return { x: 0, y: 0, z: 0, visibility: 0 };
      }
      return {
        x: Number(item.x),
        y: Number(item.y),
        z: Number(item.z ?? 0.0),
        visibility: Number(item.visibility ?? 1.0),
      };
    };

    return new Frame(
      timestamp,
      getLm(11),
      getLm(12),
      getLm(23),
      getLm(24),
      getLm(15),
      getLm(16),
      rawLandmarks.length > 0 ? getLm(0) : null,
    );
  }
}
