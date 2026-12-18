/**
 * The server's memo of each project's locale columns: one read per window and project, a bounded first read, the last good value kept, the stored list narrowed to the pool, and `forget`.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, getFallbackDefaultLocale, getProjectLocales, locales } from '#lib/i18n/index.ts';
import { createProjectLocalesHandle, createProjectLocalesReader, createProjectLocalesSource } from './projectLocales';
import type { RequestEvent } from '@sveltejs/kit';
import type { MockInstance } from 'vitest';
import type { StoredProjectLocales } from '#lib/i18n/projectLocales.ts';
import type { ProjectLocalesReader } from './projectLocales';

// The reader's provider is replaced: each project's columns are a promise a case settles, so a case decides the order the reads settle in.
const { createDataProvider, columns } = vi.hoisted(() => ({
  createDataProvider: vi.fn(),
  columns: new Map<string, Promise<StoredProjectLocales | null>>()
}));
vi.mock('#lib/api/dataProvider.ts', () => ({
  createDataProvider,
  createSupabaseAnonClient: () => ({ marker: 'anonymous client' })
}));

const fallback = getFallbackDefaultLocale();
const PROJECT = '00000000-0000-0000-0000-000000000001';
const OTHER_PROJECT = '00000000-0000-0000-0000-000000000002';
const [a, b] = locales.filter((locale) => locale !== fallback);
const NOT_IN_POOL = 'da';

/** The pool's locales among `list`, in pool order. */
function inPoolOrder(...list: Array<string>): Array<string> {
  return locales.filter((locale) => list.includes(locale));
}

/** What a project with no usable value is served: the static default and the whole pool. */
const FALLBACK = { defaultLocale: fallback, locales: [...locales] };
/** A project offering `a` and the fallback, with `a` as its default. */
const STORED_A: StoredProjectLocales = { defaultLocale: a, locales: [a, fallback] };
const EFFECTIVE_A = { defaultLocale: a, locales: inPoolOrder(a, fallback) };
/** A project offering `b` alone. */
const STORED_B: StoredProjectLocales = { defaultLocale: b, locales: [b] };
const EFFECTIVE_B = { defaultLocale: b, locales: [b] };

let clock = 0;
function now(): number {
  return clock;
}
let warn: MockInstance<typeof log.warn>;
let error: MockInstance<typeof log.error>;

type Answer = StoredProjectLocales | null | Error;

