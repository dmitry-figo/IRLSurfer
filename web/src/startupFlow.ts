/**
 * Pure startup flow logic for the auto-fullscreen camera setup experience.
 *
 * No DOM access: holds the persisted auto-fullscreen preference and the
 * camera-setup -> game stage state machine, so it is unit-testable in Node.
 */

export type Stage = 'camera' | 'game';

export type StageEvent =
  | 'calibrationDone'
  | 'cameraDenied'
  | 'cameraError'
  | 'skipToGame';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const AUTO_FULLSCREEN_KEY = 'irlsurfer_auto_fullscreen';

/** Auto-fullscreen is on by default: convenient on small screens. */
export function loadAutoFullscreen(storage?: StorageLike | null): boolean {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return true;
  try {
    const raw = store.getItem(AUTO_FULLSCREEN_KEY);
    if (raw === '0' || raw === 'false' || raw === 'off') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAutoFullscreen(
  enabled: boolean,
  storage?: StorageLike | null,
): void {
  const store = storage === undefined ? safeLocalStorage() : storage;
  if (!store) return;
  try {
    store.setItem(AUTO_FULLSCREEN_KEY, enabled ? '1' : '0');
  } catch {
    // Storage may be unavailable (private mode / sandbox) — preference stays in-memory.
  }
}

function safeLocalStorage(): StorageLike | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/** Stage shown right after startup. */
export function initialStage(autoFullscreen: boolean): Stage {
  return autoFullscreen ? 'camera' : 'game';
}

/**
 * Resolve the next stage for a stage event.
 * The camera setup stage hands over to the game canvas once calibration is
 * finished or the user refuses / cannot use the camera.
 */
export function nextStage(
  current: Stage,
  _event: StageEvent,
  autoFullscreen: boolean,
): Stage {
  if (!autoFullscreen) return current;
  if (current === 'camera') return 'game';
  return current;
}
