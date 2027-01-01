import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GameState, ObstacleType, type Lane } from '../src/game';
import {
  decideMasterclassAction,
  masterclassSnapshot,
  type MasterclassSnapshot,
} from '../src/masterclass';

function emptySnapshot(over: Partial<MasterclassSnapshot> = {}): MasterclassSnapshot {
  return {
    speed: 0.55,
    speedMultiplier: 1.0,
    targetLane: 0,
    currentLaneX: 0,
    isJumping: false,
    isDucking: false,
    isGameOver: false,
    isPaused: false,
    isHoverboardActive: false,
    obstacles: [],
    coins: [],
    ...over,
  };
}

/** Z position of an obstacle `leadSec` seconds before the collision corridor. */
function zForLead(leadSec: number, over: Partial<MasterclassSnapshot> = {}): number {
  const s = emptySnapshot(over);
  const vz = (0.45 + s.speed * 0.4) * s.speedMultiplier;
  return 0.86 - leadSec * vz;
}

describe('Masterclass pilot — pure decision logic', () => {
  it('takes the snapshot from the live game state', () => {
    const state = new GameState();
    state.targetLane = 1;
    state.currentLaneX = 0.5;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.4, cleared: false },
      { id: 2, lane: -1, type: ObstacleType.LOW_HURDLE, z: 0.2, cleared: true },
    ];
    state.coinsList = [
      { id: 3, lane: 1, z: 0.3, collected: false },
      { id: 4, lane: -1, z: 0.5, collected: true },
    ];
    const snap = masterclassSnapshot(state);
    expect(snap.speed).toBe(state.speed);
    expect(snap.targetLane).toBe(1);
    expect(snap.currentLaneX).toBe(0.5);
    expect(snap.obstacles).toHaveLength(1);
    expect(snap.obstacles[0].type).toBe(ObstacleType.TALL_BLOCK);
    expect(snap.coins).toHaveLength(1);
    expect(snap.coins[0].lane).toBe(1);
  });

  it('does nothing when the track is clear', () => {
    expect(decideMasterclassAction(emptySnapshot())).toBeNull();
  });

  it('does nothing while paused or game over', () => {
    const snap = emptySnapshot({
      obstacles: [{ lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.8 }],
    });
    expect(decideMasterclassAction({ ...snap, isPaused: true })).toBeNull();
    expect(decideMasterclassAction({ ...snap, isGameOver: true })).toBeNull();
  });

  it('steers toward a safe lane with prizes', () => {
    const snap = emptySnapshot({
      coins: [{ lane: 1, z: 0.3 }],
    });
    expect(decideMasterclassAction(snap)).toBe('right');
  });

  it('dodges a TALL_BLOCK ahead in the current lane', () => {
    const snap = emptySnapshot({
      obstacles: [{ lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.05 }],
    });
    const action = decideMasterclassAction(snap);
    expect(action === 'left' || action === 'right').toBe(true);
  });

  it('prefers the free lane with coins when dodging a TALL_BLOCK', () => {
    const snap = emptySnapshot({
      obstacles: [
        { lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.05 },
        { lane: -1, type: ObstacleType.TALL_BLOCK, z: 0.05 },
      ],
      coins: [{ lane: 1, z: 0.4 }],
    });
    expect(decideMasterclassAction(snap)).toBe('right');
  });

  it('jumps over an approaching LOW_HURDLE', () => {
    const snap = emptySnapshot();
    const z = zForLead(0.25, snap);
    const withHurdle: MasterclassSnapshot = {
      ...snap,
      obstacles: [{ lane: 0, type: ObstacleType.LOW_HURDLE, z }],
    };
    expect(decideMasterclassAction(withHurdle)).toBe('jump');
  });

  it('does not jump over a LOW_HURDLE that is still far away', () => {
    const snap = emptySnapshot();
    const z = zForLead(1.0, snap);
    const withHurdle: MasterclassSnapshot = {
      ...snap,
      obstacles: [{ lane: 0, type: ObstacleType.LOW_HURDLE, z }],
    };
    expect(decideMasterclassAction(withHurdle)).toBeNull();
  });

  it('does not jump again while already airborne', () => {
    const snap = emptySnapshot({ isJumping: true });
    const z = zForLead(0.25, snap);
    const withHurdle: MasterclassSnapshot = {
      ...snap,
      obstacles: [{ lane: 0, type: ObstacleType.LOW_HURDLE, z }],
    };
    expect(decideMasterclassAction(withHurdle)).toBeNull();
  });

  it('ducks under an approaching HIGH_BEAM', () => {
    const snap = emptySnapshot();
    const z = zForLead(0.2, snap);
    const withBeam: MasterclassSnapshot = {
      ...snap,
      obstacles: [{ lane: 0, type: ObstacleType.HIGH_BEAM, z }],
    };
    expect(decideMasterclassAction(withBeam)).toBe('duck');
  });

  it('ignores obstacles in another lane', () => {
    const snap = emptySnapshot();
    const z = zForLead(0.25, snap);
    const otherLane: MasterclassSnapshot = {
      ...snap,
      obstacles: [{ lane: 1, type: ObstacleType.LOW_HURDLE, z }],
    };
    expect(decideMasterclassAction(otherLane)).toBeNull();
  });

  it('covers the approaching obstacle at every speed multiplier', () => {
    for (const speedMultiplier of [0.5, 1.0, 1.5, 2.5]) {
      const snap = emptySnapshot({ speedMultiplier, speed: 1.0 });
      const z = zForLead(0.22, snap);
      const withBeam: MasterclassSnapshot = {
        ...snap,
        obstacles: [{ lane: 0, type: ObstacleType.HIGH_BEAM, z }],
      };
      expect(decideMasterclassAction(withBeam)).toBe('duck');
    }
  });
});

