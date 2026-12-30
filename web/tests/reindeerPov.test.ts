import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GameState, ObstacleType, SoundEffects } from '../src/game';
import {
  REINDEER_POV_DUCK_EVERY,
  REINDEER_POV_DURATION_SEC,
  REINDEER_POV_CAPTION,
  REINDEER_DUCK_STORAGE_KEY,
  REINDEER_POV_SCROLL_DISTANCE,
  REINDEER_POV_IMAGE_WIDTH_FACTOR,
  shouldShowReindeerPov,
  reindeerPovPose,
  reindeerPovScrollOffset,
  reindeerPovImageOffset,
  reindeerPovPanProgress,
  parseReindeerDucks,
  loadReindeerDucks,
  saveReindeerDucks,
} from '../src/reindeerPov';
import { setLang } from '../src/i18n';

function passReindeer(state: GameState, id: number) {
  state.obstacles = [
    { id, type: ObstacleType.HIGH_BEAM, lane: 0, z: 0.978, cleared: false },
  ];
  // Keep the hero tucked under the reindeer's belly.
  state.isDucking = true;
  state.duckTimer = 1;
  return state.update(0.1);
}

describe('Reindeer duck POV cutscene — pure logic', () => {
  it('fires on every tenth duck under a reindeer', () => {
    expect(REINDEER_POV_DUCK_EVERY).toBe(10);
    expect(shouldShowReindeerPov(0)).toBe(false);
    for (let n = 1; n <= 9; n++) expect(shouldShowReindeerPov(n)).toBe(false);
    expect(shouldShowReindeerPov(10)).toBe(true);
    expect(shouldShowReindeerPov(11)).toBe(false);
    expect(shouldShowReindeerPov(20)).toBe(true);
    expect(shouldShowReindeerPov(Number.NaN)).toBe(false);
    expect(shouldShowReindeerPov(-10)).toBe(false);
  });

  it('passes leg, then face, then leg across the screen in slow motion', () => {
    expect(REINDEER_POV_DURATION_SEC).toBe(1.5);
    expect(REINDEER_POV_CAPTION).toBe('ыэЭ???');

    // A normal reindeer sweeps left -> right: leg, upside-down face, leg.
    const a = reindeerPovPose(0.12);
    expect(a.mirrored).toBe(false);
    expect(a.direction).toBe(1);
    expect(a.firstLegVisible).toBe(true);
    expect(a.secondLegVisible).toBe(false);
    expect(a.headVisible).toBe(false);

    const b = reindeerPovPose(0.5);
    expect(b.firstLegVisible).toBe(false);
    expect(b.headVisible).toBe(true);
    expect(b.secondLegVisible).toBe(false);
    expect(b.captionPop).toBeGreaterThan(0.8);

    const c = reindeerPovPose(0.88);
    expect(c.firstLegVisible).toBe(false);
    expect(c.headVisible).toBe(false);
    expect(c.secondLegVisible).toBe(true);

    // Every element moves left -> right and appears one after another.
    expect(reindeerPovPose(0.05).firstLegX).toBeLessThan(reindeerPovPose(0.27).firstLegX);
    expect(reindeerPovPose(0.34).headX).toBeLessThan(reindeerPovPose(0.66).headX);
    expect(reindeerPovPose(0.72).secondLegX).toBeLessThan(reindeerPovPose(0.96).secondLegX);
    // Ordinal positions across the frame: leg -> face -> leg.
    expect(a.firstLegX).toBeLessThan(b.headX);
    expect(b.headX).toBeLessThan(c.secondLegX);

    // Caption pops in with the face and survives to the end.
    expect(reindeerPovPose(0).captionPop).toBe(0);
    expect(reindeerPovPose(1).captionPop).toBe(1);
    // Out-of-range progress is clamped.
    expect(reindeerPovPose(-2).progress).toBe(0);
    expect(reindeerPovPose(5).progress).toBe(1);
  });

  it('moves right -> left for a mirrored reindeer', () => {
    const mir = (t: number) => reindeerPovPose(t, true);
    const early = mir(0.12);
    expect(early.mirrored).toBe(true);
    expect(early.direction).toBe(-1);
    expect(early.firstLegVisible).toBe(true);
    expect(mir(0.5).headVisible).toBe(true);
    expect(mir(0.88).secondLegVisible).toBe(true);

    // Mirror image of the normal sweep: x decreases over time.
    expect(mir(0.05).firstLegX).toBeGreaterThan(mir(0.27).firstLegX);
    expect(mir(0.34).headX).toBeGreaterThan(mir(0.66).headX);
    expect(mir(0.72).secondLegX).toBeGreaterThan(mir(0.96).secondLegX);
    // And the order of arrival is mirrored across the frame.
    expect(mir(0.12).firstLegX).toBeGreaterThan(mir(0.5).headX);
    expect(mir(0.5).headX).toBeGreaterThan(mir(0.88).secondLegX);

    // Vertical eye-blink / tilt stay independent of direction.
    expect(mir(0.5).reindeerEyeOpen).toBeGreaterThan(0);
    expect(Math.abs(mir(0.5).headTilt)).toBeLessThan(0.3);
  });

  it('keeps all motion strictly horizontal and linear (no carousel/swirl)', () => {
    // Scroll offset is linear in progress, purely along x, sign follows direction.
    expect(reindeerPovScrollOffset(0, 1)).toBe(0);
    expect(reindeerPovScrollOffset(0.5, 1)).toBeCloseTo(-REINDEER_POV_SCROLL_DISTANCE / 2, 5);
    expect(reindeerPovScrollOffset(1, 1)).toBeCloseTo(-REINDEER_POV_SCROLL_DISTANCE, 5);
    expect(reindeerPovScrollOffset(0.25, 1) * 2).toBeCloseTo(
      reindeerPovScrollOffset(0.5, 1),
      5,
    );
    expect(reindeerPovScrollOffset(0.5, -1)).toBeCloseTo(
      -reindeerPovScrollOffset(0.5, 1),
      5,
    );
    expect(reindeerPovScrollOffset(0.5, 1, 2)).toBeCloseTo(
      reindeerPovScrollOffset(0.5, 1) * 2,
      5,
    );
    // Clamped, never NaN.
    expect(reindeerPovScrollOffset(-3, 1)).toBe(0);
    expect(reindeerPovScrollOffset(9, 1)).toBeCloseTo(-REINDEER_POV_SCROLL_DISTANCE, 5);
    expect(reindeerPovScrollOffset(Number.NaN, 1)).toBe(0);

    // The head never rotates or drops vertically: only x changes over time.
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(reindeerPovPose(t).headTilt).toBe(0);
      expect(reindeerPovPose(t, true).headTilt).toBe(0);
    }
    // Head sweep is linear too (no easing curve / carousel acceleration).
    const a = reindeerPovPose(0.4);
    const b = reindeerPovPose(0.5);
    const c = reindeerPovPose(0.6);
    expect(b.headX - a.headX).toBeCloseTo(c.headX - b.headX, 2);
  });

  it('drags the static 2x-wide picture uniformly across the frame in 1.5s', () => {
    expect(REINDEER_POV_DURATION_SEC).toBe(1.5);
    expect(REINDEER_POV_IMAGE_WIDTH_FACTOR).toBe(2);
    const w = 800;

    // Equal time steps give equal pan progress: constant speed, no slow-downs.
    expect(reindeerPovPanProgress(0)).toBe(0);
    expect(reindeerPovPanProgress(0.25)).toBeCloseTo(0.25, 5);
    expect(reindeerPovPanProgress(0.5)).toBeCloseTo(0.5, 5);
    expect(reindeerPovPanProgress(0.75)).toBeCloseTo(0.75, 5);
    expect(reindeerPovPanProgress(1)).toBeCloseTo(1, 5);
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const before = (reindeerPovPanProgress(p) - reindeerPovPanProgress(p - 0.001)) / 0.001;
      const after = (reindeerPovPanProgress(p + 0.001) - reindeerPovPanProgress(p)) / 0.001;
      expect(before).toBeCloseTo(1, 3);
      expect(after).toBeCloseTo(1, 3);
    }

    // Equal progress steps give equal x shifts (uniform picture drag).
    const step = 0.25;
    const dxStart = Math.abs(reindeerPovImageOffset(step, 1, w) - reindeerPovImageOffset(0, 1, w));
    const dxMid = Math.abs(
      reindeerPovImageOffset(0.5 + step / 2, 1, w) - reindeerPovImageOffset(0.5 - step / 2, 1, w),
    );
    const dxEnd = Math.abs(reindeerPovImageOffset(1, 1, w) - reindeerPovImageOffset(1 - step, 1, w));
    expect(dxStart).toBeCloseTo(200, 5);
    expect(dxMid).toBeCloseTo(dxStart, 5);
    expect(dxEnd).toBeCloseTo(dxStart, 5);

    // Normal reindeer: picture pans left -> right (reindeer enters from the left).
    expect(reindeerPovImageOffset(0, 1, w)).toBe(-800);
    expect(reindeerPovImageOffset(0.5, 1, w)).toBe(-400);
    expect(reindeerPovImageOffset(1, 1, w)).toBe(0);
    // Mirrored reindeer: picture pans right -> left.
    expect(reindeerPovImageOffset(0, -1, w)).toBe(0);
    expect(reindeerPovImageOffset(0.5, -1, w)).toBe(-400);
    expect(reindeerPovImageOffset(1, -1, w)).toBe(-800);
    // Picture always covers the whole frame during the pan.
    for (const dir of [1, -1] as const) {
      for (const t of [0, 0.1, 0.33, 0.5, 0.77, 1]) {
        const x = reindeerPovImageOffset(t, dir, w);
        expect(x).toBeLessThanOrEqual(0);
        expect(x + w * REINDEER_POV_IMAGE_WIDTH_FACTOR).toBeGreaterThanOrEqual(w);
      }
    }
    // At mid-progress the picture centre sits at the frame centre.
    for (const dir of [1, -1] as const) {
      const centre = reindeerPovImageOffset(0.5, dir, w) + (w * REINDEER_POV_IMAGE_WIDTH_FACTOR) / 2;
      expect(centre).toBeCloseTo(w / 2, 5);
    }
    // Clamped, never NaN.
    expect(reindeerPovImageOffset(Number.NaN, 1, w)).toBe(-800);
    expect(reindeerPovImageOffset(5, 1, w)).toBe(0);
  });
});

