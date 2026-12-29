import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  GameState,
  LEVEL_UP_CELEBRATION_SEC,
  ObstacleType,
  SoundEffects,
} from '../src/game';
import { setLang, t } from '../src/i18n';

function dropCoinOnPlayer(state: GameState): void {
  state.coinsList = [{ id: 1, lane: 0, z: 0.88, collected: false }];
}

describe('Level-up congratulation insert', () => {
  beforeEach(() => setLang('ru'));

  it('pauses the run when a collected coin reaches a new level', () => {
    const state = new GameState();
    state.coins = 19; // next coin = 20 surfcoins -> level 2
    dropCoinOnPlayer(state);
    const outcome = state.update(0.016);
    expect(outcome.coinCollected).toBe(true);
    expect(outcome.levelUp).toBe(2);
    expect(state.level).toBe(2);
    expect(state.isPaused).toBe(true);
    expect(state.celebrationLevel).toBe(2);
    expect(state.celebrationRemaining).toBeCloseTo(LEVEL_UP_CELEBRATION_SEC, 5);
    expect(LEVEL_UP_CELEBRATION_SEC).toBeGreaterThanOrEqual(2);
  });

  it('freezes the scene during the insert and auto-resumes when it ends', () => {
    const state = new GameState();
    state.coins = 19;
    dropCoinOnPlayer(state);
    state.update(0.016);
    state.obstacles = [
      { id: 99, type: ObstacleType.LOW_HURDLE, lane: 0, z: 0.4, cleared: false },
    ];

    const step = 0.1;
    let elapsed = 0;
    let ended = false;
    let obstacleMoved = false;
    while (elapsed < LEVEL_UP_CELEBRATION_SEC + 0.5) {
      const before = state.obstacles[0].z;
      const outcome = state.update(step);
      elapsed += step;
      if (outcome.celebrationEnded) ended = true;
      if (elapsed < LEVEL_UP_CELEBRATION_SEC - step && state.obstacles[0]) {
        if (state.obstacles[0].z !== before) obstacleMoved = true;
        expect(state.isPaused).toBe(true);
      }
      if (ended && elapsed > LEVEL_UP_CELEBRATION_SEC) break;
    }

    expect(ended).toBe(true);
    expect(obstacleMoved).toBe(false);
    expect(state.isPaused).toBe(false);
    expect(state.celebrationLevel).toBe(0);
    expect(state.celebrationRemaining).toBe(0);

    // After the insert the run keeps going (no celebration flag any more).
    const after = state.update(step);
    expect(after.celebrationEnded).toBe(false);
    expect(after.levelUp).toBe(0);
  });

  it('does not celebrate when the coin does not cross a level threshold', () => {
    const state = new GameState();
    state.coins = 18; // 19 coins is still level 1
    dropCoinOnPlayer(state);
    const outcome = state.update(0.016);
    expect(outcome.coinCollected).toBe(true);
    expect(outcome.levelUp).toBe(0);
    expect(state.isPaused).toBe(false);
    expect(state.celebrationRemaining).toBe(0);
  });

  it('starts a new run without a pending celebration', () => {
    const state = new GameState();
    state.coins = 19;
    dropCoinOnPlayer(state);
    state.update(0.016);
    expect(state.isPaused).toBe(true);
    state.restart();
    expect(state.celebrationRemaining).toBe(0);
    expect(state.celebrationLevel).toBe(0);
    expect(state.isPaused).toBe(false);
  });

  it('has localized congratulation texts for the insert', () => {
    const ru = t('levelUp.title', { level: 4 });
    expect(ru).toContain('4');
    expect(ru).toMatch(/УРОВ/);
    expect(t('levelUp.subtitle').length).toBeGreaterThan(3);
    setLang('en');
    expect(t('levelUp.title', { level: 4 })).toContain('4');
    expect(t('levelUp.title', { level: 4 })).toMatch(/LEVEL/);
    setLang('ru');
  });

  it('wires the fanfare, fireworks and applause into the game loop', () => {
    const sounds = new SoundEffects();
    expect(typeof sounds.playLevelUpCelebration).toBe('function');
    const src = readFileSync(path.resolve(__dirname, '../src/game.ts'), 'utf-8');
    expect(src).toContain('playLevelUpCelebration');
    expect(src).toContain('outcome.levelUp');
    expect(src).toContain('drawLevelUpCelebration');
    // applause + whistle are part of the celebration sound design
    expect(src).toContain('playApplause');
    expect(src).toContain('playWhistle');
  });
});
