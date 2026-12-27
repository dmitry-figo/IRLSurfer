import { describe, it, expect } from 'vitest';
import { Frame, Landmark } from '../src/landmarks';

function lm(x: number, y: number, visibility: number): Landmark {
  return { x, y, z: 0, visibility };
}

/** Torso frame built from shoulders + hips with explicit visibilities. */
function torsoFrame(
  shoulderVis: number,
  hipVis: number,
  hipOffsetX = 0,
  hipOffsetY = 0,
): Frame {
  return new Frame(
    1.0,
    lm(0.60, 0.30, shoulderVis), // left shoulder
    lm(0.40, 0.30, shoulderVis), // right shoulder
    lm(0.60 + hipOffsetX, 0.50 + hipOffsetY, hipVis), // left hip
    lm(0.40 + hipOffsetX, 0.50 + hipOffsetY, hipVis), // right hip
    lm(0.70, 0.45, 1.0),
    lm(0.30, 0.45, 1.0),
  );
}

describe('frame geometry uses shoulders', () => {
  it('keeps the plain torso midpoint when every landmark is visible', () => {
    const f = torsoFrame(1.0, 1.0);
    expect(f.centerX).toBeCloseTo(0.5, 6);
    expect(f.centerY).toBeCloseTo(0.4, 6);
  });

  it('collapses onto the shoulder midpoint when the hips are invisible', () => {
    const f = torsoFrame(0.9, 0.0, 0.25, -0.25);
    expect(f.centerX).toBeCloseTo(0.5, 6);
    expect(f.centerY).toBeCloseTo(0.3, 6);
  });

  it('barely moves the center for badly detected hips', () => {
    // Hips drifting sideways with low confidence must not shift the body center
    const clean = torsoFrame(0.9, 0.9);
    const noisyHips = torsoFrame(0.9, 0.05, 0.25, 0);
    expect(Math.abs(noisyHips.centerX - clean.centerX)).toBeLessThan(0.05);
    // ...and the vertical center lands on the shoulders instead of the noise
    expect(Math.abs(noisyHips.centerY - 0.30)).toBeLessThan(0.05);
  });

  it('translates the vertical center with the shoulders', () => {
    const still = torsoFrame(1.0, 1.0);
    const moved = new Frame(
      1.0,
      lm(0.60, 0.20, 1.0),
      lm(0.40, 0.20, 1.0),
      lm(0.60, 0.40, 1.0),
      lm(0.40, 0.40, 1.0),
      lm(0.70, 0.35, 1.0),
      lm(0.30, 0.35, 1.0),
    );
    expect(still.centerY - moved.centerY).toBeCloseTo(0.10, 6);
  });

  it('measures shoulder width from the shoulders', () => {
    expect(torsoFrame(1.0, 1.0).shoulderWidth).toBeCloseTo(0.20, 6);
  });
});

describe('frame validity', () => {
  it('accepts a frame whose hips are below the visibility threshold', () => {
    // Real bodies often have occluded hips under pose_landmarker_lite;
    // shoulders alone are enough to track steps, jumps and ducks.
    expect(torsoFrame(0.9, 0.1).isValid(0.5)).toBe(true);
  });

  it('rejects a frame whose shoulders are not visible', () => {
    expect(torsoFrame(0.2, 0.9).isValid(0.5)).toBe(false);
  });

  it('rejects a degenerate zero-width shoulder pair', () => {
    const f = new Frame(
      1.0,
      lm(0.5, 0.3, 0.9),
      lm(0.5, 0.3, 0.9),
      lm(0.5, 0.5, 0.9),
      lm(0.5, 0.5, 0.9),
      lm(0.6, 0.4, 0.9),
      lm(0.4, 0.4, 0.9),
    );
    expect(f.isValid(0.5)).toBe(false);
  });

  it('treats a missing visibility value as fully visible', () => {
    const f = new Frame(
      1.0,
      { x: 0.6, y: 0.3 },
      { x: 0.4, y: 0.3 },
      { x: 0.6, y: 0.5 },
      { x: 0.4, y: 0.5 },
      { x: 0.7, y: 0.4 },
      { x: 0.3, y: 0.4 },
    );
    expect(f.isValid(0.5)).toBe(true);
  });
});
