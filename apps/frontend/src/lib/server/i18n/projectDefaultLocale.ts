/**
 * The server's memo of each project's default locale, `projects.default_locale`, keyed by project id.
 *
 * The column is a bootstrap value that rarely changes, so the server reads it at most once per window per project rather than on every request: the first request of a project waits a bounded time for the first read, later reads refresh in the background, and a failed read keeps the last good value.
 *
 * The memo answers a value and writes nothing else: the handle puts it on `event.locals.defaultLocale` and runs the request inside an i18n scope holding it, which is where `getDefaultLocale()`, `translateObject` and the adapters read it during that request.
 *
 * The locale served without a prefix is a build setting and cannot follow the column at run time, so the column must name the build's base locale. A value that names another locale is never applied: the memo keeps the last value that agreed, or the static fallback, which is the base locale, and logs an error naming both and the remedy. `init` in `hooks.server.ts` refuses to start a production server whose column disagrees at boot.
 */
import { log } from '@openvaa/app-shared';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { getFallbackDefaultLocale, isOfferedLocale } from '#lib/i18n/index.ts';
import { baseLocale } from '#lib/paraglide/runtime.js';
import { runInI18nScope } from './requestScope';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

/** The reader of one project's default locale: a data provider, which names the project it is scoped to. */
export interface ProjectDefaultLocaleReader {
  /** The project the reader is scoped to, which keys the memo. */
  readonly projectId: string;
  /**
   * Read the column.
   * @returns The locale code, or `null` when the database holds no value for the project.
   */
  getProjectDefaultLocale(): Promise<string | null>;
}

/** A source of each project's default locale. */
export interface ProjectDefaultLocaleSource {
  /**
   * Answer the default locale of the reader's project. Never rejects.
   * @param reader - The reader of the request's project.
   * @returns The project's default, or the static fallback while no usable value is known.
   */
  resolve(reader: ProjectDefaultLocaleReader): Promise<string>;
  /**
   * The disagreement of a project's last answer with the build's base locale.
   * @param projectId - The project.
   * @returns An error message naming both locales and the remedy, or `undefined` while the last answer agrees or none has been refused.
   */
  disagreement(projectId: string): string | undefined;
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
  /** The clock, in milliseconds. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. */
  maxAgeMs?: number;
  /** How long the first request of a project waits for the first read before it continues with the fallback. */
  firstReadTimeoutMs?: number;
  /** The locale this build serves without a prefix. */
  baseLocale: string;
}

/**
 * Create a memo of each project's default locale.
 * @param options - The clock, the window, the first read's bound and the build's base locale.
 * @returns The source whose `resolve()` answers a project's default.
 */
export function createProjectDefaultLocaleSource({
  now = Date.now,
  maxAgeMs = 60_000,
  firstReadTimeoutMs = 2_000,
  baseLocale
}: ProjectDefaultLocaleSourceOptions): ProjectDefaultLocaleSource {
  const entries = new Map<string, ProjectEntry>();

  function entryOf(projectId: string): ProjectEntry {
    let entry = entries.get(projectId);
    if (!entry) {
      entry = createProjectEntry(projectId, { now, firstReadTimeoutMs, baseLocale });
      entries.set(projectId, entry);
    }
    return entry;
  }

  return {
    async resolve(reader) {
      const entry = entryOf(reader.projectId);
      if (entry.fetchedAt() === Number.NEGATIVE_INFINITY) await entry.firstRead(reader);
      else if (now() - entry.fetchedAt() >= maxAgeMs) void entry.refresh(reader);
      return entry.value() ?? getFallbackDefaultLocale();
    },
    disagreement(projectId) {
      return entries.get(projectId)?.disagreement();
    }
  };
}

