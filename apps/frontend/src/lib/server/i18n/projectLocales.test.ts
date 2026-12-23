/**
 * The server's memo of each project's locale columns: its windows and bounds, the stored list narrowed to the pool, the static fallback marked as not known, and `forget`. The memo's shared behaviour is tested with `createProjectMemo`.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDefaultLocale, getFallbackDefaultLocale, getProjectLocales, locales } from '#lib/i18n/index.ts';
import { createProjectLocalesHandle, createProjectLocalesSource } from './projectLocales';
import type { RequestEvent } from '@sveltejs/kit';
import type { MockInstance } from 'vitest';
import type { EffectiveProjectLocales, StoredProjectLocales } from '#lib/i18n/projectLocales.ts';

type ColumnRead = () => Promise<StoredProjectLocales | null>;

// The default read's provider is replaced: each project's columns are read with a function a case sets, so a case decides what they hold and the order the reads settle in.
const { createDataProvider, columns } = vi.hoisted(() => ({
  createDataProvider: vi.fn(),
  columns: new Map<string, ColumnRead>()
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
const FALLBACK: EffectiveProjectLocales = { defaultLocale: fallback, locales: [...locales] };
/** A project offering `a` and the fallback, with `a` as its default. */
const STORED_A: StoredProjectLocales = { defaultLocale: a, locales: [a, fallback] };
const EFFECTIVE_A: EffectiveProjectLocales = { defaultLocale: a, locales: inPoolOrder(a, fallback) };
/** A project offering `b` alone. */
const STORED_B: StoredProjectLocales = { defaultLocale: b, locales: [b] };
const EFFECTIVE_B: EffectiveProjectLocales = { defaultLocale: b, locales: [b] };

let clock = 0;
function now(): number {
  return clock;
}
let warn: MockInstance<typeof log.warn>;
let error: MockInstance<typeof log.error>;

/** What the memo answers for a project whose locales are `value`. */
function known(value: EffectiveProjectLocales) {
  return { ...value, known: true };
}

/** What the memo answers for a project whose locales have never been read. */
const UNKNOWN = { ...FALLBACK, known: false };

/** Let the background read started by the last `resolve()` settle. */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

