/**
 * The server's project-keyed memo of each project's analytics settings: one read per project per window, per-project in-flight de-duplication, a bounded first read, and the last good value kept.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProjectAnalyticsSource,
  createReportingRead,
  DEFAULT_FIRST_READ_TIMEOUT_MS,
  DEFAULT_READ_TIMEOUT_MS,
  DEFAULT_RETRY_BACKOFF_MS,
  projectAnalytics
} from './projectAnalytics';
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type * as DataProviderModule from '#lib/api/dataProvider.ts';
import type { ParseIssue } from '#lib/api/dataProvider.ts';

// The server's own memo reads through a provider built here; the factories are replaced so a case can see which project the provider was built for.
const { createDataProvider, getPublicAnalyticsSettings } = vi.hoisted(() => ({
  createDataProvider: vi.fn(),
  getPublicAnalyticsSettings: vi.fn()
}));
vi.mock('#lib/api/dataProvider.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof DataProviderModule>()),
  createDataProvider,
  createSupabaseAnonClient: () => ({ marker: 'anonymous client' })
}));

let clock = 0;
function now(): number {
  return clock;
}

/** A promise with its settle functions exposed. */
function deferred<TValue>() {
  let resolve!: (value: TValue) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<TValue>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Let the background read started by the last call settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

beforeEach(() => {
  clock = 0;
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createProjectAnalyticsSource', () => {
  it('awaits the first read of a project and answers it; a second call inside the window makes no read', async () => {
    const read = vi.fn(async (): Promise<ProjectAnalyticsSettings> => ({ enabled: false }));
    const source = createProjectAnalyticsSource({ read, now });

    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    clock = 59_999;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith('p1', expect.any(AbortSignal));
  });

  it('answers each project its own value when two reads settle out of order, and goes on doing so with no further read', async () => {
    const p1 = deferred<ProjectAnalyticsSettings>();
    const p2 = deferred<ProjectAnalyticsSettings>();
    const read = vi.fn((project: string) => (project === 'p1' ? p1.promise : p2.promise));
    const source = createProjectAnalyticsSource({ read, now });

    const first = source.settingsFor('p1');
    const second = source.settingsFor('p2');
    p2.resolve({ enabled: true, consentMode: 'free' });
    await flush();
    p1.resolve({ enabled: false });

    expect(await first).toEqual({ enabled: false });
    expect(await second).toEqual({ enabled: true, consentMode: 'free' });

    for (const [project, expected] of [
      ['p1', { enabled: false }],
      ['p2', { enabled: true, consentMode: 'free' }],
      ['p1', { enabled: false }],
      ['p2', { enabled: true, consentMode: 'free' }]
    ] as const) {
      expect(await source.settingsFor(project)).toEqual(expected);
    }
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('reads each project the request asked for, A then B, never a constant', async () => {
    const read = vi.fn(async (project: string): Promise<ProjectAnalyticsSettings> => ({ enabled: project === 'pA' }));
    const source = createProjectAnalyticsSource({ read, now });

    expect(await source.settingsFor('pA')).toEqual({ enabled: true });
    expect(await source.settingsFor('pB')).toEqual({ enabled: false });
    expect(read.mock.calls.map(([project]) => project)).toEqual(['pA', 'pB']);
  });

  it('makes one read for two concurrent first calls of one project', async () => {
    const answer = deferred<ProjectAnalyticsSettings>();
    const read = vi.fn(() => answer.promise);
    const source = createProjectAnalyticsSource({ read, now });

    const calls = [source.settingsFor('p1'), source.settingsFor('p1')];
    answer.resolve({ visitIdMode: 'none' });

    expect(await Promise.all(calls)).toEqual([{ visitIdMode: 'none' }, { visitIdMode: 'none' }]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('after the window answers the cached value at once, refreshes in the background, and keeps the last good value when the refresh fails', async () => {
    const refreshed = deferred<ProjectAnalyticsSettings>();
    const read = vi
      .fn<(project: string) => Promise<ProjectAnalyticsSettings>>()
      .mockResolvedValueOnce({ enabled: false })
      .mockReturnValueOnce(refreshed.promise)
      .mockRejectedValueOnce(new Error('db down'));
    const source = createProjectAnalyticsSource({ read, now });

    await source.settingsFor('p1');
    clock = 60_000;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(read).toHaveBeenCalledTimes(2);

    refreshed.resolve({ enabled: true });
    await flush();
    expect(await source.settingsFor('p1')).toEqual({ enabled: true });

    clock = 120_000;
    expect(await source.settingsFor('p1')).toEqual({ enabled: true });
    await flush();
    expect(read).toHaveBeenCalledTimes(3);
    expect(await source.settingsFor('p1')).toEqual({ enabled: true });
  });

  it('answers undefined for a project whose first read fails, makes no read inside the retry backoff, and reads it again after', async () => {
    expect(DEFAULT_RETRY_BACKOFF_MS).toBe(5_000);
    const read = vi
      .fn<(project: string) => Promise<ProjectAnalyticsSettings>>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce({ enabled: false });
    const source = createProjectAnalyticsSource({ read, now });

    expect(await source.settingsFor('p1')).toBeUndefined();
    clock = 4_999;
    expect(await source.settingsFor('p1')).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(1);

    clock = 5_000;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('retries a failing refresh of a cached value no sooner than the retry backoff', async () => {
    const read = vi
      .fn<(project: string) => Promise<ProjectAnalyticsSettings>>()
      .mockResolvedValueOnce({ enabled: false })
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce({ enabled: true });
    const source = createProjectAnalyticsSource({ read, now });

    await source.settingsFor('p1');
    clock = 60_000;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    await flush();
    expect(read).toHaveBeenCalledTimes(2);

    clock = 64_999;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    await flush();
    expect(read).toHaveBeenCalledTimes(2);

    clock = 65_000;
    await source.settingsFor('p1');
    await flush();
    expect(read).toHaveBeenCalledTimes(3);
    expect(await source.settingsFor('p1')).toEqual({ enabled: true });
  });

  it('keeps one project in its retry backoff without holding back another', async () => {
    const read = vi.fn(async (project: string): Promise<ProjectAnalyticsSettings> => {
      if (project === 'p1') throw new Error('db down');
      return { enabled: false };
    });
    const source = createProjectAnalyticsSource({ read, now });

    expect(await source.settingsFor('p1')).toBeUndefined();
    expect(await source.settingsFor('p2')).toEqual({ enabled: false });
    expect(await source.settingsFor('p1')).toBeUndefined();
    expect(read.mock.calls.map(([project]) => project)).toEqual(['p1', 'p2']);
  });

  it('never rejects, even when the read throws synchronously', async () => {
    const read = vi.fn((): Promise<ProjectAnalyticsSettings> => {
      throw new Error('sync boom');
    });
    const source = createProjectAnalyticsSource({ read, now });

    await expect(source.settingsFor('p1')).resolves.toBeUndefined();
  });

  describe('the first-read bound', () => {
    /** A read that answers `value` after `delayMs` of the fake clock. */
    function slowRead(delayMs: number, value: ProjectAnalyticsSettings) {
      return vi.fn(() => new Promise<ProjectAnalyticsSettings>((resolve) => setTimeout(() => resolve(value), delayMs)));
    }

    it('is 10 000 ms by default, and a first read that answers at 9 999 ms is answered to the waiting caller', async () => {
      vi.useFakeTimers();
      expect(DEFAULT_FIRST_READ_TIMEOUT_MS).toBe(10_000);
      const read = slowRead(9_999, { enabled: false });
      const source = createProjectAnalyticsSource({ read });

      const pending = source.settingsFor('p1');
      await vi.advanceTimersByTimeAsync(9_999);

      expect(await pending).toEqual({ enabled: false });
    });

    it('answers undefined to a caller whose first read answers at 10 001 ms, and its late value to the next call with no new read', async () => {
      vi.useFakeTimers();
      const read = slowRead(10_001, { enabled: false });
      const source = createProjectAnalyticsSource({ read });

      const pending = source.settingsFor('p1');
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await pending).toBeUndefined();

      await vi.advanceTimersByTimeAsync(1);
      expect(await source.settingsFor('p1')).toEqual({ enabled: false });
      expect(read).toHaveBeenCalledTimes(1);
    });
  });
});

describe('the read bound', () => {
  /** A read that never settles on its own, recording the signal it was given. */
  function hangingRead() {
    const signals: Array<AbortSignal | undefined> = [];
    const read = vi.fn((_project: string, signal?: AbortSignal) => {
      signals.push(signal);
      return new Promise<ProjectAnalyticsSettings>(() => undefined);
    });
    return { read, signals };
  }

  it('is 30 000 ms by default', () => {
    expect(DEFAULT_READ_TIMEOUT_MS).toBe(30_000);
  });

  it('abandons a read that does not settle within the bound, aborts its signal, and reads again after the retry backoff', async () => {
    vi.useFakeTimers();
    const { read, signals } = hangingRead();
    const source = createProjectAnalyticsSource({ read, readTimeoutMs: 1_000, firstReadTimeoutMs: 500 });

    const first = source.settingsFor('p1');
    await vi.advanceTimersByTimeAsync(500);
    expect(await first).toBeUndefined();
    expect(signals[0]?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(500);
    expect(signals[0]?.aborted).toBe(true);

    // Inside the backoff a call is answered at once, with no new read.
    expect(await source.settingsFor('p1')).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(DEFAULT_RETRY_BACKOFF_MS);
    void source.settingsFor('p1');
    await flush();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('answers a call made during the retry backoff without waiting for the first-read bound', async () => {
    vi.useFakeTimers();
    const { read } = hangingRead();
    const source = createProjectAnalyticsSource({ read, readTimeoutMs: 1_000, firstReadTimeoutMs: 1_000 });

    const first = source.settingsFor('p1');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await first).toBeUndefined();

    let settled = false;
    void source.settingsFor('p1').then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(true);
  });
});

describe('createReportingRead', () => {
  /** The issues of a refused consent mode. */
  const MODE: Array<ParseIssue> = [{ path: 'analytics.consentMode' }];
  /** The issues of a refused visit-id mode. */
  const VISIT: Array<ParseIssue> = [{ path: 'analytics.visitIdMode' }];

  /**
   * A reporting read over a source that answers the given issues in turn, with the reports it made.
   * @param answers - The issues of each read, in order; each read answers `{ enabled: false }`.
   */
  function reading(...answers: Array<Array<ParseIssue>>) {
    const report = vi.fn<(project: string, issues: Array<ParseIssue>) => void>();
    const queue = [...answers];
    const read = createReportingRead(
      async () => ({ settings: { enabled: false }, issues: queue.shift() ?? [] }),
      report
    );
    return { read, report };
  }

  it('answers the settings the source read', async () => {
    const { read } = reading([]);

    await expect(read('p-1')).resolves.toEqual({ enabled: false });
  });

  it('reports a refusal once while it stays the same across reads', async () => {
    const { read, report } = reading(MODE, MODE, MODE);

    for (let i = 0; i < 3; i++) await read('p-1');

    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('p-1', MODE);
  });

  it('reports again when what is refused changes, and when a refusal returns after a clean read', async () => {
    const { read, report } = reading(MODE, VISIT, [], VISIT);

    for (let i = 0; i < 4; i++) await read('p-1');

    expect(report.mock.calls).toEqual([
      ['p-1', MODE],
      ['p-1', VISIT],
      ['p-1', VISIT]
    ]);
  });

  it('reports nothing for a project whose settings are clean', async () => {
    const { read, report } = reading([], []);

    await read('p-1');
    await read('p-1');

    expect(report).not.toHaveBeenCalled();
  });

  it("keeps each project's last refusal apart", async () => {
    const { read, report } = reading(MODE, MODE);

    await read('p-1');
    await read('p-2');

    expect(report.mock.calls).toEqual([
      ['p-1', MODE],
      ['p-2', MODE]
    ]);
  });
});

describe('projectAnalytics', () => {
  it('reads each project through a provider built for that project', async () => {
    createDataProvider.mockReturnValue({ getPublicAnalyticsSettings });
    getPublicAnalyticsSettings.mockResolvedValue({ settings: { enabled: false }, issues: [] });

    await projectAnalytics.settingsFor('project-A');
    await projectAnalytics.settingsFor('project-B');

    expect(createDataProvider.mock.calls.map(([source]) => source.projectId)).toEqual(['project-A', 'project-B']);
    expect(getPublicAnalyticsSettings.mock.calls.map(([project]) => project)).toEqual(['project-A', 'project-B']);
  });
});
