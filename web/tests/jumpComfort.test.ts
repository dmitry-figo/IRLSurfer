import { describe, it, expect, beforeEach } from 'vitest';
import { GameState, ObstacleType } from '../src/game';

/**
 * Jump comfort tuning:
 *  1) apex height is 10% higher than the original 2.4 / 6.5 tuning;
 *  2) the obstacle collision zone is narrowed to z in [0.86, 0.95];
 *  3) a descending contact with a hurdle that has not cleared the zone is a
 *     "bonk": no hit, the descent is suspended until the hurdle leaves the zone.
 */
describe('Jump comfort: higher apex', () => {
  it('raises the jump apex by 10% without touching gravity', () => {
    const state = new GameState();
    // Original tuning: v0 = 2.4, g = 6.5 -> apex = 2.4^2 / 13 = 0.4431.
    const ORIGINAL_APEX = (2.4 * 2.4) / (2 * 6.5);
    const analyticApex = (state.JUMP_INITIAL_VELOCITY * state.JUMP_INITIAL_VELOCITY) / (2 * -state.GRAVITY);
    expect(analyticApex).toBeCloseTo(ORIGINAL_APEX * 1.1, 3);

    // Simulated apex matches the analytic +10% height.
    state.jump();
    let apex = 0;
    for (let i = 0; i < 400 && state.isJumping; i++) {
      state.update(1 / 240);
      apex = Math.max(apex, state.jumpY);
    }
    expect(apex).toBeCloseTo(analyticApex, 1);
    expect(state.jumpY).toBe(0);
    expect(state.isJumping).toBe(false);
  });
});

describe('Jump comfort: narrowed obstacle collision zone', () => {
  let state: GameState;
  beforeEach(() => {
    state = new GameState();
  });

  const hurdleAt = (z: number): void => {
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z, cleared: false },
    ];
  };

  it('does not hit when the hurdle is still below the zone (z < 0.86)', () => {
    hurdleAt(0.855);
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(false);
    expect(state.isGameOver).toBe(false);
  });

  it('does not hit when the hurdle has just passed the zone (z > 0.95)', () => {
    hurdleAt(0.951);
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(false);
    expect(state.isGameOver).toBe(false);
  });

  it('still hits inside the narrowed zone (0.86..0.95)', () => {
    hurdleAt(0.88);
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(true);
    expect(state.isGameOver).toBe(true);
  });
});

describe('Jump comfort: bonk (descending contact) instead of a hit', () => {
  let state: GameState;
  beforeEach(() => {
    state = new GameState();
  });

  it('holds the descent at the clearance height until the hurdle passes, then lands', () => {
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.87, cleared: false },
    ];
    state.jump();
    state.jumpY = 0.25;
    state.jumpVelocity = -1.5; // descending onto the hurdle

    // First frame: still above the clearance height -> no hit, no bonk yet.
    let outcome = state.update(0.01);
    expect(outcome.collision).toBe(false);
    expect(state.jumpY).toBeGreaterThan(0.22);
    expect(state.bonkHold).toBe(false);

    // Second frame: descent crosses the hurdle top -> bonk, no hit.
    outcome = state.update(0.01);
    expect(outcome.collision).toBe(false);
    expect(state.isGameOver).toBe(false);
    expect(state.isJumping).toBe(true);
    expect(state.jumpY).toBeCloseTo(0.22, 5);
    expect(state.jumpVelocity).toBe(0);

    // While the hurdle is still inside the collision zone the descent is held.
    let heldFrames = 0;
    while (state.obstacles[0].z <= 0.95 && heldFrames < 100) {
      outcome = state.update(0.01);
      expect(outcome.collision).toBe(false);
      expect(state.isGameOver).toBe(false);
      expect(state.isJumping).toBe(true);
      expect(state.jumpY).toBeCloseTo(0.22, 5);
      heldFrames++;
    }
    expect(heldFrames).toBeGreaterThan(0);

    // Once the hurdle is past the zone the hero finishes the landing.
    for (let i = 0; i < 100 && state.isJumping; i++) state.update(0.01);
    expect(state.jumpY).toBe(0);
    expect(state.isJumping).toBe(false);
    expect(state.isGameOver).toBe(false);
    // The bonked hurdle still counts as a cleared leap.
    expect(state.jumpsPerformed).toBe(1);
  });

  it('still hits a late jump that has not reached the clearance height yet', () => {
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.90, cleared: false },
    ];
    state.jump();
    state.jumpY = 0.05;
    state.jumpVelocity = 2.0; // still rising ("late jump")
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(true);
    expect(state.isGameOver).toBe(true);
  });

  it('still hits when the hero is on the ground (no jump at all)', () => {
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.90, cleared: false },
    ];
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(true);
    expect(state.isGameOver).toBe(true);
  });

  it('a descending contact under a HIGH_BEAM is not a bonk', () => {
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.90, cleared: false },
    ];
    state.jump();
    state.jumpY = 0.25;
    state.jumpVelocity = -1.5;
    const outcome = state.update(0.001);
    expect(outcome.collision).toBe(true);
    expect(state.isGameOver).toBe(true);
  });

  it('does not bonk with a hurdle in another lane', () => {
    state.obstacles = [
      { id: 1, lane: 1, type: ObstacleType.LOW_HURDLE, z: 0.90, cleared: false },
    ];
    state.jump();
    state.jumpY = 0.25;
    state.jumpVelocity = -1.5;
    const outcome = state.update(0.02);
    expect(outcome.collision).toBe(false);
    expect(state.jumpY).toBeLessThan(0.25);
    expect(state.bonkHold).toBe(false);
  });
});
