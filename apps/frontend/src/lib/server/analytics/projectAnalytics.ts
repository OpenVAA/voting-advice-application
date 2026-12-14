/**
 * The server's memo of each project's stored analytics settings: the project's switch and its consent and visit-id modes, as `get_public_app_settings` answers them.
 *
 * One process may serve requests of several projects, so every piece of the memo's state is held per project, keyed by the project each request was stamped with: one project's value, age or pending read is never answered to another.
 *
 * A project's settings are read at most once per window. The first call for a project waits for its first read up to a bound, later calls answer the cached value at once and refresh it in the background, and a failed refresh keeps the last good value. Each read is itself bounded and aborted when it overruns, and after a failed read the project is not read again until a short backoff has passed.
 */
import { log } from '@openvaa/app-shared';
import { SETTINGS_PARSE_FAILURE_MESSAGE } from '#lib/api/adapters/supabase/utils/parseFailureMessages.ts';
import { reportParseFailure } from '#lib/api/adapters/supabase/utils/parseOutcome.ts';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type { ParseIssue } from '#lib/api/adapters/supabase/utils/parseOutcome.type.ts';

/**
 * How long the first call for a project waits for that project's first read. A slow first read on a loaded host delays the project's first batch rather than dropping it; only a read that exceeds this bound is treated as failed for the waiting caller, and its late answer serves the next call.
 */
export const DEFAULT_FIRST_READ_TIMEOUT_MS = 10_000;

/**
 * How long one read may run before it is abandoned, its signal aborted and the read treated as failed. Longer than {@link DEFAULT_FIRST_READ_TIMEOUT_MS}, so a late first read still serves the next call, but far shorter than the HTTP client's own header timeout, so a hung connection does not hold the project's pending read for minutes.
 */
export const DEFAULT_READ_TIMEOUT_MS = 30_000;

/**
 * How long after a failed read the project is not read again. A call in that time answers what the memo holds at once: the last good value, or `undefined` when there is none.
 */
export const DEFAULT_RETRY_BACKOFF_MS = 5_000;

/** A source of each project's stored analytics settings. */
export interface ProjectAnalyticsSource {
  /**
   * The project's stored analytics settings. Never rejects.
   * @param project - The project the request was stamped with.
   * @returns The settings, or `undefined` while no value has ever been read for the project. The caller cannot judge the project's settings then, so it is not given a default to act on.
   */
  settingsFor(project: string): Promise<ProjectAnalyticsSettings | undefined>;
}

/** The options of {@link createProjectAnalyticsSource}. */
export interface ProjectAnalyticsSourceOptions {
  /** Read one project's stored analytics settings, abandoning the read when `signal` aborts. */
  read: (project: string, signal?: AbortSignal) => Promise<ProjectAnalyticsSettings>;
  /** The clock, in milliseconds. Default: `Date.now`. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. Default: one minute. */
  maxAgeMs?: number;
  /** How long the first call for a project waits for its first read. Default: {@link DEFAULT_FIRST_READ_TIMEOUT_MS}. */
  firstReadTimeoutMs?: number;
  /** How long one read may run. Default: {@link DEFAULT_READ_TIMEOUT_MS}. */
  readTimeoutMs?: number;
  /** How long after a failed read the project is not read again. Default: {@link DEFAULT_RETRY_BACKOFF_MS}. */
  retryBackoffMs?: number;
}

/** The memo's state of one project. */
interface Entry {
  /** The last value read for the project. */
  value?: ProjectAnalyticsSettings;
  /** When the last successful read settled. */
  fetchedAt: number;
  /** The project's pending read, shared by every caller that asks while it runs. */
  inFlight?: Promise<void>;
  /** Whether the last read failed, so a run of failures is logged once. */
  failing: boolean;
  /** When the last failed read settled. */
  failedAt: number;
}

/**
 * Create a project-keyed memo of the projects' stored analytics settings.
 * @param options - The read, the clock, the window and the first read's bound.
 * @returns The source whose `settingsFor(project)` answers that project's settings.
 */