describe('Reindeer duck counter persistence', () => {
  const makeStorage = () => {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
    };
  };

  it('parses stored duck counts safely', () => {
    expect(parseReindeerDucks(null)).toBe(0);
    expect(parseReindeerDucks('')).toBe(0);
    expect(parseReindeerDucks('abc')).toBe(0);
    expect(parseReindeerDucks('-7')).toBe(0);
    expect(parseReindeerDucks('12')).toBe(12);
    expect(parseReindeerDucks('9.8')).toBe(9);
  });

  it('loads and saves the counter through injected storage', () => {
    const storage = makeStorage();
    expect(loadReindeerDucks(storage)).toBe(0);
    saveReindeerDucks(23, storage);
    expect(storage.map.get(REINDEER_DUCK_STORAGE_KEY)).toBe('23');
    expect(loadReindeerDucks(storage)).toBe(23);
    saveReindeerDucks(-5, storage);
    expect(loadReindeerDucks(storage)).toBe(0);
  });

  it('survives broken storage without throwing', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadReindeerDucks(broken)).toBe(0);
    expect(() => saveReindeerDucks(4, broken)).not.toThrow();
    expect(loadReindeerDucks(null)).toBe(0);
  });
});

describe('Reindeer duck POV cutscene — game state', () => {
  beforeEach(() => setLang('ru'));

  it('starts only on the 10th duck in the New Year skin', () => {
    const state = new GameState();
    state.skin = 'newyear';
    for (let i = 1; i <= 9; i++) {
      const outcome = passReindeer(state, i);
      expect(outcome.reindeerPovStarted).toBe(false);
      expect(state.reindeerDucks).toBe(i);
      expect(state.isPaused).toBe(false);
    }
    const tenth = passReindeer(state, 10);
    expect(tenth.reindeerPovStarted).toBe(true);
    // The cycle is complete: the counter resets for the next 10 ducks.
    expect(state.reindeerDucks).toBe(0);
    expect(state.isPaused).toBe(true);
    expect(state.reindeerPovRemaining).toBeCloseTo(REINDEER_POV_DURATION_SEC, 5);
    expect(state.reindeerPovProgress).toBe(0);
  });

  it('freezes the scene during the insert and auto-resumes after it', () => {
    const state = new GameState();
    state.skin = 'newyear';
    for (let i = 1; i <= 10; i++) passReindeer(state, i);
    state.obstacles = [
      { id: 50, type: ObstacleType.TALL_BLOCK, lane: 0, z: 0.4, cleared: false },
    ];

    let elapsed = 0;
    let ended = false;
    let moved = false;
    while (elapsed < REINDEER_POV_DURATION_SEC + 0.5) {
      const before = state.obstacles[0].z;
      const outcome = state.update(0.1);
      elapsed += 0.1;
      if (outcome.reindeerPovEnded) ended = true;
      if (!ended && state.obstacles[0]) {
        if (state.obstacles[0].z !== before) moved = true;
        expect(state.isPaused).toBe(true);
      }
      if (ended) break;
    }
    expect(ended).toBe(true);
    expect(moved).toBe(false);
    expect(state.isPaused).toBe(false);
    expect(state.reindeerPovRemaining).toBe(0);

    const after = state.update(0.1);
    expect(after.reindeerPovEnded).toBe(false);
    expect(after.reindeerPovStarted).toBe(false);
  });

  it('ignores ducks under a reindeer in other skins', () => {
    const state = new GameState();
    state.skin = 'classic';
    for (let i = 1; i <= 10; i++) {
      const outcome = passReindeer(state, i);
      expect(outcome.reindeerPovStarted).toBe(false);
    }
    expect(state.reindeerDucks).toBe(0);
    expect(state.isPaused).toBe(false);
  });

  it('remembers the mirrored art of the reindeer that triggered the insert', () => {
    const state = new GameState();
    state.skin = 'newyear';
    for (let i = 1; i <= 9; i++) passReindeer(state, i);
    state.obstacles = [
      { id: 10, type: ObstacleType.HIGH_BEAM, lane: 0, z: 0.978, cleared: false, mirrored: true },
    ];
    state.isDucking = true;
    state.duckTimer = 1;
    const outcome = state.update(0.1);
    expect(outcome.reindeerPovStarted).toBe(true);
    expect(state.reindeerPovMirrored).toBe(true);
    state.restart();
    expect(state.reindeerPovMirrored).toBe(false);
  });

  it('keeps the persistent duck counter and cancels the cutscene on restart', () => {
    const store = new Map<string, string>();
    const stub = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: stub,
    });
    try {
      const state = new GameState();
      state.skin = 'newyear';
      for (let i = 1; i <= 10; i++) passReindeer(state, i);
      expect(state.isPaused).toBe(true);
      // Reaching the cycle limit resets the stored counter.
      expect(store.get(REINDEER_DUCK_STORAGE_KEY)).toBe('0');
      state.restart();
      // Counter is persistent: the fresh run starts the next cycle from 0.
      expect(state.reindeerDucks).toBe(0);
      expect(state.reindeerPovRemaining).toBe(0);
      expect(state.isPaused).toBe(false);

      const reloaded = new GameState();
      expect(reloaded.reindeerDucks).toBe(0);
      reloaded.skin = 'newyear';
      const first = passReindeer(reloaded, 11);
      expect(reloaded.reindeerDucks).toBe(1);
      expect(first.reindeerPovStarted).toBe(false);
      expect(store.get(REINDEER_DUCK_STORAGE_KEY)).toBe('1');
      for (let i = 12; i <= 20; i++) {
        const before = reloaded.reindeerDucks;
        const outcome = passReindeer(reloaded, i);
        if (i === 20) {
          expect(outcome.reindeerPovStarted).toBe(true);
          expect(reloaded.reindeerDucks).toBe(0);
          expect(store.get(REINDEER_DUCK_STORAGE_KEY)).toBe('0');
        } else {
          expect(reloaded.reindeerDucks).toBe(before + 1);
          expect(outcome.reindeerPovStarted).toBe(false);
        }
      }
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('re-reads the counter from storage on start, resume and restart', () => {
    const store = new Map<string, string>();
    const stub = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: stub,
    });
    try {
      store.set(REINDEER_DUCK_STORAGE_KEY, '7');
      const state = new GameState();
      expect(state.reindeerDucks).toBe(7);

      // Start of a new run re-reads storage instead of keeping stale memory.
      store.set(REINDEER_DUCK_STORAGE_KEY, '11');
      state.restart();
      expect(state.reindeerDucks).toBe(11);

      // Resume after a manual pause picks up an external change.
      state.isPaused = true;
      state.update(0.1);
      store.set(REINDEER_DUCK_STORAGE_KEY, '17');
      state.isPaused = false;
      state.update(0.1);
      expect(state.reindeerDucks).toBe(17);

      // A duck read-modify-writes storage: never overwrites a newer value.
      state.skin = 'newyear';
      store.set(REINDEER_DUCK_STORAGE_KEY, '28');
      passReindeer(state, 1);
      expect(state.reindeerDucks).toBe(29);
      expect(store.get(REINDEER_DUCK_STORAGE_KEY)).toBe('29');

      // Auto-resume after the POV insert also re-reads storage.
      state.isPaused = false;
      state.reindeerPovRemaining = 0;
      store.set(REINDEER_DUCK_STORAGE_KEY, '9');
      state.reindeerDucks = 9;
      state.obstacles = [
        { id: 900, type: ObstacleType.HIGH_BEAM, lane: 0, z: 0.978, cleared: false },
      ];
      state.isDucking = true;
      state.duckTimer = 1;
      const started = state.update(0.1);
      expect(started.reindeerPovStarted).toBe(true);
      store.set(REINDEER_DUCK_STORAGE_KEY, '24');
      let ended = false;
      for (let i = 0; i < 80 && !ended; i++) {
        ended = state.update(0.1).reindeerPovEnded;
      }
      expect(ended).toBe(true);
      expect(state.reindeerDucks).toBe(24);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('renders the full-screen cutscene and plays the «ыэЭ???» voice', () => {
    const sounds = new SoundEffects();
    expect(typeof sounds.playReindeerPovVoice).toBe('function');
    const gameSrc = readFileSync(path.resolve(__dirname, '../src/game.ts'), 'utf-8');
    expect(gameSrc).toContain('drawReindeerPovCutscene');
    expect(gameSrc).toContain('playReindeerPovVoice');
    expect(gameSrc).toContain('outcome.reindeerPovStarted');
    const povSrc = readFileSync(
      path.resolve(__dirname, '../src/reindeerPov.ts'),
      'utf-8',
    );
    expect(povSrc).toContain('ыэЭ???');
    expect(gameSrc).toContain('ыэЭ');
    // Caption is sound only: nothing is drawn as text on screen.
    expect(povSrc).not.toContain('drawPovCaption');
    expect(povSrc).not.toContain('fillText');
    // The insert just pans the static 2x-wide SVG picture across the frame.
    expect(povSrc).toContain('drawImage');
    expect(povSrc).toContain('reindeer-pov-duck.svg');
    expect(povSrc).toContain('reindeerPovImageOffset');
    expect(povSrc).toContain('REINDEER_POV_IMAGE_WIDTH_FACTOR');
    expect(povSrc).not.toContain('drawGiantFir');
    expect(povSrc).not.toContain('#0a1226');
    expect(povSrc).not.toContain('stars');
    // POV: only what Ded Moroz sees — the reindeer, never Ded Moroz himself.
    expect(povSrc).not.toContain('drawDedMorozPov');
    expect(gameSrc).not.toContain('drawDedMorozPov');
    // Mirrored reindeer sweeps the other way.
    expect(povSrc).toContain('mirrored');
  });
});
