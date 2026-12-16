/**
 * The project's locale columns are the one source of the runtime default and offered locales: inside a request, the i18n default, the offered list, the adapters' fallback and the name rule follow the columns of the request's project, whatever locale the default names. Nothing is kept per process: a write outside a request changes nothing, and two requests running at once each read their own locales and translation overrides.
 *
 * Only the read of the column is faked; `#lib/i18n/index.ts`, the adapter factories and the name rule are the real modules.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { requiredNameLocale } from '#lib/contestant/utils/nameRule.ts';
import {
  getDefaultLocale,
  getProjectLocales,
  locales,
  setDefaultLocale,
  setOverrides,
  setProjectLocales,
  t,
  translateObject
} from '#lib/i18n/index.ts';
import { getOverride } from '#lib/i18n/overrides.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { createProjectLocalesHandle, createProjectLocalesSource } from './projectLocales';
import type { RequestEvent } from '@sveltejs/kit';
import type { StoredProjectLocales } from '#lib/i18n/projectLocales.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { ProjectLocalesReader, ProjectLocalesSource } from './projectLocales';

const fallback = getDefaultLocale();
const [a, b] = locales.filter((locale) => locale !== fallback);
const PROJECT = '00000000-0000-0000-0000-000000000001';
const OTHER_PROJECT = '00000000-0000-0000-0000-000000000002';
const KEY = 'dynamic.appName' as TranslationKey;

/** A stand-in client; the adapters only hold it. */
const fakeClient = { id: 'fake' } as unknown as never;

let clock = 0;

beforeEach(() => {
  clock = 0;
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Every reader of the default and the offered locales, in one list, so the phases assert the same things. */
function readers(locals: App.Locals): Record<string, unknown> {
  return {
    i18n: getDefaultLocale(),
    translateObject: translateObject({ [a]: a, [b]: b }, 'zz'),
    provider: createDataProvider({ fetch, client: fakeClient, projectId: PROJECT }).defaultLocale,
    writer: createDataWriter({ fetch, client: fakeClient, projectId: PROJECT }).defaultLocale,
    nameRule: requiredNameLocale(),
    locals: locals.defaultLocale,
    offered: [...getProjectLocales()],
    offeredLocals: locals.locales
  };
}

function allEqual(value: string, offered: ReadonlyArray<string>): Record<string, unknown> {
  return {
    i18n: value,
    translateObject: value,
    provider: value,
    writer: value,
    nameRule: value,
    locals: value,
    offered,
    offeredLocals: offered
  };
}

/** The pool's locales among `list`, in pool order. */
function inPoolOrder(...list: Array<string>): Array<string> {
  return locales.filter((locale) => list.includes(locale));
}

/**
 * Run one request of a project through the handle.
 * @param handle - The handle.
 * @param during - What the request does inside its scope, with its locals.
 * @param projectId - The request's project.
 * @returns What `during` answered.
 */
async function request<TResult>(
  handle: ReturnType<typeof createProjectLocalesHandle>,
  during: (locals: App.Locals) => TResult | Promise<TResult>,
  projectId: string = PROJECT
): Promise<TResult> {
  const event = { locals: { projectId } } as unknown as RequestEvent;
  let result: TResult | undefined;
  await handle({
    event,
    resolve: async () => {
      result = await during(event.locals);
      return new Response('ok');
    }
  });
  return result as TResult;
}

it("follows the project's locale columns after the window, whatever locale the default names", async () => {
  let columns: StoredProjectLocales | null = { defaultLocale: a, locales: [a, fallback] };
  const source = createProjectLocalesSource({ now: () => clock });
  const reader: ProjectLocalesReader = { projectId: PROJECT, getProjectLocaleSettings: async () => columns };
  const handle = createProjectLocalesHandle(source, () => reader);

  expect(await request(handle, readers)).toEqual(allEqual(a, inPoolOrder(a, fallback)));

  columns = { defaultLocale: b, locales: [b, a] };
  clock = 11_000;
  await request(handle, () => undefined);
  for (let i = 0; i < 5; i++) await Promise.resolve();

  expect(await request(handle, readers)).toEqual(allEqual(b, inPoolOrder(a, b)));
});

it('keeps nothing per process: a write outside a request changes no request, and the locales revert outside one', async () => {
  const source = createProjectLocalesSource({ now: () => clock });
  const handle = createProjectLocalesHandle(source, () => ({
    projectId: PROJECT,
    getProjectLocaleSettings: async () => ({ defaultLocale: a, locales: [a] })
  }));

  expect(await request(handle, readers)).toEqual(allEqual(a, [a]));
  expect(getDefaultLocale()).toBe(fallback);
  expect(getProjectLocales()).toEqual(locales);

  setDefaultLocale(b);
  setProjectLocales([b]);
  setOverrides(getLocale(), { dynamic: { appName: 'Stray' } });
  expect(getDefaultLocale()).toBe(fallback);
  expect(getProjectLocales()).toEqual(locales);
  expect(await request(handle, readers)).toEqual(allEqual(a, [a]));
  expect(await request(handle, () => getOverride(KEY))).toBeUndefined();
});

it('gives two interleaved requests of two projects their own locales and translation overrides', async () => {
  const values: Record<string, { defaultLocale: string; locales: Array<string> }> = {
    [PROJECT]: { defaultLocale: a, locales: [a] },
    [OTHER_PROJECT]: { defaultLocale: b, locales: [b] }
  };
  const source: ProjectLocalesSource = {
    resolve: async (reader) => values[reader.projectId],
    forget: () => undefined
  };
  const handle = createProjectLocalesHandle(source, (event) => ({
    projectId: event.locals.projectId!,
    getProjectLocaleSettings: async () => null
  }));

  // Each request writes its overrides, then waits until the other has written its own before it reads.
  let releaseFirst!: () => void;
  const firstMayRead = new Promise<void>((resolve) => (releaseFirst = resolve));
  async function during(name: string, wait: Promise<void> | undefined) {
    setOverrides(getLocale(), name === 'first' ? { dynamic: { appName: 'First project' } } : {});
    await wait;
    return {
      defaultLocale: getDefaultLocale(),
      offered: [...getProjectLocales()],
      translateObject: translateObject({ [a]: a, [b]: b }, 'zz'),
      appName: t(KEY)
    };
  }

  const first = request(handle, () => during('first', firstMayRead), PROJECT);
  const second = request(
    handle,
    async () => {
      const seen = await during('second', undefined);
      releaseFirst();
      return seen;
    },
    OTHER_PROJECT
  );

  expect(await second).toEqual({ defaultLocale: b, offered: [b], translateObject: b, appName: KEY });
  expect(await first).toEqual({ defaultLocale: a, offered: [a], translateObject: a, appName: 'First project' });
});
