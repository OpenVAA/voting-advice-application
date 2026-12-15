/**
 * The server's memo of each project's default locale: one read per window and project, a bounded first read, the last good value kept, and the build/column check that refuses a value other than the base locale.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, getFallbackDefaultLocale, locales } from '#lib/i18n/index.ts';
import {
  createProjectDefaultLocaleHandle,
  createProjectDefaultLocaleReader,
  createProjectDefaultLocaleSource
} from './projectDefaultLocale';
import type { RequestEvent } from '@sveltejs/kit';
import type { MockInstance } from 'vitest';
import type { ProjectDefaultLocaleReader, ProjectDefaultLocaleSourceOptions } from './projectDefaultLocale';

// The reader's provider is replaced: each project's column is a promise a case settles, so a case decides the order the reads settle in.
const { createDataProvider, columns } = vi.hoisted(() => ({
  createDataProvider: vi.fn(),
  columns: new Map<string, Promise<string | null>>()
}));
vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider,
  createSupabaseAnonClient: () => ({ marker: 'anonymous client' })
}));

const fallback = getFallbackDefaultLocale();
const PROJECT = '00000000-0000-0000-0000-000000000001';
const OTHER_PROJECT = '00000000-0000-0000-0000-000000000002';
const [a, b] = locales.filter((locale) => locale !== fallback);
const NOT_OFFERED = 'xx';
const DISAGREEMENT = "but this build's base locale is";

let clock = 0;
function now(): number {
  return clock;
}
let warn: MockInstance<typeof log.warn>;
let error: MockInstance<typeof log.error>;

/** A read whose answers are queued; it answers the last one again once the queue is empty. */
function queuedRead(...answers: Array<string | null | Error>) {
  let last: string | null | Error = null;
  return vi.fn(async () => {
    if (answers.length) last = answers.shift()!;
    if (last instanceof Error) throw last;
    return last;
  });
}

/** Let the background read started by the last `resolve()` settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

/** A memo of {@link PROJECT} whose column is read with `read`. */
function memoOf(read: () => Promise<string | null>, options: ProjectDefaultLocaleSourceOptions) {
  const source = createProjectDefaultLocaleSource({ now, ...options });
  return {
    resolve: () => source.resolve({ projectId: PROJECT, getProjectDefaultLocale: read }),
    disagreement: () => source.disagreement(PROJECT)
  };
}

function errorsWithDisagreement(): number {
  return error.mock.calls.filter(([message]) => String(message).includes(DISAGREEMENT)).length;
}

