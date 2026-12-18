/**
 * The server's memo of each project's locale columns, `projects.default_locale` and `projects.locales`, keyed by project id.
 *
 * The columns are settings that rarely change, so the server reads them at most once per window per project rather than on every request: the first request of a project waits a bounded time for the first read, later reads refresh in the background, a failed read keeps the last good value, and `forget` drops a project's entry after a write.
 *
 * The memo answers the project's effective locales, the stored list narrowed to the pool of `supportedLocales` with a default inside it (see `effectiveProjectLocales`), and writes nothing else: the handle puts them on `event.locals` and runs the request inside an i18n scope holding them, which is where `getDefaultLocale()`, `getProjectLocales()`, `translateObject` and the adapters read them during that request. The default is served without a prefix, whichever locale it names (see phase 268).
 */
import { log } from '@openvaa/app-shared';
import { createDataProvider, createSupabaseAnonClient } from '#lib/api/dataProvider.ts';
import { getFallbackDefaultLocale, locales } from '#lib/i18n/index.ts';
import { effectiveProjectLocales } from '#lib/i18n/projectLocales.ts';
import { runInI18nScope } from './requestScope';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { EffectiveProjectLocales, StoredProjectLocales } from '#lib/i18n/projectLocales.ts';

/** The reader of one project's locale columns: a data provider, which names the project it is scoped to. */
export interface ProjectLocalesReader {
  /** The project the reader is scoped to, which keys the memo. */
  readonly projectId: string;
  /**
   * Read the columns.
   * @returns The stored columns, or `null` when the database holds no row for the project.
   */
  getProjectLocaleSettings(): Promise<StoredProjectLocales | null>;
}

/** A source of each project's effective locales. */
export interface ProjectLocalesSource {
  /**
   * Answer the effective locales of the reader's project. Never rejects.
   * @param reader - The reader of the request's project.
   * @returns The project's default and offered locales, or the static fallback (the static default and the whole pool) while no usable value is known.
   */
  resolve(reader: ProjectLocalesReader): Promise<EffectiveProjectLocales>;
  /**
   * Drop a project's entry, so its next request reads the database.
   * @param projectId - The project.
   */
  forget(projectId: string): void;
}

/** The options of {@link createProjectLocalesSource}. */
export interface ProjectLocalesSourceOptions {
  /** The clock, in milliseconds. */
  now?: () => number;
  /** How long a read value is used before it is refreshed. */
  maxAgeMs?: number;
  /** How long the first request of a project waits for the first read before it continues with the fallback. */
  firstReadTimeoutMs?: number;
}

/**
 * The locales served while a project's columns are not known: the static default and the whole pool.
 * @returns A fresh value.
 */
function fallbackLocales(): EffectiveProjectLocales {
  return effectiveProjectLocales(null, locales, getFallbackDefaultLocale()).value;
}

/**
 * Create a memo of each project's effective locales.
 * @param options - The clock, the window and the first read's bound.
 * @returns The source whose `resolve()` answers a project's locales.
 */
export function createProjectLocalesSource({
  now = Date.now,
  maxAgeMs = 10_000,
  firstReadTimeoutMs = 2_000
}: ProjectLocalesSourceOptions = {}): ProjectLocalesSource {
  const entries = new Map<string, ProjectEntry>();

  function entryOf(projectId: string): ProjectEntry {
    let entry = entries.get(projectId);
    if (!entry) {
      entry = createProjectEntry(projectId, { now, firstReadTimeoutMs });
      entries.set(projectId, entry);
    }
    return entry;
  }

  return {
    async resolve(reader) {
      const entry = entryOf(reader.projectId);
      if (entry.fetchedAt() === Number.NEGATIVE_INFINITY) await entry.firstRead(reader);
      else if (now() - entry.fetchedAt() >= maxAgeMs) void entry.refresh(reader);
      return entry.value() ?? fallbackLocales();
    },
    forget(projectId) {
      entries.delete(projectId);
    }
  };
}

/** The memo of one project. */
interface ProjectEntry {
  /** The effective locales of the last stored columns read. */
  value(): EffectiveProjectLocales | undefined;
  /** When the last read that answered a row settled; a missing row or a failure does not count. */
  fetchedAt(): number;
  refresh(reader: ProjectLocalesReader): Promise<void>;
  firstRead(reader: ProjectLocalesReader): Promise<void>;
}