describe('Masterclass pilot — survives and earns in GameState', () => {  function applyAction(state: GameState, action: string | null): void {
    switch (action) {
      case 'left':
        state.moveLeft();
        break;
      case 'right':
        state.moveRight();
        break;
      case 'jump':
        state.jump();
        break;
      case 'duck':
        state.duck();
        break;
    }
  }

  it('dodges a TALL_BLOCK column and collects the coin trail in the free lane', () => {
    const state = new GameState();
    state.restart();
    state.speedMultiplier = 1.0;
    // Deterministic track: no random waves, only the entities placed below.
    state.spawnWave = () => {};
    state.spawnCoinTrail = () => {};
    state.obstacles = [
      { id: 100, lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.05, cleared: false },
      { id: 101, lane: -1, type: ObstacleType.TALL_BLOCK, z: 0.05, cleared: false },
    ];
    const trailId = 200;
    state.coinsList = [
      { id: 201, lane: 1 as Lane, z: 0.05, collected: false, trailId, trailSize: 3 },
      { id: 202, lane: 1 as Lane, z: 0.11, collected: false, trailId, trailSize: 3 },
      { id: 203, lane: 1 as Lane, z: 0.17, collected: false, trailId, trailSize: 3 },
    ];
    const startCoins = state.coins;
    for (let i = 0; i < 300 && !state.isGameOver; i++) {
      const action = decideMasterclassAction(masterclassSnapshot(state));
      applyAction(state, action);
      state.update(1 / 60);
    }
    expect(state.isGameOver).toBe(false);
    expect(state.coins).toBe(startCoins + 3);
  });

  it('jumps hurdles and ducks beams without crashing', () => {
    const state = new GameState();
    state.restart();
    state.spawnWave = () => {};
    state.spawnCoinTrail = () => {};
    state.obstacles = [
      { id: 300, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.05, cleared: false },
      { id: 301, lane: 0, type: ObstacleType.HIGH_BEAM, z: 0.45, cleared: false },
    ];
    for (let i = 0; i < 300 && !state.isGameOver; i++) {
      const action = decideMasterclassAction(masterclassSnapshot(state));
      applyAction(state, action);
      state.update(1 / 60);
    }
    expect(state.isGameOver).toBe(false);
    expect(state.obstacles.every((o) => o.cleared)).toBe(true);
  });

  it('survives a 20 s random track and keeps collecting prizes (seeded)', () => {
    const seeded = (seed: number) => {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
      };
    };
    const origRandom = Math.random;
    try {
      for (const seed of [7, 42, 1337]) {
        Math.random = seeded(seed);
        const state = new GameState();
        state.restart();
        const startCoins = state.coins;
        for (let i = 0; i < 60 * 20 && !state.isGameOver; i++) {
          applyAction(state, decideMasterclassAction(masterclassSnapshot(state)));
          state.update(1 / 60);
        }
        expect(state.isGameOver).toBe(false);
        expect(state.coins).toBeGreaterThan(startCoins + 10);
      }
    } finally {
      Math.random = origRandom;
    }
  });
});

describe('Masterclass dock button', () => {
  const htmlPath = path.resolve(__dirname, '../index.html');
  const html = readFileSync(htmlPath, 'utf-8');

  it('has a magic pictogram button with a Masterclass tooltip', () => {
    expect(html).toContain('id="btnMasterclass"');
    expect(html).toMatch(/id="btnMasterclass"[^>]*title="Мастеркласс"/);
    expect(html).toContain('✨');
  });
});