beforeEach(() => {
  clock = 0;
  createDataProvider.mockImplementation(({ projectId }: { projectId: string }) => ({
    projectId,
    getProjectDefaultLocale: () => columns.get(projectId) ?? Promise.resolve(null)
  }));
  warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  error = vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  columns.clear();
  createDataProvider.mockReset();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('createProjectDefaultLocaleSource', () => {
  it('awaits the first read and answers it', async () => {
    const read = queuedRead(a);
    const source = memoOf(read, { baseLocale: a });

    expect(await source.resolve()).toBe(a);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not read again inside the window', async () => {
    const read = queuedRead(a);
    const source = memoOf(read, { baseLocale: a });
    await source.resolve();
    clock = 59_999;

    expect(await source.resolve()).toBe(a);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('answers the old value at once after the window, refreshes once in the background, then answers the new one', async () => {
    const read = queuedRead(NOT_OFFERED, a);
    const source = memoOf(read, { baseLocale: a });
    await source.resolve();
    clock = 60_000;

    const [first, second] = await Promise.all([source.resolve(), source.resolve()]);
    expect(first).toBe(fallback);
    expect(second).toBe(fallback);
    expect(read).toHaveBeenCalledTimes(2);

    await flush();
    expect(await source.resolve()).toBe(a);
  });

  it('keeps the last good value when a read fails, and warns once per failure streak', async () => {
    const read = queuedRead(a, new Error('down'), new Error('still down'), NOT_OFFERED);
    const source = memoOf(read, { baseLocale: a });
    await source.resolve();

    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    await flush();
    expect(await source.resolve()).toBe(a);
    await flush();
    expect(warn).toHaveBeenCalledTimes(1);

    expect(await source.resolve()).toBe(fallback);
  });

  it('answers the fallback when the first read does not settle within firstReadTimeoutMs', async () => {
    vi.useFakeTimers();
    const read = vi.fn(() => new Promise<string | null>(() => undefined));
    const source = memoOf(read, { baseLocale: fallback, firstReadTimeoutMs: 2_000 });

    const answer = source.resolve();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(await answer).toBe(fallback);
  });

  it('treats a NULL answer as no project: warns without naming the column, keeps the fallback and reads again', async () => {
    const read = queuedRead(null, null, a);
    const source = memoOf(read, { baseLocale: a });

    expect(await source.resolve()).toBe(fallback);
    expect(await source.resolve()).toBe(fallback);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain('projects.default_locale');
    expect(read).toHaveBeenCalledTimes(2);

    expect(await source.resolve()).toBe(a);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('keeps the fallback for a locale that is not offered and logs it once', async () => {
    const read = queuedRead(NOT_OFFERED);
    const source = memoOf(read, { baseLocale: fallback });

    expect(await source.resolve()).toBe(fallback);
    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(fallback);

    const notOffered = error.mock.calls.filter(([message]) => String(message).includes(NOT_OFFERED));
    expect(notOffered).toHaveLength(1);
    expect(String(notOffered[0][0])).toContain(fallback);
  });

  it("refuses a first answer other than the build's base locale: keeps the fallback and reports the disagreement", async () => {
    const source = memoOf(queuedRead(a), { baseLocale: fallback });

    expect(await source.resolve()).toBe(fallback);
    const disagreement = source.disagreement();
    expect(disagreement).toBeDefined();
    for (const part of [a, fallback, 'projects.default_locale', 'supportedLocales', 'instance/staticSettings.json'])
      expect(disagreement).toContain(part);
  });

  it('keeps the last agreeing value when a later answer names another locale, and applies the column again once it agrees', async () => {
    const read = queuedRead(a, b, a);
    const source = memoOf(read, { baseLocale: a });
    expect(await source.resolve()).toBe(a);

    clock = 60_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    expect(source.disagreement()).toContain(`"${b}"`);

    clock = 120_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toBe(a);
    expect(source.disagreement()).toBeUndefined();
  });

  it("logs a disagreement with the build's base locale once per pair, naming both values and the remedy", async () => {
    const read = queuedRead(a, a, b);
    const source = memoOf(read, { baseLocale: fallback });
    await source.resolve();
    clock = 60_000;
    await source.resolve();
    await flush();

    expect(errorsWithDisagreement()).toBe(1);
    const message = String(error.mock.calls.find(([m]) => String(m).includes(DISAGREEMENT))![0]);
    for (const part of [a, fallback, 'projects.default_locale', 'supportedLocales', 'instance/staticSettings.json'])
      expect(message).toContain(part);

    clock = 120_000;
    await source.resolve();
    await flush();
    expect(errorsWithDisagreement()).toBe(2);
    expect(await source.resolve()).toBe(fallback);
  });

  it('logs nothing and reports no disagreement when the column and the base locale agree', async () => {
    const source = memoOf(queuedRead(a), { baseLocale: a });
    await source.resolve();

    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(source.disagreement()).toBeUndefined();
  });
  it("keeps one memo per project, keyed by the reader's project id", async () => {
    const source = createProjectDefaultLocaleSource({ now, baseLocale: a });
    const readA = queuedRead(a);
    const readOther = queuedRead(NOT_OFFERED);

    expect(await source.resolve({ projectId: PROJECT, getProjectDefaultLocale: readA })).toBe(a);
    expect(await source.resolve({ projectId: OTHER_PROJECT, getProjectDefaultLocale: readOther })).toBe(fallback);
    expect(await source.resolve({ projectId: PROJECT, getProjectDefaultLocale: readOther })).toBe(a);
    expect(readA).toHaveBeenCalledTimes(1);
    expect(readOther).toHaveBeenCalledTimes(1);
  });

  it('reports a disagreement only for the project whose column disagrees', async () => {
    const source = createProjectDefaultLocaleSource({ now, baseLocale: a });
    await source.resolve({ projectId: PROJECT, getProjectDefaultLocale: queuedRead(a) });
    await source.resolve({ projectId: OTHER_PROJECT, getProjectDefaultLocale: queuedRead(b) });

    expect(source.disagreement(PROJECT)).toBeUndefined();
    expect(source.disagreement(OTHER_PROJECT)).toContain(`"${b}"`);
  });
});

/** A promise with its resolve function exposed. */
function deferred<TValue>() {
  let resolve!: (value: TValue) => void;
  const promise = new Promise<TValue>((res) => (resolve = res));
  return { promise, resolve };
}

/** What a request saw inside the handle: the locale on its locals and the i18n scope's default. */
type Seen = { locals: string | undefined; scope: string };

/**
 * Run one request of a project through the handle.
 * @param handle - The handle.
 * @param projectId - The request's project, `undefined` for a request that names none.
 * @returns What the request saw.
 */
async function requestOf(
  handle: ReturnType<typeof createProjectDefaultLocaleHandle>,
  projectId: string | undefined
): Promise<Seen> {
  const event = { locals: { projectId } } as unknown as RequestEvent;
  let seen: Seen | undefined;
  await handle({
    event,
    resolve: async (resolved) => {
      seen = { locals: resolved.locals.defaultLocale, scope: getDefaultLocale() };
      return new Response('ok');
    }
  });
  return seen!;
}

describe('createProjectDefaultLocaleReader', () => {
  it('builds its provider for the project it is given', () => {
    const reader = createProjectDefaultLocaleReader('P');

    expect(createDataProvider).toHaveBeenCalledTimes(1);
    expect(createDataProvider.mock.calls[0][0]).toMatchObject({ projectId: 'P' });
    expect(reader.projectId).toBe('P');
  });
});

describe('createProjectDefaultLocaleHandle', () => {
  it("serves two interleaved requests of two projects their own project's default locale", async () => {
    const source = createProjectDefaultLocaleSource({ now, baseLocale: a, firstReadTimeoutMs: 60_000 });
    const handle = createProjectDefaultLocaleHandle(source);
    const columnOfA = deferred<string | null>();
    const columnOfB = deferred<string | null>();
    columns.set(PROJECT, columnOfA.promise);
    columns.set(OTHER_PROJECT, columnOfB.promise);

    const first = requestOf(handle, PROJECT);
    const second = requestOf(handle, OTHER_PROJECT);
    // The second project's read settles first. Its column names a locale other than the build's base locale, so its own default is the fallback.
    columnOfB.resolve(b);
    const seenB = await second;
    columnOfA.resolve(a);
    const seenA = await first;

    expect(seenA).toEqual({ locals: a, scope: a });
    expect(seenB).toEqual({ locals: fallback, scope: fallback });
    expect(createDataProvider.mock.calls.map(([options]) => options.projectId)).toEqual([PROJECT, OTHER_PROJECT]);
  });

  it('applies the fallback locale to a request that names no project, building no reader', async () => {
    const source = createProjectDefaultLocaleSource({ now, baseLocale: a });
    const resolve = vi.spyOn(source, 'resolve');
    const createReader = vi.fn((): ProjectDefaultLocaleReader | undefined => undefined);

    expect(await requestOf(createProjectDefaultLocaleHandle(source), undefined)).toEqual({
      locals: fallback,
      scope: fallback
    });
    expect(await requestOf(createProjectDefaultLocaleHandle(source, createReader), PROJECT)).toEqual({
      locals: fallback,
      scope: fallback
    });
    expect(createDataProvider).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
  });
});
