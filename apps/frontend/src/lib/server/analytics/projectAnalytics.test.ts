/**
 * The server's project-keyed memo of each project's analytics settings: its windows and bounds, the report of a refused setting, and the provider each project is read through. The memo's shared behaviour is tested with `createProjectMemo`.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProjectAnalyticsSource,
  createReportingRead,
  DEFAULT_FIRST_READ_TIMEOUT_MS,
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

  it('answers the cached value at once after the window and refreshes it in the background', async () => {
    const refreshed = Promise.withResolvers<ProjectAnalyticsSettings>();
    const read = vi
      .fn<(project: string) => Promise<ProjectAnalyticsSettings>>()
      .mockResolvedValueOnce({ enabled: false })
      .mockReturnValueOnce(refreshed.promise);
    const source = createProjectAnalyticsSource({ read, now });

    await source.settingsFor('p1');
    clock = 60_000;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(read).toHaveBeenCalledTimes(2);

    refreshed.resolve({ enabled: true });
    await flush();
    expect(await source.settingsFor('p1')).toEqual({ enabled: true });
  });

  it('answers undefined for a project whose first read fails, makes no read inside the retry backoff, and reads it again after', async () => {
    const read = vi
      .fn<(project: string) => Promise<ProjectAnalyticsSettings>>()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce({ enabled: false });
    const source = createProjectAnalyticsSource({ read, now });

    expect(await source.settingsFor('p1')).toBeUndefined();
    clock = DEFAULT_RETRY_BACKOFF_MS - 1;
    expect(await source.settingsFor('p1')).toBeUndefined();
    expect(read).toHaveBeenCalledTimes(1);

    clock = DEFAULT_RETRY_BACKOFF_MS;
    expect(await source.settingsFor('p1')).toEqual({ enabled: false });
    expect(read).toHaveBeenCalledTimes(2);
  });

  describe('the first-read bound', () => {
    /** A read that answers `value` after `delayMs` of the fake clock. */
    function slowRead(delayMs: number, value: ProjectAnalyticsSettings) {
      return vi.fn(() => new Promise<ProjectAnalyticsSettings>((resolve) => setTimeout(() => resolve(value), delayMs)));
    }

    it('answers a first read that settles just inside the bound to the waiting caller', async () => {
      vi.useFakeTimers();
      const read = slowRead(DEFAULT_FIRST_READ_TIMEOUT_MS - 1, { enabled: false });
      const source = createProjectAnalyticsSource({ read });

      const pending = source.settingsFor('p1');
      await vi.advanceTimersByTimeAsync(DEFAULT_FIRST_READ_TIMEOUT_MS - 1);

      expect(await pending).toEqual({ enabled: false });
    });

    it('answers undefined to a caller whose first read overruns the bound, and its late value to the next call with no new read', async () => {
      vi.useFakeTimers();
      const read = slowRead(DEFAULT_FIRST_READ_TIMEOUT_MS + 1, { enabled: false });
      const source = createProjectAnalyticsSource({ read });

      const pending = source.settingsFor('p1');
      await vi.advanceTimersByTimeAsync(DEFAULT_FIRST_READ_TIMEOUT_MS);
      expect(await pending).toBeUndefined();

      await vi.advanceTimersByTimeAsync(1);
      expect(await source.settingsFor('p1')).toEqual({ enabled: false });
      expect(read).toHaveBeenCalledTimes(1);
    });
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
