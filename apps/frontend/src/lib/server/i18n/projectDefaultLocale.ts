/**
 * The server's memo of the project's default locale, `projects.default_locale`.
 *
 * A deployment serves one project, and the column is a bootstrap value that rarely changes, so the server reads it at most once per window per process rather than on every request: the first request waits a bounded time for the first read, later reads refresh in the background, and a failed read keeps the last good value.
 *
 * The memo is the server's only writer of the default in `#lib/i18n`: every `resolve()`, a cache hit included, applies the memo's own value again, so no other write (a request's load, a test) can leave the server on an older value.
 *
 * The locale served without a prefix is a build setting and cannot follow the column at run time, so the column must name the build's base locale. A value that names another locale is never applied: the memo keeps the last value that agreed, or the static fallback, which is the base locale, and logs an error naming both and the remedy. `init` in `hooks.server.ts` refuses to start a production server whose column disagrees at boot.
 */
import { log } from '@openvaa/app-shared';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { getDefaultLocale, getFallbackDefaultLocale, isOfferedLocale, setDefaultLocale } from '#lib/i18n/index.ts';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { constants } from '#lib/utils/constants.ts';
import type { Handle } from '@sveltejs/kit/hooks';

/** A source of the project's default locale. */
export interface ProjectDefaultLocaleSource {
  /**
   * Apply the project's default locale to `#lib/i18n/index.ts` and answer it. Never rejects.
   * @returns The applied default, or the static fallback while no usable value is known.
   */
  resolve(): Promise<string>;
  /**
   * The disagreement of the column's last answer with the build's base locale.
   * @returns An error message naming both locales and the remedy, or `undefined` while the last answer agrees or none has been refused.
   */
  disagreement(): string | undefined;
}

/**
 * The error message of a column that names a locale other than the build's base locale.
 * @param column - The locale `projects.default_locale` names.
 * @param base - The build's base locale.
 * @returns The message, naming both locales and the remedy.
 */
export function disagreementMessage(column: string, base: string): string {
  return `projects.default_locale is "${column}" but this build's base locale is "${base}": set the default of supportedLocales in instance/staticSettings.json to "${column}" and rebuild, or set projects.default_locale to "${base}"`;
}

/** The options of {@link createProjectDefaultLocaleSource}. */
export interface ProjectDefaultLocaleSourceOptions {
  /** Read the column: the locale code, or `null` when the database holds no value for the project. */
  read: () => Promise<string | null>;
  /** The clock, in milliseconds. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. */
  maxAgeMs?: number;
  /** How long the first request waits for the first read before it continues with the fallback. */
  firstReadTimeoutMs?: number;
  /** The locale this build serves without a prefix. */
  baseLocale: string;
  /** The project's id, named in the log line of a missing value. */
  projectId?: string;
}

/**
 * Create a memo of the project's default locale.
 * @param options - The read, the clock, the window, the first read's bound and the build's base locale.
 * @returns The source whose `resolve()` applies and answers the default.
 */
export function createProjectDefaultLocaleSource({
  read,
  now = Date.now,
  maxAgeMs = 60_000,
  firstReadTimeoutMs = 2_000,
  baseLocale,
  projectId = ''
}: ProjectDefaultLocaleSourceOptions): ProjectDefaultLocaleSource {
  /** The last offered locale the column answered that agrees with the build's base locale. */
  let value: string | undefined;
  /** The column's last answer when it is an offered locale other than the base locale. */
  let refused: string | undefined;
  /** When the last read that answered a value settled; a missing value or a failure does not count. */
  let fetchedAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | undefined;
  let failing = false;
  let missing = false;
  const reportedNotOffered = new Set<string>();
  const reportedDisagreements = new Set<string>();

  function apply(answer: string | null): void {
    if (answer == null) {
      if (!missing)
        log.warn(
          `project_default_locale answered no value for project ${projectId || '(unnamed)'}; using ${value ?? getFallbackDefaultLocale()} until it does`
        );
      missing = true;
      return;
    }
    missing = false;
    fetchedAt = now();
    if (!isOfferedLocale(answer)) {
      value = undefined;
      refused = undefined;
      if (!reportedNotOffered.has(answer)) {
        reportedNotOffered.add(answer);
        log.error(
          `projects.default_locale is "${answer}", which this deployment does not offer; using "${getFallbackDefaultLocale()}" instead`
        );
      }
      return;
    }
    if (answer === baseLocale) {
      value = answer;
      refused = undefined;
      return;
    }
    refused = answer;
    const pair = `${answer}\u0000${baseLocale}`;
    if (!reportedDisagreements.has(pair)) {
      reportedDisagreements.add(pair);
      log.error(`${disagreementMessage(answer, baseLocale)}; keeping "${value ?? getFallbackDefaultLocale()}"`);
    }
  }

  function refresh(): Promise<void> {
    inFlight ??= read()
      .then((answer) => {
        failing = false;
        apply(answer);
      })
      .catch((e: unknown) => {
        if (!failing) log.warn('Reading the project default locale failed; keeping the last known value', { err: e });
        failing = true;
      })
      .finally(() => {
        inFlight = undefined;
      });
    return inFlight;
  }

  async function firstRead(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, firstReadTimeoutMs);
    });
    try {
      await Promise.race([refresh(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async resolve() {
      if (fetchedAt === Number.NEGATIVE_INFINITY) await firstRead();
      else if (now() - fetchedAt >= maxAgeMs) void refresh();
      setDefaultLocale(value ?? null);
      return value ?? getDefaultLocale();
    },
    disagreement() {
      return refused === undefined ? undefined : disagreementMessage(refused, baseLocale);
    }
  };
}

/**
 * Create the handle that applies the project's default locale to each request and puts it on `event.locals.defaultLocale`.
 * @param source - The memo to resolve.
 * @returns The handle.
 */
export function createProjectDefaultLocaleHandle(source: ProjectDefaultLocaleSource): Handle {
  return async ({ event, resolve }) => {
    event.locals.defaultLocale = await source.resolve();
    return resolve(event);
  };
}

/** This server's memo of its project's default locale, read with the anonymous client. */
export const projectDefaultLocale = createProjectDefaultLocaleSource({
  read: () => createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }) }).getProjectDefaultLocale(),
  baseLocale,
  projectId: constants.PUBLIC_PROJECT_ID
});

/** The handle that applies {@link projectDefaultLocale} to each request. */
export const projectDefaultLocaleHandle = createProjectDefaultLocaleHandle(projectDefaultLocale);
