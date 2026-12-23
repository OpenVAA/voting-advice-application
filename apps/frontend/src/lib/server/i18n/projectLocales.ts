/**
 * The server's memo of each project's locale columns, `projects.default_locale` and `projects.locales`, keyed by project id.
 *
 * The columns are settings that rarely change, so the server reads them at most once per window per project rather than on every request, through `createProjectMemo`: the first request of a project waits a bounded time for the first read, later reads refresh in the background, a failed read keeps the last good value, and `forget` drops a project's entry after a write.
 *
 * The memo answers the project's effective locales, the stored list narrowed to the pool of `supportedLocales` with a default inside it (see `effectiveProjectLocales`), and writes nothing else: the handle puts them on `event.locals` and runs the request inside an i18n scope holding them, which is where `getDefaultLocale()`, `getProjectLocales()`, `translateObject` and the adapters read them during that request. The default is served without a prefix, whichever locale it names (see phase 268).
 */
import { log } from '@openvaa/app-shared';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { getFallbackDefaultLocale, locales } from '#lib/i18n/index.ts';
import { effectiveProjectLocales } from '#lib/i18n/projectLocales.ts';
import { withSignal } from '#lib/server/http/withSignal.ts';
import { createProjectMemo } from '#lib/server/memo/projectMemo.ts';
import { runInI18nScope } from './requestScope';
import type { Handle } from '@sveltejs/kit/hooks';
import type { EffectiveProjectLocales, StoredProjectLocales } from '#lib/i18n/projectLocales.ts';

/** The locales a project is served with, and whether they are the project's own. */
export interface ResolvedProjectLocales extends EffectiveProjectLocales {
  /** `false` while the project's columns have never been read, when the locales are the static fallback. */
  known: boolean;
}

/** A source of each project's effective locales. */
export interface ProjectLocalesSource {
  /**
   * Answer a project's effective locales. Never rejects.
   * @param projectId - The project.
   * @returns The project's default and offered locales, or the static fallback (the static default and the whole pool), marked as not known, while no usable value is known.
   */
  resolve(projectId: string): Promise<ResolvedProjectLocales>;
  /**
   * Drop a project's entry, so its next request reads the database.
   * @param projectId - The project.
   */
  forget(projectId: string): void;
}

/** The options of {@link createProjectLocalesSource}. */
export interface ProjectLocalesSourceOptions {
  /** Read one project's effective locales, abandoning the read when `signal` aborts. Default: a read of the project's columns through the anonymous client. */
  read?: (projectId: string, signal: AbortSignal) => Promise<EffectiveProjectLocales>;
  /** The clock, in milliseconds. Default: `Date.now`. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. Default: 10 s. */
  maxAgeMs?: number;
  /** How long a request waits for the project's first read before it continues with the fallback. Default: 2 s. */
  firstReadTimeoutMs?: number;
  /** How long one read may run before it is abandoned. Default: 5 s. */
  readTimeoutMs?: number;
}

/**
 * The locales served while a project's columns are not known: the static default and the whole pool.
 * @returns A fresh value.
 */
function fallbackLocales(): EffectiveProjectLocales {
  return effectiveProjectLocales(null, locales, getFallbackDefaultLocale()).value;
}

/**
 * Create the read of a project's locale columns: a data provider over the anonymous client, scoped to the project asked about.
 *
 * Codes outside the pool are logged once per project and distinct stored value.
 * @returns The read, which rejects when the database holds no row for the project.
 */
function createProjectLocalesRead(): NonNullable<ProjectLocalesSourceOptions['read']> {
  const reported = new Set<string>();

  function reportOutsidePool(
    projectId: string,
    stored: StoredProjectLocales,
    dropped: Array<string>,
    emptied: boolean
  ): void {
    const outside = [...dropped];
    if (stored.defaultLocale && !(locales as Array<string>).includes(stored.defaultLocale))
      outside.push(stored.defaultLocale);
    if (!outside.length && !emptied) return;
    const key = JSON.stringify([projectId, stored]);
    if (reported.has(key)) return;
    reported.add(key);
    const codes = [...new Set(outside)].map((code) => `"${code}"`).join(', ');
    log.error(
      `The locale columns of project ${projectId} name ${codes}, outside this deployment's pool (supportedLocales: ${locales.join(', ')}); ` +
        (emptied ? 'no offered locale is left, so every locale of the pool is offered' : 'those codes are ignored')
    );
  }

  return async (projectId, signal) => {
    const boundedFetch = withSignal(fetch, signal);
    const stored = await createDataProvider({
      fetch: boundedFetch,
      client: createSupabaseAnonClient({ fetch: boundedFetch }),
      projectId
    }).getProjectLocaleSettings();
    if (stored == null) throw new Error('project_locale_settings answered no row');
    const { value, dropped, emptied } = effectiveProjectLocales(stored, locales, getFallbackDefaultLocale());
    reportOutsidePool(projectId, stored, dropped, emptied);
    return value;
  };
}

/**
 * Create a memo of each project's effective locales.
 * @param options - The read, the clock, the window and the bounds.
 * @returns The source whose `resolve()` answers a project's locales.
 */
export function createProjectLocalesSource({
  read = createProjectLocalesRead(),
  now = Date.now,
  maxAgeMs = 10_000,
  firstReadTimeoutMs = 2_000,
  readTimeoutMs = 5_000
}: ProjectLocalesSourceOptions = {}): ProjectLocalesSource {
  const memo = createProjectMemo({
    read,
    now,
    maxAgeMs,
    firstReadTimeoutMs,
    readTimeoutMs,
    failureMessage: 'Reading the project locales failed; keeping the last known value'
  });
  return {
    async resolve(projectId) {
      const value = await memo.get(projectId);
      return { ...(value ?? fallbackLocales()), known: value !== undefined };
    },
    forget: (projectId) => memo.forget(projectId)
  };
}

/**
 * Create the handle that resolves the locales of the request's project, `event.locals.projectId`, puts them on `event.locals.defaultLocale` and `event.locals.locales`, with whether they are known on `event.locals.localesKnown`, and runs the rest of the request inside an i18n scope holding them and, once the root layout load has written them, the project's translation overrides.
 *
 * Two requests of two projects read their own columns however they interleave. A request that names no project gets the static fallback, which is its known routing, and makes no read.
 * @param source - The memo to resolve.
 * @returns The handle.
 */
export function createProjectLocalesHandle(source: ProjectLocalesSource): Handle {
  return async ({ event, resolve }) => {
    const { projectId } = event.locals;
    const {
      defaultLocale,
      locales: offered,
      known
    } = projectId === undefined ? { ...fallbackLocales(), known: true } : await source.resolve(projectId);
    event.locals.defaultLocale = defaultLocale;
    event.locals.locales = offered;
    event.locals.localesKnown = known;
    return runInI18nScope({ defaultLocale, locales: offered, overrides: {} }, () => resolve(event));
  };
}

/** This server's memo of its projects' locales. */
export const projectLocales = createProjectLocalesSource();

/** The handle that applies {@link projectLocales} to each request. */
export const projectLocalesHandle = createProjectLocalesHandle(projectLocales);
