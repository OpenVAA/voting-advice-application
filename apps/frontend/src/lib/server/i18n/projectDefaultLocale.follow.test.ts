/**
 * The project's `default_locale` is the one source of the runtime default: inside a request, the i18n default, the adapters' fallback and the name rule follow the column of the request's project once it names the build's base locale. A later answer naming another locale is refused, and the agreeing value stays in force. Nothing is kept per process: a write outside a request changes nothing, and two requests running at once each read their own default locale and translation overrides.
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
import { getDefaultLocale, locales, setDefaultLocale, setOverrides, t, translateObject } from '#lib/i18n/index.ts';
import { getOverride } from '#lib/i18n/overrides.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { createProjectDefaultLocaleHandle, createProjectDefaultLocaleSource } from './projectDefaultLocale';
import type { RequestEvent } from '@sveltejs/kit';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { ProjectDefaultLocaleReader, ProjectDefaultLocaleSource } from './projectDefaultLocale';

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

/** Every reader of the default, in one list, so the phases assert the same six things. */
function readers(locals: App.Locals): Record<string, unknown> {
  return {
    i18n: getDefaultLocale(),
    translateObject: translateObject({ [a]: a, [b]: b }, 'zz'),
    provider: createDataProvider({ fetch, client: fakeClient, projectId: PROJECT }).defaultLocale,
    writer: createDataWriter({ fetch, client: fakeClient, projectId: PROJECT }).defaultLocale,
    nameRule: requiredNameLocale(),
    locals: locals.defaultLocale
  };
}

function allEqual(value: string): Record<string, unknown> {
  return {
    i18n: value,
    translateObject: value,
    provider: value,
    writer: value,
    nameRule: value,
    locals: value
  };
}

/**
 * Run one request of a project through the handle.
 * @param handle - The handle.
 * @param during - What the request does inside its scope, with its locals.
 * @param projectId - The request's project.
 * @returns What `during` answered.
 */
async function request<TResult>(
  handle: ReturnType<typeof createProjectDefaultLocaleHandle>,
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

it('follows projects.default_locale while it names the base locale, and keeps that value when the column later disagrees', async () => {
  let column: string | null = a;
  const source = createProjectDefaultLocaleSource({ now: () => clock, baseLocale: a });
  const reader: ProjectDefaultLocaleReader = { projectId: PROJECT, getProjectDefaultLocale: async () => column };
  const handle = createProjectDefaultLocaleHandle(source, () => reader);

  expect(await request(handle, readers)).toEqual(allEqual(a));

  column = b;
  clock = 61_000;
  await request(handle, () => undefined);
  for (let i = 0; i < 5; i++) await Promise.resolve();

  expect(await request(handle, readers)).toEqual(allEqual(a));
  expect(source.disagreement(PROJECT)).toContain(`"${b}"`);
});

it('keeps nothing per process: a write outside a request changes no request, and the default reverts outside one', async () => {
  const source = createProjectDefaultLocaleSource({ now: () => clock, baseLocale: a });
  const handle = createProjectDefaultLocaleHandle(source, () => ({
    projectId: PROJECT,
    getProjectDefaultLocale: async () => a
  }));

  expect(await request(handle, readers)).toEqual(allEqual(a));
  expect(getDefaultLocale()).toBe(fallback);

  setDefaultLocale(b);
  setOverrides(getLocale(), { dynamic: { appName: 'Stray' } });
  expect(getDefaultLocale()).toBe(fallback);
  expect(await request(handle, readers)).toEqual(allEqual(a));
  expect(await request(handle, () => getOverride(KEY))).toBeUndefined();
});

it('gives two interleaved requests of two projects their own default locale and translation overrides', async () => {
  const defaults: Record<string, string> = { [PROJECT]: a, [OTHER_PROJECT]: b };
  const source: ProjectDefaultLocaleSource = {
    resolve: async (reader) => defaults[reader.projectId],
    disagreement: () => undefined
  };
  const handle = createProjectDefaultLocaleHandle(source, (event) => ({
    projectId: event.locals.projectId!,
    getProjectDefaultLocale: async () => null
  }));

  // Each request writes its overrides, then waits until the other has written its own before it reads.
  let releaseFirst!: () => void;
  const firstMayRead = new Promise<void>((resolve) => (releaseFirst = resolve));
  async function during(name: string, wait: Promise<void> | undefined) {
    setOverrides(getLocale(), name === 'first' ? { dynamic: { appName: 'First project' } } : {});
    await wait;
    return {
      defaultLocale: getDefaultLocale(),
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

  expect(await second).toEqual({ defaultLocale: b, translateObject: b, appName: KEY });
  expect(await first).toEqual({ defaultLocale: a, translateObject: a, appName: 'First project' });
});
