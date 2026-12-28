/**
 * The server's memo of each project's stored analytics settings: the project's switch and its consent and visit-id modes, as `get_public_app_settings` answers them.
 *
 * The entries, the background refresh and the bounds are those of `createProjectMemo`; this module gives it the read and the windows.
 */
import { createDataProvider, createSupabaseAnonClient, reportPublicAnalyticsRefusal } from '#lib/api/dataProvider.ts';
import { withSignal } from '#lib/server/http/withSignal.ts';
import { createProjectMemo } from '#lib/server/memo/projectMemo.ts';
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type { ParseIssue } from '#lib/api/base/parseIssue.type.ts';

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
  const memo = createProjectMemo({
    read,
    now,
    maxAgeMs,
    firstReadTimeoutMs,
    readTimeoutMs,
    retryBackoffMs,
    failureMessage: 'Reading the analytics settings of a project failed; keeping the last known value'
  });
  return { settingsFor: (project) => memo.get(project) };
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
    reportPublicAnalyticsRefusal(issues)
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

/** This server's memo of each project's analytics settings, read with the anonymous client through a provider built for the project asked about. */
export const projectAnalytics = createProjectAnalyticsSource({
  read: createReportingRead((project, signal) => {
    const boundedFetch = withSignal(fetch, signal);
    return createDataProvider({
      fetch: boundedFetch,
      client: createSupabaseAnonClient({ fetch: boundedFetch }),
      projectId: project
    }).getPublicAnalyticsSettings();
  })
});
