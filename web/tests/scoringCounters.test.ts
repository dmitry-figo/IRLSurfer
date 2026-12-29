import { describe, it, expect, beforeEach } from 'vitest';
import { GameState, ObstacleType } from '../src/game';

describe('Jump and duck counters count successfully passed obstacles only', () => {
  let state: GameState;

  beforeEach(() => {
    state = new GameState();
  });

  it('does not count raw jump and duck inputs', () => {
    state.jump();
    state.update(0.1);
    expect(state.jumpsPerformed).toBe(0);

    // Repeated duck presses (key auto-repeat, already ducking) must not count.
    state.duck();
    state.duck();
    state.duck();
    expect(state.ducksPerformed).toBe(0);
  });

  it('counts a Leap obstacle passed in the player lane as a jump', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.jumpsPerformed).toBe(1);
    expect(state.ducksPerformed).toBe(0);
    expect(state.obstaclesCleared).toBe(1);
  });

  it('counts a Duck obstacle passed in the player lane as a duck', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.ducksPerformed).toBe(1);
    expect(state.jumpsPerformed).toBe(0);
  });

  it('does not count Carve obstacles as jumps or ducks', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.jumpsPerformed).toBe(0);
    expect(state.ducksPerformed).toBe(0);
  });

  it('ignores obstacles left in another lane', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 1, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false },
      { id: 2, lane: -1, type: ObstacleType.HIGH_BEAM, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.jumpsPerformed).toBe(0);
    expect(state.ducksPerformed).toBe(0);
  });

  it('does not count an obstacle absorbed by the shield', () => {
    state.currentLaneX = 0;
    state.isHoverboardActive = true;
    state.hoverboardRemainingSec = 5;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.88, cleared: false },
    ];
    state.update(0.016);
    expect(state.jumpsPerformed).toBe(0);
    expect(state.ducksPerformed).toBe(0);
  });
});

describe('Cruise speed multiplier does not multiply score', () => {
  it('awards the same time score at 1.0x and 2.5x', () => {
    const slow = new GameState();
    slow.setSpeedMultiplier(1.0);
    const fast = new GameState();
    fast.setSpeedMultiplier(2.5);

    slow.update(0.05);
    fast.update(0.05);
    expect(fast.score).toBeCloseTo(slow.score, 6);
  });

  it('still speeds up track progression and obstacle spawning', () => {
    const slow = new GameState();
    slow.setSpeedMultiplier(1.0);
    const fast = new GameState();
    fast.setSpeedMultiplier(2.5);

    for (let i = 0; i < 10; i++) {
      slow.update(0.05);
      fast.update(0.05);
    }
    expect(slow.obstacles.length).toBe(0);
    expect(fast.obstacles.length).toBeGreaterThan(0);
  });
});

describe('Coin series (combo) counts consecutively completed coin trails', () => {
  let state: GameState;

  const trailCoin = (id: number, lane: -1 | 0 | 1, z: number, trailId: number) => ({
    id,
    lane,
    z,
    collected: false,
    trailId,
    trailSize: 3,
  });

  beforeEach(() => {
    state = new GameState();
  });

  it('spawnCoinTrail tags all 3 coins with the same trail id and size', () => {
    state.spawnCoinTrail();
    expect(state.coinsList).toHaveLength(3);
    const ids = state.coinsList.map((c) => c.trailId);
    expect(ids[0]).toBeDefined();
    expect(ids.every((id) => id === ids[0])).toBe(true);
    expect(state.coinsList.every((c) => c.trailSize === 3)).toBe(true);
  });

  it('does not grow series when a trail is only partially collected', () => {
    state.currentLaneX = 0;
    state.coinsList = [
      trailCoin(1, 0, 0.9, 100),
      trailCoin(2, 1, 0.9, 100),
      trailCoin(3, 0, 0.9, 100),
    ];
    state.update(0.016);
    expect(state.coins).toBe(2);
    expect(state.combo).toBe(0);
  });

  it('grows series by 1 per fully collected trail and ignores obstacle clears', () => {
    state.currentLaneX = 0;
    state.coinsList = [
      trailCoin(1, 0, 0.9, 100),
      trailCoin(2, 0, 0.9, 100),
      trailCoin(3, 0, 0.9, 100),
    ];
    state.obstacles = [
      { id: 50, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.coins).toBe(3);
    expect(state.combo).toBe(1);
    expect(state.maxCombo).toBe(1);
    expect(state.jumpsPerformed).toBe(1);

    state.obstacles = [
      { id: 51, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.combo).toBe(1);
  });

  it('resets series to 0 as soon as an uncollected coin is left behind', () => {
    state.currentLaneX = 0;
    state.coinsList = [
      trailCoin(1, 0, 0.9, 100),
      trailCoin(2, 0, 0.9, 100),
      trailCoin(3, 0, 0.9, 100),
    ];
    state.update(0.016);
    expect(state.combo).toBe(1);

    state.coinsList = [
      trailCoin(4, 0, 0.7, 101),
      trailCoin(5, 1, 0.96, 101),
      trailCoin(6, 0, 0.76, 101),
    ];
    state.update(0.016);
    expect(state.coinsList.find((c) => c.id === 5)?.collected).toBe(false);
    expect(state.combo).toBe(0);

    state.coinsList = [
      trailCoin(7, 0, 0.9, 102),
      trailCoin(8, 0, 0.9, 102),
      trailCoin(9, 0, 0.9, 102),
    ];
    state.update(0.016);
    expect(state.combo).toBe(1);
  });

  it('applies the current series as coin bonus multiplier', () => {
    state.currentLaneX = 0;
    state.coinsList = [
      trailCoin(1, 0, 0.9, 100),
      trailCoin(2, 0, 0.9, 100),
      trailCoin(3, 0, 0.9, 100),
    ];
    state.update(0.016);
    expect(state.combo).toBe(1);

    state.coinsList = [
      trailCoin(4, 0, 0.9, 101),
      trailCoin(5, 0, 0.9, 101),
      trailCoin(6, 0, 0.9, 101),
    ];
    state.update(0.016);
    expect(state.combo).toBe(2);

    state.coinsList = [
      trailCoin(7, 0, 0.9, 102),
      trailCoin(8, 0, 0.9, 102),
      trailCoin(9, 0, 0.9, 102),
    ];
    state.update(0.016);
    expect(state.floatingTexts.some((f) => f.text === '+100')).toBe(true);
    expect(state.combo).toBe(3);
  });

  it('resets series on restart', () => {
    state.addCombo(2);
    expect(state.combo).toBe(2);
    state.restart();
    expect(state.combo).toBe(0);
    expect(state.maxCombo).toBe(0);
  });
});