/** A read whose answers are queued; it answers the last one again once the queue is empty. */
function queuedRead(...answers: Array<Answer>) {
  let last: Answer = null;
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

/** A promise with its resolve function exposed. */
function deferred<TValue>() {
  let resolve!: (value: TValue) => void;
  const promise = new Promise<TValue>((res) => (resolve = res));
  return { promise, resolve };
}

/** A reader of `projectId` whose columns are read with `read`. */
function readerOf(projectId: string, read: () => Promise<StoredProjectLocales | null>): ProjectLocalesReader {
  return { projectId, getProjectLocaleSettings: read };
}

/** A memo of {@link PROJECT} whose columns are read with `read`. */
function memoOf(read: () => Promise<StoredProjectLocales | null>, firstReadTimeoutMs?: number) {
  const source = createProjectLocalesSource({ now, firstReadTimeoutMs });
  return { resolve: () => source.resolve(readerOf(PROJECT, read)) };
}

beforeEach(() => {
  clock = 0;
  createDataProvider.mockImplementation(({ projectId }: { projectId: string }) => ({
    projectId,
    getProjectLocaleSettings: () => columns.get(projectId) ?? Promise.resolve(null)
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

describe('createProjectLocalesSource', () => {
  it("awaits the first read and answers the project's default and its offered locales in pool order", async () => {
    const read = queuedRead(STORED_A);
    const source = memoOf(read);

    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("serves a default other than the build's base locale, logging nothing", async () => {
    expect(a).not.toBe(fallback);
    const source = memoOf(queuedRead({ defaultLocale: a, locales: null }));

    expect(await source.resolve()).toEqual({ defaultLocale: a, locales: [...locales] });
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not read again inside the 10 s window', async () => {
    const read = queuedRead(STORED_A);
    const source = memoOf(read);
    await source.resolve();
    clock = 9_999;

    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('answers the cached value at once after the window, refreshes once in the background, then answers the new one', async () => {
    const read = queuedRead(STORED_A, STORED_B);
    const source = memoOf(read);
    await source.resolve();
    clock = 10_000;

    const [first, second] = await Promise.all([source.resolve(), source.resolve()]);
    expect(first).toEqual(EFFECTIVE_A);
    expect(second).toEqual(EFFECTIVE_A);
    expect(read).toHaveBeenCalledTimes(2);

    await flush();
    expect(await source.resolve()).toEqual(EFFECTIVE_B);
  });

  it('keeps the last good value when a refresh fails, and warns once per failure streak', async () => {
    const read = queuedRead(STORED_A, new Error('down'), new Error('still down'), STORED_B);
    const source = memoOf(read);
    await source.resolve();

    clock = 10_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    await flush();
    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    await flush();
    expect(warn).toHaveBeenCalledTimes(1);

    expect(await source.resolve()).toEqual(EFFECTIVE_B);
  });

  it('answers the fallback when the first read does not settle within 2 s, and applies the value once it settles', async () => {
    vi.useFakeTimers();
    const column = deferred<StoredProjectLocales | null>();
    const read = vi.fn(() => column.promise);
    const source = memoOf(read);

    const answer = source.resolve();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await answer).toEqual(FALLBACK);

    column.resolve(STORED_A);
    await flush();
    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('serves the fallback for a stored list with no locale of the pool, and logs it once, naming the project and the codes', async () => {
    const read = queuedRead({ defaultLocale: NOT_IN_POOL, locales: [NOT_IN_POOL] });
    const source = memoOf(read);

    expect(await source.resolve()).toEqual(FALLBACK);
    clock = 10_000;
    await source.resolve();
    await flush();
    expect(await source.resolve()).toEqual(FALLBACK);
    expect(read).toHaveBeenCalledTimes(2);

    expect(error).toHaveBeenCalledTimes(1);
    const message = String(error.mock.calls[0][0]);
    for (const part of [PROJECT, NOT_IN_POOL, 'supportedLocales']) expect(message).toContain(part);
  });

  it('drops a stored entry outside the pool and keeps the rest', async () => {
    const source = memoOf(queuedRead({ defaultLocale: a, locales: [NOT_IN_POOL, a] }));

    expect(await source.resolve()).toEqual({ defaultLocale: a, locales: [a] });
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain(NOT_IN_POOL);
  });

  it('treats a null answer as no project: warns once, keeps the fallback and reads again', async () => {
    const read = queuedRead(null, null, STORED_A);
    const source = memoOf(read);

    expect(await source.resolve()).toEqual(FALLBACK);
    expect(await source.resolve()).toEqual(FALLBACK);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(2);

    expect(await source.resolve()).toEqual(EFFECTIVE_A);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("keeps one memo per project, keyed by the reader's project id", async () => {
    const source = createProjectLocalesSource({ now });
    const readA = queuedRead(STORED_A);
    const readB = queuedRead(STORED_B);

    expect(await source.resolve(readerOf(PROJECT, readA))).toEqual(EFFECTIVE_A);
    expect(await source.resolve(readerOf(OTHER_PROJECT, readB))).toEqual(EFFECTIVE_B);
    expect(await source.resolve(readerOf(PROJECT, readB))).toEqual(EFFECTIVE_A);
    expect(readA).toHaveBeenCalledTimes(1);
    expect(readB).toHaveBeenCalledTimes(1);
  });

  it("forget drops one project's entry, so its next resolve reads the database, and leaves the others", async () => {
    const source = createProjectLocalesSource({ now });
    const readA = queuedRead(STORED_A, STORED_B);
    const readB = queuedRead(STORED_B);
    await source.resolve(readerOf(PROJECT, readA));
    await source.resolve(readerOf(OTHER_PROJECT, readB));

    source.forget(PROJECT);

    expect(await source.resolve(readerOf(PROJECT, readA))).toEqual(EFFECTIVE_B);
    expect(readA).toHaveBeenCalledTimes(2);
    expect(await source.resolve(readerOf(OTHER_PROJECT, readB))).toEqual(EFFECTIVE_B);
    expect(readB).toHaveBeenCalledTimes(1);
  });

  it('answers each of two interleaved first reads with its own project, whichever settles first', async () => {
    const source = createProjectLocalesSource({ now, firstReadTimeoutMs: 60_000 });
    const columnOfA = deferred<StoredProjectLocales | null>();
    const columnOfB = deferred<StoredProjectLocales | null>();

    const first = source.resolve(readerOf(PROJECT, () => columnOfA.promise));
    const second = source.resolve(readerOf(OTHER_PROJECT, () => columnOfB.promise));
    columnOfB.resolve(STORED_B);
    expect(await second).toEqual(EFFECTIVE_B);
    columnOfA.resolve(STORED_A);
    expect(await first).toEqual(EFFECTIVE_A);
  });
});

/** What a request saw inside the handle: its locals and the i18n scope. */
type Seen = {
  locals: { defaultLocale: string | undefined; locales: ReadonlyArray<string> | undefined };
  scope: { defaultLocale: string; locales: ReadonlyArray<string> };
};

/**
 * Run one request of a project through the handle.
 * @param handle - The handle.
 * @param projectId - The request's project, `undefined` for a request that names none.
 * @returns What the request saw.
 */
async function requestOf(handle: ReturnType<typeof createProjectLocalesHandle>, projectId: string | undefined) {
  const event = { locals: { projectId } } as unknown as RequestEvent;
  let seen: Seen | undefined;
  await handle({
    event,
    resolve: async (resolved) => {
      seen = {
        locals: { defaultLocale: resolved.locals.defaultLocale, locales: resolved.locals.locales },
        scope: { defaultLocale: getDefaultLocale(), locales: [...getProjectLocales()] }
      };
      return new Response('ok');
    }
  });
  return seen!;
}

/** What a request of a project with `value` sees. */
function seenOf(value: { defaultLocale: string; locales: ReadonlyArray<string> }): Seen {
  return { locals: value, scope: value };
}

describe('createProjectLocalesReader', () => {
  it('builds its provider for the project it is given', () => {
    const reader = createProjectLocalesReader('P');

    expect(createDataProvider).toHaveBeenCalledTimes(1);
    expect(createDataProvider.mock.calls[0][0]).toMatchObject({ projectId: 'P' });
    expect(reader.projectId).toBe('P');
  });
});

describe('createProjectLocalesHandle', () => {
  it("puts the request project's default and offered locales on its locals and in its i18n scope", async () => {
    columns.set(PROJECT, Promise.resolve(STORED_A));
    const handle = createProjectLocalesHandle(createProjectLocalesSource({ now }));

    expect(await requestOf(handle, PROJECT)).toEqual(seenOf(EFFECTIVE_A));
  });

  it("serves two interleaved requests of two projects their own project's locales", async () => {
    const handle = createProjectLocalesHandle(createProjectLocalesSource({ now, firstReadTimeoutMs: 60_000 }));
    const columnOfA = deferred<StoredProjectLocales | null>();
    const columnOfB = deferred<StoredProjectLocales | null>();
    columns.set(PROJECT, columnOfA.promise);
    columns.set(OTHER_PROJECT, columnOfB.promise);

    const first = requestOf(handle, PROJECT);
    const second = requestOf(handle, OTHER_PROJECT);
    columnOfB.resolve(STORED_B);
    const seenB = await second;
    columnOfA.resolve(STORED_A);
    const seenA = await first;

    expect(seenA).toEqual(seenOf(EFFECTIVE_A));
    expect(seenB).toEqual(seenOf(EFFECTIVE_B));
    expect(createDataProvider.mock.calls.map(([options]) => options.projectId)).toEqual([PROJECT, OTHER_PROJECT]);
  });

  it('applies the fallback to a request that names no project, building no reader', async () => {
    const source = createProjectLocalesSource({ now });
    const resolve = vi.spyOn(source, 'resolve');
    const createReader = vi.fn((): ProjectLocalesReader | undefined => undefined);

    expect(await requestOf(createProjectLocalesHandle(source), undefined)).toEqual(seenOf(FALLBACK));
    expect(await requestOf(createProjectLocalesHandle(source, createReader), PROJECT)).toEqual(seenOf(FALLBACK));
    expect(createDataProvider).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
  });
});
