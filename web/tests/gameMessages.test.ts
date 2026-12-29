import { describe, it, expect, beforeEach } from 'vitest';
import { GameState, ObstacleType, COIN_TRAIL_SIZE } from '../src/game';
import { setLang, t } from '../src/i18n';

describe('Supportive in-game messages are meaningful and not spammy', () => {
  let state: GameState;

  beforeEach(() => {
    setLang('ru');
    state = new GameState();
  });

  const scoreDeltaOverControl = (setup: (s: GameState) => void): number => {
    const test = new GameState();
    setup(test);
    const control = new GameState();
    test.update(0.016);
    control.update(0.016);
    return test.score - control.score;
  };

  it('rewards and announces only an obstacle cleared in the player lane', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 1, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false },
      { id: 2, lane: -1, type: ObstacleType.HIGH_BEAM, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.floatingTexts).toHaveLength(0);
    expect(
      scoreDeltaOverControl((s) => {
        s.currentLaneX = 0;
        s.obstacles = [
          { id: 1, lane: 1, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false },
          { id: 2, lane: -1, type: ObstacleType.HIGH_BEAM, z: 0.98, cleared: false },
        ];
      }),
    ).toBeCloseTo(0, 6);
  });

  it('prints the actual bonus awarded, not a hardcoded number', () => {
    state.currentLaneX = 0;
    state.combo = 2;
    state.obstacles = [{ id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false }];
    state.update(0.016);
    expect(state.floatingTexts).toHaveLength(1);
    expect(state.floatingTexts[0].text).toContain('+60');
    expect(
      scoreDeltaOverControl((s) => {
        s.currentLaneX = 0;
        s.combo = 2;
        s.obstacles = [{ id: 1, lane: 0, type: ObstacleType.LOW_HURDLE, z: 0.98, cleared: false }];
      }),
    ).toBeCloseTo(60, 6);
  });

  it('merges a Carve row into a single message with the summed bonus', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: -1, type: ObstacleType.TALL_BLOCK, z: 0.98, cleared: false },
      { id: 2, lane: 1, type: ObstacleType.TALL_BLOCK, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.floatingTexts).toHaveLength(1);
    expect(state.floatingTexts[0].text).toContain('+80');
  });

  it('does not announce a Carve block that the player never avoided', () => {
    state.currentLaneX = 0;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.98, cleared: false },
    ];
    state.update(0.016);
    expect(state.floatingTexts).toHaveLength(0);
  });

  it('tells the truth about the shield absorbing a hit', () => {
    state.currentLaneX = 0;
    state.isHoverboardActive = true;
    state.hoverboardRemainingSec = 5;
    state.obstacles = [
      { id: 1, lane: 0, type: ObstacleType.TALL_BLOCK, z: 0.88, cleared: false },
    ];
    state.update(0.016);
    expect(state.floatingTexts).toHaveLength(1);
    expect(state.floatingTexts[0].text).toMatch(/ЩИТ.*УДАР/);
    expect(t('float.deflect')).not.toMatch(/НАКОПЛЕНО/i);
  });

  it('labels the shield consistently in the HUD bar and float text', () => {
    expect(t('hud.superSurfActive')).toBe('ВОЛНОВОЙ ЩИТ');
    expect(t('float.shield')).toContain('ВОЛНОВОЙ ЩИТ');
    setLang('en');
    expect(t('hud.superSurfActive')).toBe('WAVE SHIELD');
    expect(t('float.shield')).toContain('WAVE SHIELD');
  });

  it('uses the same prizes x trails series format as the final report', () => {
    state.addCombo(1);
    const last = state.floatingTexts[state.floatingTexts.length - 1];
    expect(last.text).toBe(`СЕРИЯ ${COIN_TRAIL_SIZE}x1!`);
    expect(t('hud.combo', { prizes: COIN_TRAIL_SIZE, trails: 2 })).toBe('СЕРИЯ 3x2');
    expect(t('gameOver.maxCombo', { prizes: 3, trails: 2 })).toBe('МАКС. СЕРИЯ: 3x2');
  });
});
