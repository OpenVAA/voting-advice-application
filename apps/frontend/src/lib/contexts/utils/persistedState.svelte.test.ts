import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// These top-level vi.mock calls are hoisted and apply to ALL dynamic imports.
vi.mock('@openvaa/app-shared', () => ({
  // `persistedState` now logs through the shared logger, so this factory must supply it or the parse-failure path throws on an undefined member.
  log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  staticSettings: {
    appVersion: {
      version: 2,
      requireUserDataVersion: 1
    }
  }
}));

/**
 * Helper to import the module with a specific browser value.
 * Uses vi.doMock (not hoisted) combined with vi.resetModules() for per-test isolation.
 */
async function importWithBrowser(browser: boolean) {
  vi.doMock('$app/env', () => ({ browser }));
  const mod = await import('./persistedState.svelte');
  return mod;
}

describe('persistedState helpers', () => {
  let mockStorageData: Record<string, string>;
  let mockLocalStorage: Storage;
  let mockSessionStorage: Storage;

  beforeEach(() => {
    vi.resetModules();
    mockStorageData = {};

    function createMockStorage(): Storage {
      return {
        getItem: vi.fn((key: string) => mockStorageData[key] ?? null),
        setItem: vi.fn((key: string, value: string) => {
          mockStorageData[key] = value;
        }),
        removeItem: vi.fn((key: string) => {
          delete mockStorageData[key];
        }),
        clear: vi.fn(() => {
          mockStorageData = {};
        }),
        get length() {
          return Object.keys(mockStorageData).length;
        },
        key: vi.fn((index: number) => Object.keys(mockStorageData)[index] ?? null)
      };
    }
    mockLocalStorage = createMockStorage();
    mockSessionStorage = createMockStorage();

    Object.defineProperty(globalThis, 'localStorage', { value: mockLocalStorage, configurable: true });
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: mockSessionStorage,
      configurable: true
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Tell this document of a change another document made to a storage, as the browser does by a `storage` event: the storage already holds the change when the event arrives.
   * @param key - The key that changed, or `null` for a storage that was cleared.
   * @param newValue - The key's new value as stored, or `null` for a key that was removed.
   * @param storageArea - The storage that changed.
   */
  function announceChangeElsewhere(
    key: string | null,
    newValue: string | null,
    storageArea: Storage = mockLocalStorage
  ) {
    const event = new Event('storage');
    Object.defineProperties(event, {
      key: { value: key },
      newValue: { value: newValue },
      storageArea: { value: storageArea }
    });
    window.dispatchEvent(event);
  }

  describe('a localStorageState handle and another document’s change of its storage', () => {
    it('returns to its default when another document removes its key, and does not store it', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const draft = localStorageState<Record<string, string>>('ls-removed-elsewhere', {});
        draft.update((answers) => ({ ...answers, q1: 'typed here' }));
        delete mockStorageData['ls-removed-elsewhere'];
        vi.mocked(mockLocalStorage.setItem).mockClear();

        announceChangeElsewhere('ls-removed-elsewhere', null);

        expect(draft.current).toEqual({});
        expect(mockStorageData['ls-removed-elsewhere']).toBeUndefined();
        expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
      });
      cleanup();
    });

    it('stores only what a later update adds, after another document removed its key', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const draft = localStorageState<Record<string, string>>('ls-updated-after-removal', {});
        draft.update((answers) => ({ ...answers, q1: 'typed before' }));
        delete mockStorageData['ls-updated-after-removal'];
        announceChangeElsewhere('ls-updated-after-removal', null);

        draft.update((answers) => ({ ...answers, q2: 'typed after' }));

        expect(draft.current).toEqual({ q2: 'typed after' });
        expect(JSON.parse(mockStorageData['ls-updated-after-removal'])).toHaveProperty('data', { q2: 'typed after' });
      });
      cleanup();
    });

    it('reads a value another document stores under its key, and writes nothing back', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-written-elsewhere', 'default');
        const written = JSON.stringify({ version: 2, data: 'from elsewhere' });
        mockStorageData['ls-written-elsewhere'] = written;
        vi.mocked(mockLocalStorage.setItem).mockClear();

        announceChangeElsewhere('ls-written-elsewhere', written);

        expect(store.current).toBe('from elsewhere');
        expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
        expect(mockStorageData['ls-written-elsewhere']).toBe(written);
      });
      cleanup();
    });

    it('keeps its value on a change of another key, or of its key in the other storage', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-kept', 'default');
        store.set('mine');

        announceChangeElsewhere('ls-other', null);
        announceChangeElsewhere('ls-kept', null, mockSessionStorage);

        expect(store.current).toBe('mine');
      });
      cleanup();
    });

    it('returns every handle to its default when another document clears the storage, and stores none', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const first = localStorageState('ls-cleared-a', 'default a');
        const second = localStorageState('ls-cleared-b', 'default b');
        first.set('stored a');
        second.set('stored b');
        mockStorageData = {};
        vi.mocked(mockLocalStorage.setItem).mockClear();

        announceChangeElsewhere(null, null);

        expect(first.current).toBe('default a');
        expect(second.current).toBe('default b');
        expect(mockLocalStorage.setItem).not.toHaveBeenCalled();
        expect(mockStorageData).toEqual({});
      });
      cleanup();
    });
  });

  describe('localStorageState (rune-native helper)', () => {
    it('returns defaultValue when nothing is stored', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-empty', 'default');
        expect(store.current).toBe('default');
      });
      cleanup();
    });

    it('returns defaultValue under the SSR (browser=false) path', async () => {
      const { localStorageState } = await importWithBrowser(false);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-ssr', 'ssr-default');
        expect(store.current).toBe('ssr-default');
      });
      cleanup();
    });

    it('set(v) updates current AND writes the versioned { version, data } payload', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-set', 'initial');
        store.set('next');
        expect(store.current).toBe('next');
        const saved = mockStorageData['ls-set'];
        expect(saved).toBeDefined();
        const parsed = JSON.parse(saved);
        expect(parsed).toHaveProperty('version', 2);
        expect(parsed).toHaveProperty('data', 'next');
      });
      cleanup();
    });

    it('update(fn) applies fn(current) and persists', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState<number>('ls-update', 1);
        store.update((cur) => cur + 4);
        expect(store.current).toBe(5);
        const parsed = JSON.parse(mockStorageData['ls-update']);
        expect(parsed).toHaveProperty('data', 5);
      });
      cleanup();
    });

    it('round-trips a previously-written value via a fresh localStorageState', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const a = localStorageState('ls-roundtrip', 'default');
        a.set('persisted');
        const b = localStorageState('ls-roundtrip', 'default');
        expect(b.current).toBe('persisted');
      });
      cleanup();
    });

    it('discards a stale/wrong-version payload and falls back to default (no migration shim)', async () => {
      mockStorageData['ls-stale'] = JSON.stringify({ version: 0, data: 'old-value' });
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = localStorageState('ls-stale', 'default');
        expect(store.current).toBe('default');
        expect(mockLocalStorage.removeItem).toHaveBeenCalledWith('ls-stale');
      });
      cleanup();
    });
  });

  it.each(['localStorageState', 'sessionStorageState'] as const)(
    'clear of a %s handle removes its key and returns to the default',
    async (factory) => {
      const module = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = module[factory]('to-clear', 'default');
        store.set('kept');
        store.clear();
        expect(store.current).toBe('default');
        expect(mockStorageData['to-clear']).toBeUndefined();
      });
      cleanup();
    }
  );

  describe('sessionStorageState (rune-native helper)', () => {
    it('returns defaultValue when nothing is stored', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState('ss-empty', 'default');
        expect(store.current).toBe('default');
      });
      cleanup();
    });

    it('returns defaultValue under the SSR (browser=false) path', async () => {
      const { sessionStorageState } = await importWithBrowser(false);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState('ss-ssr', 'ssr-default');
        expect(store.current).toBe('ssr-default');
      });
      cleanup();
    });

    it('set(v) updates current AND writes the RAW (non-versioned) payload', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState('ss-set', 'initial');
        store.set('next');
        expect(store.current).toBe('next');
        const saved = mockSessionStorage.setItem;
        expect(saved).toHaveBeenCalled();
        const raw = mockStorageData['ss-set'];
        expect(raw).toBeDefined();
        // Session payload is the RAW JSON value — NO { version, data } wrapper.
        const parsed = JSON.parse(raw);
        expect(parsed).toBe('next');
        expect(parsed).not.toHaveProperty('version');
        expect(parsed).not.toHaveProperty('data');
      });
      cleanup();
    });

    it('update(fn) applies fn(current) and persists the raw value', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState<number>('ss-update', 1);
        store.update((cur) => cur + 4);
        expect(store.current).toBe(5);
        expect(JSON.parse(mockStorageData['ss-update'])).toBe(5);
      });
      cleanup();
    });

    it('round-trips a previously-written value via a fresh sessionStorageState', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const a = sessionStorageState('ss-roundtrip', 'default');
        a.set('persisted');
        const b = sessionStorageState('ss-roundtrip', 'default');
        expect(b.current).toBe('persisted');
      });
      cleanup();
    });

    it('reads a pre-existing raw (non-versioned) sessionStorage payload', async () => {
      mockStorageData['ss-preexisting'] = JSON.stringify('session-data');
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState('ss-preexisting', 'default');
        expect(store.current).toBe('session-data');
      });
      cleanup();
    });

    // Regression guard: the default must be persisted on init (not only on set/update) so a non-deterministic default — e.g. a generated session UUID that is never explicitly `set` — survives a reload. A fresh handle created with a DIFFERENT default must read the FIRST handle's value.
    it('persists the default on init so a never-set value survives a fresh handle (reload)', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        // First load: nothing stored, default is "generated" once. Never `set`.
        const first = sessionStorageState('ss-sessionid', 'uuid-first');
        expect(first.current).toBe('uuid-first');
        expect(mockStorageData['ss-sessionid']).toBeDefined();
        // Reload: a fresh handle with a *different* default must NOT regenerate.
        const second = sessionStorageState('ss-sessionid', 'uuid-second');
        expect(second.current).toBe('uuid-first');
      });
      cleanup();
    });

    it('with persistDefault false writes nothing on init and writes on set', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState<string | null>('ss-on-demand', null, { persistDefault: false });
        expect(store.current).toBeNull();
        expect(mockStorageData['ss-on-demand']).toBeUndefined();
        store.set('x');
        expect(mockStorageData['ss-on-demand']).toBe(JSON.stringify('x'));
      });
      cleanup();
    });

    it('with persistDefault false still reads a stored value', async () => {
      mockStorageData['ss-on-demand-read'] = JSON.stringify('kept');
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const store = sessionStorageState<string | null>('ss-on-demand-read', null, { persistDefault: false });
        expect(store.current).toBe('kept');
      });
      cleanup();
    });

    it('with persistDefault true persists the default on init, as without the option', async () => {
      const { sessionStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        sessionStorageState('ss-explicit-default', 'default', { persistDefault: true });
        expect(mockStorageData['ss-explicit-default']).toBe(JSON.stringify('default'));
      });
      cleanup();
    });

    it('does NOT persist on init under the SSR (browser=false) path', async () => {
      const { sessionStorageState } = await importWithBrowser(false);
      const cleanup = $effect.root(() => {
        sessionStorageState('ss-ssr-noinit', 'default');
        expect(mockStorageData['ss-ssr-noinit']).toBeUndefined();
      });
      cleanup();
    });
  });

  describe('removePersistedByPrefix', () => {
    it('removes every key that starts with the prefix and leaves the others', async () => {
      mockStorageData = {
        'family-a': '1',
        'family-b': '2',
        'family-c-d': '3',
        unrelated: '4'
      };
      const { removePersistedByPrefix } = await importWithBrowser(true);

      removePersistedByPrefix('localStorage', 'family-');

      expect(Object.keys(mockStorageData)).toEqual(['unrelated']);
      expect(mockLocalStorage.removeItem).toHaveBeenCalledTimes(3);
    });

    it('keeps a key that only contains the prefix later in its name', async () => {
      mockStorageData = {
        'family-a': '1',
        'other-family-a': '2'
      };
      const { removePersistedByPrefix } = await importWithBrowser(true);

      removePersistedByPrefix('localStorage', 'family-');

      expect(mockStorageData).toEqual({ 'other-family-a': '2' });
    });

    it('does nothing outside the browser', async () => {
      mockStorageData = { 'family-a': '1' };
      const { removePersistedByPrefix } = await importWithBrowser(false);

      removePersistedByPrefix('localStorage', 'family-');

      expect(mockStorageData).toEqual({ 'family-a': '1' });
      expect(mockLocalStorage.key).not.toHaveBeenCalled();
      expect(mockLocalStorage.removeItem).not.toHaveBeenCalled();
    });

    it('throws for an empty prefix and removes nothing', async () => {
      mockStorageData = { 'family-a': '1', unrelated: '2' };
      const { removePersistedByPrefix } = await importWithBrowser(true);

      expect(() => removePersistedByPrefix('localStorage', '')).toThrow(/empty prefix/);
      expect(Object.keys(mockStorageData)).toEqual(['family-a', 'unrelated']);
    });
  });

  describe('storageState init persistence (CR-01)', () => {
    it('localStorageState persists the default on init so a never-set value survives a fresh handle', async () => {
      const { localStorageState } = await importWithBrowser(true);
      const cleanup = $effect.root(() => {
        const first = localStorageState('ls-initpersist', 'uuid-first');
        expect(first.current).toBe('uuid-first');
        const saved = mockStorageData['ls-initpersist'];
        expect(saved).toBeDefined();
        expect(JSON.parse(saved)).toHaveProperty('data', 'uuid-first');
        const second = localStorageState('ls-initpersist', 'uuid-second');
        expect(second.current).toBe('uuid-first');
      });
      cleanup();
    });
  });
});
