import { describe, it, expect } from 'vitest';
import {
  AUTO_FULLSCREEN_KEY,
  initialStage,
  loadAutoFullscreen,
  nextStage,
  saveAutoFullscreen,
  Stage,
  StageEvent,
  StorageLike,
} from '../src/startupFlow';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    getItem(key: string): string | null {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key: string, value: string): void {
      data[key] = value;
    },
  };
}

describe('Auto-fullscreen preference persistence', () => {
  it('defaults to enabled when nothing is stored', () => {
    const storage = createMemoryStorage();
    expect(loadAutoFullscreen(storage)).toBe(true);
  });

  it('defaults to enabled when storage is unavailable', () => {
    expect(loadAutoFullscreen(null)).toBe(true);
    expect(loadAutoFullscreen(undefined)).toBe(true);
  });

  it('defaults to enabled when storage throws', () => {
    const broken: StorageLike = {
      getItem(): string | null {
        throw new Error('denied');
      },
      setItem(): void {
        throw new Error('denied');
      },
    };
    expect(loadAutoFullscreen(broken)).toBe(true);
    expect(() => saveAutoFullscreen(false, broken)).not.toThrow();
  });

  it('persists the disabled state and reads it back', () => {
    const storage = createMemoryStorage();
    saveAutoFullscreen(false, storage);
    expect(storage.data[AUTO_FULLSCREEN_KEY]).toBe('0');
    expect(loadAutoFullscreen(storage)).toBe(false);
  });

  it('persists re-enabled state and reads it back', () => {
    const storage = createMemoryStorage({ [AUTO_FULLSCREEN_KEY]: '0' });
    saveAutoFullscreen(true, storage);
    expect(loadAutoFullscreen(storage)).toBe(true);
  });

  it('treats legacy/garbage stored values as enabled', () => {
    expect(loadAutoFullscreen(createMemoryStorage({ [AUTO_FULLSCREEN_KEY]: 'garbage' }))).toBe(true);
    expect(loadAutoFullscreen(createMemoryStorage({ [AUTO_FULLSCREEN_KEY]: 'false' }))).toBe(false);
  });
});

describe('Startup stage selection', () => {
  it('starts in the camera setup stage when auto-fullscreen is enabled', () => {
    expect(initialStage(true)).toBe<Stage>('camera');
  });

  it('starts in the game stage (legacy layout) when auto-fullscreen is disabled', () => {
    expect(initialStage(false)).toBe<Stage>('game');
  });
});

describe('Stage transitions', () => {
  const EVENTS: StageEvent[] = [
    'calibrationDone',
    'cameraDenied',
    'cameraError',
    'skipToGame',
  ];

  it.each(EVENTS)(
    'moves from camera setup to the game stage on %s',
    (event: StageEvent) => {
      expect(nextStage('camera', event, true)).toBe<Stage>('game');
    },
  );

  it('keeps the camera stage when auto-fullscreen is disabled', () => {
    expect(nextStage('camera', 'calibrationDone', false)).toBe<Stage>('camera');
  });

  it('stays in the game stage regardless of camera events', () => {
    for (const event of EVENTS) {
      expect(nextStage('game', event, true)).toBe<Stage>('game');
    }
  });
});