/** The memo of one project. */
interface ProjectEntry {
  /** The last offered locale the column answered that agrees with the build's base locale. */
  value(): string | undefined;
  /** When the last read that answered a value settled; a missing value or a failure does not count. */
  fetchedAt(): number;
  refresh(reader: ProjectDefaultLocaleReader): Promise<void>;
  firstRead(reader: ProjectDefaultLocaleReader): Promise<void>;
  disagreement(): string | undefined;
}

function createProjectEntry(
  projectId: string,
  {
    now,
    firstReadTimeoutMs,
    baseLocale
  }: Required<Pick<ProjectDefaultLocaleSourceOptions, 'now' | 'firstReadTimeoutMs' | 'baseLocale'>>
): ProjectEntry {
  let value: string | undefined;
  /** The column's last answer when it is an offered locale other than the base locale. */
  let refused: string | undefined;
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
          `project_default_locale answered no value for project ${projectId}; using ${value ?? getFallbackDefaultLocale()} until it does`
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
          `projects.default_locale is "${answer}" for project ${projectId}, which this deployment does not offer; using "${getFallbackDefaultLocale()}" instead`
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

  function refresh(reader: ProjectDefaultLocaleReader): Promise<void> {
    inFlight ??= reader
      .getProjectDefaultLocale()
      .then((answer) => {
        failing = false;
        apply(answer);
      })
      .catch((e: unknown) => {
        if (!failing)
          log.warn('Reading the project default locale failed; keeping the last known value', { err: e, projectId });
        failing = true;
      })
      .finally(() => {
        inFlight = undefined;
      });
    return inFlight;
  }

  async function firstRead(reader: ProjectDefaultLocaleReader): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, firstReadTimeoutMs);
    });
    try {
      await Promise.race([refresh(reader), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    value: () => value,
    fetchedAt: () => fetchedAt,
    refresh,
    firstRead,
    disagreement: () => (refused === undefined ? undefined : disagreementMessage(refused, baseLocale))
  };
}

/**
 * The reader of one project's default locale: a data provider over the anonymous client, scoped to that project.
 * @param projectId - The project whose column is read.
 * @returns The reader.
 */
export function createProjectDefaultLocaleReader(projectId: string): ProjectDefaultLocaleReader {
  return createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }), projectId });
}

/**
 * The reader of a request's project, `event.locals.projectId`, or `undefined` when the request names no project.
 * @param event - The request.
 * @returns The reader, or `undefined`.
 */
function readerOfRequest(event: RequestEvent): ProjectDefaultLocaleReader | undefined {
  const projectId = event.locals.projectId;
  return projectId === undefined ? undefined : createProjectDefaultLocaleReader(projectId);
}

/**
 * Create the handle that resolves the default locale of the request's project, puts it on `event.locals.defaultLocale` and runs the rest of the request inside an i18n scope holding it and, once the root layout load has written them, the project's translation overrides.
 *
 * The reader is chosen per request, from the request's own project, so two requests of two projects read two columns however they interleave. A request that names no project gets the static fallback locale and makes no read. Phase 268 extends the same factory.
 * @param source - The memo to resolve.
 * @param createReader - The reader of the request's project, or `undefined` for a request that names none. Default: a reader of `event.locals.projectId`.
 * @returns The handle.
 */
export function createProjectDefaultLocaleHandle(
  source: ProjectDefaultLocaleSource,
  createReader: (event: RequestEvent) => ProjectDefaultLocaleReader | undefined = readerOfRequest
): Handle {
  return async ({ event, resolve }) => {
    const reader = createReader(event);
    const defaultLocale = reader ? await source.resolve(reader) : getFallbackDefaultLocale();
    event.locals.defaultLocale = defaultLocale;
    return runInI18nScope({ defaultLocale, overrides: {} }, () => resolve(event));
  };
}

/** This server's memo of its projects' default locales. */
export const projectDefaultLocale = createProjectDefaultLocaleSource({ baseLocale });

/** The handle that applies {@link projectDefaultLocale} to each request. */
export const projectDefaultLocaleHandle = createProjectDefaultLocaleHandle(projectDefaultLocale);
