import { describe, it, expect } from 'vitest';
import {
  POSE_WORKER_KEY,
  workerAllowed,
  rememberWorkerFailure,
  type StorageLike,
} from '../src/posePrefs';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

describe('pose worker preference (GPU worker hang)', () => {
  it('tries the worker by default, with or without storage', () => {
    expect(workerAllowed('', memoryStorage())).toBe(true);
    expect(workerAllowed('?debug=1', null)).toBe(true);
  });

  it('skips the worker after a recorded hang', () => {
    const store = memoryStorage();
    rememberWorkerFailure(store);
    expect(store.getItem(POSE_WORKER_KEY)).toBe('broken');
    expect(workerAllowed('', store)).toBe(false);
  });

  it('?delegate=gpu forces a retry of the worker', () => {
    const store = memoryStorage();
    rememberWorkerFailure(store);
    expect(workerAllowed('?delegate=gpu', store)).toBe(true);
  });

  it('?delegate=cpu is unaffected (the CPU worker does answer frames)', () => {
    const store = memoryStorage();
    rememberWorkerFailure(store);
    expect(workerAllowed('?delegate=cpu', store)).toBe(false);
  });
});