function createProjectEntry(
  projectId: string,
  { now, firstReadTimeoutMs }: Required<Pick<ProjectLocalesSourceOptions, 'now' | 'firstReadTimeoutMs'>>
): ProjectEntry {
  let value: EffectiveProjectLocales | undefined;
  let fetchedAt = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<void> | undefined;
  let failing = false;
  let missing = false;
  const reported = new Set<string>();

  /** Log, once per distinct stored value, the codes outside the pool that the columns name. */
  function reportOutsidePool(stored: StoredProjectLocales, dropped: Array<string>, emptied: boolean): void {
    const outside = [...dropped];
    if (stored.defaultLocale && !(locales as Array<string>).includes(stored.defaultLocale))
      outside.push(stored.defaultLocale);
    if (!outside.length && !emptied) return;
    const key = JSON.stringify(stored);
    if (reported.has(key)) return;
    reported.add(key);
    const codes = [...new Set(outside)].map((code) => `"${code}"`).join(', ');
    log.error(
      `The locale columns of project ${projectId} name ${codes}, outside this deployment's pool (supportedLocales: ${locales.join(', ')}); ` +
        (emptied ? 'no offered locale is left, so every locale of the pool is offered' : 'those codes are ignored')
    );
  }

  function apply(stored: StoredProjectLocales | null): void {
    if (stored == null) {
      if (!missing)
        log.warn(`project_locale_settings answered no row for project ${projectId}; using the fallback until it does`);
      missing = true;
      return;
    }
    missing = false;
    fetchedAt = now();
    const { value: effective, dropped, emptied } = effectiveProjectLocales(stored, locales, getFallbackDefaultLocale());
    reportOutsidePool(stored, dropped, emptied);
    value = effective;
  }

  function refresh(reader: ProjectLocalesReader): Promise<void> {
    inFlight ??= reader
      .getProjectLocaleSettings()
      .then((answer) => {
        failing = false;
        apply(answer);
      })
      .catch((e: unknown) => {
        if (!failing)
          log.warn('Reading the project locales failed; keeping the last known value', { err: e, projectId });
        failing = true;
      })
      .finally(() => {
        inFlight = undefined;
      });
    return inFlight;
  }

  async function firstRead(reader: ProjectLocalesReader): Promise<void> {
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
    firstRead
  };
}

/**
 * The reader of one project's locale columns: a data provider over the anonymous client, scoped to that project.
 * @param projectId - The project whose columns are read.
 * @returns The reader.
 */
export function createProjectLocalesReader(projectId: string): ProjectLocalesReader {
  return createDataProvider({ fetch, client: createSupabaseAnonClient({ fetch }), projectId });
}

/**
 * The reader of a request's project, `event.locals.projectId`, or `undefined` when the request names no project.
 * @param event - The request.
 * @returns The reader, or `undefined`.
 */
function readerOfRequest(event: RequestEvent): ProjectLocalesReader | undefined {
  const projectId = event.locals.projectId;
  return projectId === undefined ? undefined : createProjectLocalesReader(projectId);
}

/**
 * Create the handle that resolves the locales of the request's project, puts them on `event.locals.defaultLocale` and `event.locals.locales`, and runs the rest of the request inside an i18n scope holding them and, once the root layout load has written them, the project's translation overrides.
 *
 * The reader is chosen per request, from the request's own project, so two requests of two projects read their own columns however they interleave. A request that names no project gets the static fallback and makes no read.
 * @param source - The memo to resolve.
 * @param createReader - The reader of the request's project, or `undefined` for a request that names none. Default: a reader of `event.locals.projectId`.
 * @returns The handle.
 */
export function createProjectLocalesHandle(
  source: ProjectLocalesSource,
  createReader: (event: RequestEvent) => ProjectLocalesReader | undefined = readerOfRequest
): Handle {
  return async ({ event, resolve }) => {
    const reader = createReader(event);
    const { defaultLocale, locales: offered } = reader ? await source.resolve(reader) : fallbackLocales();
    event.locals.defaultLocale = defaultLocale;
    event.locals.locales = offered;
    return runInI18nScope({ defaultLocale, locales: offered, overrides: {} }, () => resolve(event));
  };
}

/** This server's memo of its projects' locales. */
export const projectLocales = createProjectLocalesSource();

/** The handle that applies {@link projectLocales} to each request. */
export const projectLocalesHandle = createProjectLocalesHandle(projectLocales);