beforeEach(() => {
  clock = 0;
  createDataProvider.mockImplementation(({ projectId }: { projectId: string }) => ({
    getProjectLocaleSettings: () => columns.get(projectId)?.() ?? Promise.resolve(null)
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
  it('keeps a read value 10 s, then answers it at once while one background read refreshes it', async () => {
    const read = vi.fn(async () => EFFECTIVE_B).mockResolvedValueOnce(EFFECTIVE_A);
    const source = createProjectLocalesSource({ read, now });

    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    clock = 9_999;
    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    expect(read).toHaveBeenCalledTimes(1);

    clock = 10_000;
    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    await flush();
    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_B));
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('answers the fallback, marked as not known, when the first read does not settle within 2 s, and the value once it settles', async () => {
    vi.useFakeTimers();
    const answer = Promise.withResolvers<EffectiveProjectLocales>();
    const read = vi.fn(() => answer.promise);
    const source = createProjectLocalesSource({ read, now });

    const pending = source.resolve(PROJECT);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await pending).toEqual(UNKNOWN);

    answer.resolve(EFFECTIVE_A);
    await flush();
    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('aborts a read that has run for 5 s, and the next resolve reads again', async () => {
    vi.useFakeTimers();
    const signals = new Array<AbortSignal>();
    const read = vi.fn((_projectId: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<EffectiveProjectLocales>(() => undefined);
    });
    const source = createProjectLocalesSource({ read, now });

    void source.resolve(PROJECT);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(signals[0].aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0].aborted).toBe(true);

    read.mockResolvedValueOnce(EFFECTIVE_A);
    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
  });

  it("forget drops one project's entry, so its next resolve reads again, and leaves the others", async () => {
    const read = vi.fn(async (projectId: string) => (projectId === PROJECT ? EFFECTIVE_A : EFFECTIVE_B));
    const source = createProjectLocalesSource({ read, now });
    await source.resolve(PROJECT);
    await source.resolve(OTHER_PROJECT);

    source.forget(PROJECT);

    await source.resolve(PROJECT);
    expect(await source.resolve(OTHER_PROJECT)).toEqual(known(EFFECTIVE_B));
    expect(read.mock.calls.map(([projectId]) => projectId)).toEqual([PROJECT, OTHER_PROJECT, PROJECT]);
  });
});

describe("the default read of a project's columns", () => {
  it("answers the project's default and its offered locales in pool order, through a provider built for the project", async () => {
    columns.set(PROJECT, async () => STORED_A);
    const source = createProjectLocalesSource({ now });

    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    expect(createDataProvider.mock.calls.map(([options]) => options.projectId)).toEqual([PROJECT]);
  });

  it("serves a default other than the build's base locale, logging nothing", async () => {
    expect(a).not.toBe(fallback);
    columns.set(PROJECT, async () => ({ defaultLocale: a, locales: null }));
    const source = createProjectLocalesSource({ now });

    expect(await source.resolve(PROJECT)).toEqual(known({ defaultLocale: a, locales: [...locales] }));
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('serves the whole pool for a stored list with no locale of the pool, and logs it once, naming the project and the codes', async () => {
    const read = vi.fn<ColumnRead>(async () => ({ defaultLocale: NOT_IN_POOL, locales: [NOT_IN_POOL] }));
    columns.set(PROJECT, read);
    const source = createProjectLocalesSource({ now });

    expect(await source.resolve(PROJECT)).toEqual(known(FALLBACK));
    clock = 10_000;
    await source.resolve(PROJECT);
    await flush();
    expect(await source.resolve(PROJECT)).toEqual(known(FALLBACK));
    expect(read).toHaveBeenCalledTimes(2);

    expect(error).toHaveBeenCalledTimes(1);
    const message = String(error.mock.calls[0][0]);
    for (const part of [PROJECT, NOT_IN_POOL, 'supportedLocales']) expect(message).toContain(part);
  });

  it('drops a stored entry outside the pool and keeps the rest', async () => {
    columns.set(PROJECT, async () => ({ defaultLocale: a, locales: [NOT_IN_POOL, a] }));
    const source = createProjectLocalesSource({ now });

    expect(await source.resolve(PROJECT)).toEqual(known({ defaultLocale: a, locales: [a] }));
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0][0])).toContain(NOT_IN_POOL);
  });

  it('treats a null answer as no project: warns once, answers the fallback as not known and reads again', async () => {
    const read = vi
      .fn<ColumnRead>(async () => STORED_A)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    columns.set(PROJECT, read);
    const source = createProjectLocalesSource({ now });

    expect(await source.resolve(PROJECT)).toEqual(UNKNOWN);
    expect(await source.resolve(PROJECT)).toEqual(UNKNOWN);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(2);

    expect(await source.resolve(PROJECT)).toEqual(known(EFFECTIVE_A));
    expect(read).toHaveBeenCalledTimes(3);
  });
});

/** What a request saw inside the handle: its locals and the i18n scope. */
type Seen = {
  locals: { defaultLocale: string | undefined; locales: ReadonlyArray<string> | undefined; localesKnown: boolean };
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
        locals: {
          defaultLocale: resolved.locals.defaultLocale,
          locales: resolved.locals.locales,
          localesKnown: resolved.locals.localesKnown
        },
        scope: { defaultLocale: getDefaultLocale(), locales: [...getProjectLocales()] }
      };
      return new Response('ok');
    }
  });
  return seen!;
}

/** What a request of a project with `value` sees. */
function seenOf(value: EffectiveProjectLocales, localesKnown = true): Seen {
  return { locals: { ...value, localesKnown }, scope: value };
}

describe('createProjectLocalesHandle', () => {
  it("puts the request project's default and offered locales on its locals and in its i18n scope", async () => {
    columns.set(PROJECT, async () => STORED_A);
    const handle = createProjectLocalesHandle(createProjectLocalesSource({ now }));

    expect(await requestOf(handle, PROJECT)).toEqual(seenOf(EFFECTIVE_A));
  });

  it("serves two interleaved requests of two projects their own project's locales", async () => {
    const handle = createProjectLocalesHandle(createProjectLocalesSource({ now, firstReadTimeoutMs: 60_000 }));
    const columnOfA = Promise.withResolvers<StoredProjectLocales | null>();
    const columnOfB = Promise.withResolvers<StoredProjectLocales | null>();
    columns.set(PROJECT, () => columnOfA.promise);
    columns.set(OTHER_PROJECT, () => columnOfB.promise);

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

  it('marks the fallback as not known for a project whose locales could not be read', async () => {
    const handle = createProjectLocalesHandle(createProjectLocalesSource({ now }));

    expect(await requestOf(handle, PROJECT)).toEqual(seenOf(FALLBACK, false));
  });

  it('applies the fallback as known to a request that names no project, making no read', async () => {
    const source = createProjectLocalesSource({ now });
    const resolve = vi.spyOn(source, 'resolve');

    expect(await requestOf(createProjectLocalesHandle(source), undefined)).toEqual(seenOf(FALLBACK));
    expect(createDataProvider).not.toHaveBeenCalled();
    expect(resolve).not.toHaveBeenCalled();
  });
});
