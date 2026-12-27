import { describe, it, expect } from 'vitest';
import {
  POSE_DELEGATE_KEY,
  delegateFromQuery,
  preferredDelegate,
  rememberDelegate,
  workerDelegateOrder,
  type StorageLike,
} from '../src/posePrefs';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump: () => Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
    dump: () => ({ ...data }),
  };
}

describe('pose delegate preferences', () => {
  it('parses an explicit delegate from the URL query', () => {
    expect(delegateFromQuery('?delegate=cpu')).toBe('CPU');
    expect(delegateFromQuery('?delegate=gpu')).toBe('GPU');
    expect(delegateFromQuery('?foo=1&delegate=CPU')).toBe('CPU');
    expect(delegateFromQuery('?delegate=metal')).toBeNull();
    expect(delegateFromQuery('')).toBeNull();
  });

  it('defaults to GPU when nothing is stored', () => {
    expect(preferredDelegate('', memoryStorage())).toBe('GPU');
    expect(preferredDelegate('', null)).toBe('GPU');
  });

  it('keeps a remembered successful GPU delegate', () => {
    const store = memoryStorage({ [POSE_DELEGATE_KEY]: 'gpu' });
    expect(preferredDelegate('', store)).toBe('GPU');
    expect(store.getItem(POSE_DELEGATE_KEY)).toBe('gpu');
  });

  it('ignores and clears a cached CPU fallback so it cannot pin slow inference', () => {
    const store = memoryStorage({ [POSE_DELEGATE_KEY]: 'cpu' });
    expect(preferredDelegate('', store)).toBe('GPU');
    expect(store.getItem(POSE_DELEGATE_KEY)).toBeNull();
  });

  it('lets the URL query override the stored preference', () => {
    const store = memoryStorage({ [POSE_DELEGATE_KEY]: 'gpu' });
    expect(preferredDelegate('?delegate=cpu', store)).toBe('CPU');
    expect(preferredDelegate('?delegate=cpu', null)).toBe('CPU');
  });

  it('persists only a GPU success, never a CPU fallback', () => {
    const empty = memoryStorage();
    rememberDelegate('CPU', empty);
    expect(empty.getItem(POSE_DELEGATE_KEY)).toBeNull();

    rememberDelegate('GPU', empty);
    expect(empty.getItem(POSE_DELEGATE_KEY)).toBe('gpu');

    rememberDelegate('CPU', empty);
    expect(empty.getItem(POSE_DELEGATE_KEY)).toBe('gpu');
  });
});

describe('worker delegate order', () => {
  it('prefers CPU inside the worker when no delegate was requested', () => {
    // In-worker GPU context measured ~105 ms/frame vs ~24 ms for CPU (XNNPACK)
    expect(workerDelegateOrder('')).toEqual(['CPU', 'GPU']);
    expect(workerDelegateOrder('?debug=1')).toEqual(['CPU', 'GPU']);
  });

  it('honours an explicit ?delegate= override and tries only that one first', () => {
    expect(workerDelegateOrder('?delegate=gpu')).toEqual(['GPU', 'CPU']);
    expect(workerDelegateOrder('?delegate=cpu')).toEqual(['CPU']);
  });
});