export function createProjectAnalyticsSource({
  read,
  now = Date.now,
  maxAgeMs = 60_000,
  firstReadTimeoutMs = DEFAULT_FIRST_READ_TIMEOUT_MS,
  readTimeoutMs = DEFAULT_READ_TIMEOUT_MS,
  retryBackoffMs = DEFAULT_RETRY_BACKOFF_MS
}: ProjectAnalyticsSourceOptions): ProjectAnalyticsSource {
  const entries = new Map<string, Entry>();

  function entryOf(project: string): Entry {
    let entry = entries.get(project);
    if (!entry) {
      entry = { fetchedAt: Number.NEGATIVE_INFINITY, failing: false, failedAt: Number.NEGATIVE_INFINITY };
      entries.set(project, entry);
    }
    return entry;
  }

  /**
   * Read one project's settings, rejecting once the read has run for `readTimeoutMs` and aborting its signal then.
   * @param project - The project to read.
   * @returns The read's answer.
   */
  function boundedRead(project: string): Promise<ProjectAnalyticsSettings> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const overrun = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`the read did not settle within ${readTimeoutMs} ms`));
      }, readTimeoutMs);
    });
    return Promise.race([Promise.resolve().then(() => read(project, controller.signal)), overrun]).finally(() =>
      clearTimeout(timer)
    );
  }

  function refresh(project: string, entry: Entry): Promise<void> {
    entry.inFlight ??= boundedRead(project)
      .then((value) => {
        entry.value = value;
        entry.fetchedAt = now();
        entry.failing = false;
      })
      .catch((e: unknown) => {
        if (!entry.failing)
          log.warn(`Reading the analytics settings of project ${project} failed; keeping the last known value`, {
            err: e
          });
        entry.failing = true;
        entry.failedAt = now();
      })
      .finally(() => {
        entry.inFlight = undefined;
      });
    return entry.inFlight;
  }

  async function firstRead(project: string, entry: Entry): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, firstReadTimeoutMs);
    });
    try {
      await Promise.race([refresh(project, entry), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async settingsFor(project) {
      const entry = entryOf(project);
      if (entry.failing && now() - entry.failedAt < retryBackoffMs) return entry.value;
      if (entry.fetchedAt === Number.NEGATIVE_INFINITY) await firstRead(project, entry);
      else if (now() - entry.fetchedAt >= maxAgeMs) void refresh(project, entry);
      return entry.value;
    }
  };
}

/**
 * Wrap a read that answers a project's settings with the issues of what its parse refused, so that each project's refusal is reported once for each change rather than on every read.
 *
 * A read whose issues equal the last ones reported for the project reports nothing; a clean read forgets them, so a refusal that comes back is reported again.
 * @param readSettings - Read one project's settings and the issues of what was refused.
 * @param report - Report one project's refusal. Default: a parse-failure record under the settings message, which carries the refused paths and never a stored value.
 * @returns A read that answers the settings alone.
 */
export function createReportingRead(
  readSettings: (
    project: string,
    signal?: AbortSignal
  ) => Promise<{ settings: ProjectAnalyticsSettings; issues: Array<ParseIssue> }>,
  report: (project: string, issues: Array<ParseIssue>) => void = (_project, issues) =>
    reportParseFailure(SETTINGS_PARSE_FAILURE_MESSAGE, { column: 'app_settings.settings' }, issues, false)
): (project: string, signal?: AbortSignal) => Promise<ProjectAnalyticsSettings> {
  const lastReported = new Map<string, string>();
  return async (project, signal) => {
    const { settings, issues } = await readSettings(project, signal);
    const signature = JSON.stringify(issues);
    if (signature !== (lastReported.get(project) ?? '[]')) {
      if (issues.length > 0) report(project, issues);
      lastReported.set(project, signature);
    }
    return settings;
  };
}

/**
 * A `fetch` whose every request is also abandoned when `signal` aborts.
 * @param base - The `fetch` to call.
 * @param signal - The signal to add to each request's own, if any.
 * @returns The bound `fetch`, or `base` itself when there is no signal.
 */
function withSignal(base: typeof fetch, signal: AbortSignal | undefined): typeof fetch {
  if (!signal) return base;
  return (input, init) =>
    base(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal });
}

/** This server's memo of each project's analytics settings, read with the anonymous client. */
export const projectAnalytics = createProjectAnalyticsSource({
  read: createReportingRead((project, signal) => {
    const boundedFetch = withSignal(fetch, signal);
    return createDataProvider({
      fetch: boundedFetch,
      client: createSupabaseAnonClient({ fetch: boundedFetch })
    }).getPublicAnalyticsSettings(project);
  })
});
