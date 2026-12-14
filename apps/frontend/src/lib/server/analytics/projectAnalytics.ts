/**
 * The server's memo of each project's stored analytics settings: the project's switch and its consent and visit-id modes, as `get_public_app_settings` answers them.
 *
 * One process may serve requests of several projects, so every piece of the memo's state is held per project, keyed by the project each request was stamped with: one project's value, age or pending read is never answered to another.
 *
 * A project's settings are read at most once per window. The first call for a project waits for its first read up to a bound, later calls answer the cached value at once and refresh it in the background, and a failed refresh keeps the last good value.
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
  /** Read one project's stored analytics settings. */
  read: (project: string) => Promise<ProjectAnalyticsSettings>;
  /** The clock, in milliseconds. Default: `Date.now`. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. Default: one minute. */
  maxAgeMs?: number;
  /** How long the first call for a project waits for its first read. Default: {@link DEFAULT_FIRST_READ_TIMEOUT_MS}. */
  firstReadTimeoutMs?: number;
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
  firstReadTimeoutMs = DEFAULT_FIRST_READ_TIMEOUT_MS
}: ProjectAnalyticsSourceOptions): ProjectAnalyticsSource {
  const entries = new Map<string, Entry>();

  function entryOf(project: string): Entry {
    let entry = entries.get(project);
    if (!entry) {
      entry = { fetchedAt: Number.NEGATIVE_INFINITY, failing: false };
      entries.set(project, entry);
    }
    return entry;
  }

  function refresh(project: string, entry: Entry): Promise<void> {
    entry.inFlight ??= Promise.resolve()
      .then(() => read(project))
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
  readSettings: (project: string) => Promise<{ settings: ProjectAnalyticsSettings; issues: Array<ParseIssue> }>,
  report: (project: string, issues: Array<ParseIssue>) => void = (_project, issues) =>
    reportParseFailure(SETTINGS_PARSE_FAILURE_MESSAGE, { column: 'app_settings.settings' }, issues, false)
): (project: string) => Promise<ProjectAnalyticsSettings> {
  const lastReported = new Map<string, string>();
  return async (project) => {
    const { settings, issues } = await readSettings(project);
    const signature = JSON.stringify(issues);
    if (signature !== (lastReported.get(project) ?? '[]')) {
      if (issues.length > 0) report(project, issues);
      lastReported.set(project, signature);
    }
    return settings;
  };
}

/** This server's memo of each project's analytics settings, read with the anonymous client. */
export const projectAnalytics = createProjectAnalyticsSource({
  read: createReportingRead((project) =>
    createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }) }).getPublicAnalyticsSettings(project)
  )
});
