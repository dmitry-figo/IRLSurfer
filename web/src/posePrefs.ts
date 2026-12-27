/**
 * Pure pose-delegate preference logic (no DOM, no MediaPipe).
 *
 * Rule: the GPU delegate is the default and the only delegate worth
 * remembering. A CPU fallback is a per-session accident (a transient GPU init
 * failure), so it must never be persisted — otherwise a single failure pins
 * every later launch to slow CPU inference. Asking for CPU is done explicitly
 * with `?delegate=cpu`.
 */

export type PoseDelegateName = 'GPU' | 'CPU';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const POSE_DELEGATE_KEY = 'irlsurfer_pose_delegate';

/** Explicit delegate choice from the URL query string (`?delegate=cpu|gpu`). */
export function delegateFromQuery(search: string): PoseDelegateName | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('delegate');
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (value === 'cpu') return 'CPU';
  if (value === 'gpu') return 'GPU';
  return null;
}

/**
 * Delegate to start with: URL wins, then a remembered successful GPU.
 * A cached `cpu` value is a legacy auto-fallback record: drop it and use GPU.
 */
export function preferredDelegate(
  search: string,
  storage?: StorageLike | null,
): PoseDelegateName {
  const fromQuery = delegateFromQuery(search);
  if (fromQuery !== null) return fromQuery;
  if (storage) {
    try {
      if (storage.getItem(POSE_DELEGATE_KEY) === 'cpu') {
        storage.removeItem(POSE_DELEGATE_KEY);
      }
    } catch {
      // storage may be unavailable (private mode); preference is optional
    }
  }
  return 'GPU';
}

/** Persist a GPU success only. CPU is never remembered. */
export function rememberDelegate(
  delegate: PoseDelegateName,
  storage?: StorageLike | null,
): void {
  if (delegate !== 'GPU' || !storage) return;
  try {
    storage.setItem(POSE_DELEGATE_KEY, 'gpu');
  } catch {
    // ignore quota / private mode errors
  }
}

/**
 * Delegate order inside the pose worker.
 *
 * Measured on the reference laptop (Intel UHD Graphics 630) with a real body in
 * frame: GPU inside the worker runs ~70 ms per frame (~14 Hz), CPU (XNNPACK)
 * ~105 ms (~9-10 Hz). The earlier "CPU is faster" reading came from a synthetic
 * fake-camera video and was a methodology error, so GPU goes first again and
 * CPU stays as the fallback. An explicit `?delegate=` still wins.
 */
export function workerDelegateOrder(search: string): PoseDelegateName[] {
  const explicit = delegateFromQuery(search);
  if (explicit === 'CPU') return ['CPU'];
  if (explicit === 'GPU') return ['GPU', 'CPU'];
  return ['GPU', 'CPU'];
}
