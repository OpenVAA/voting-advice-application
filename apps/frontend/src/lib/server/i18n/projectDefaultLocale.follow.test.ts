/**
 * The project's `default_locale` is the one source of the runtime default: when the column's answer changes, the i18n default, the adapters' fallback and the name rule follow it, after the memo's window, even when a stale write lands between two requests.
 *
 * Only the read of the column is faked; `#lib/i18n/index.ts`, the adapter factories and the name rule are the real modules.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDataProvider, resolveAdapterConfig } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { requiredNameLocale } from '#lib/contestant/utils/nameRule.ts';
import { getDefaultLocale, locales, setDefaultLocale, translateObject } from '#lib/i18n/index.ts';
import { createProjectDefaultLocaleHandle, createProjectDefaultLocaleSource } from './projectDefaultLocale';
import type { RequestEvent } from '@sveltejs/kit';

const fallback = getDefaultLocale();
const [a, b] = locales.filter((locale) => locale !== fallback);

/** A stand-in client; the adapters only hold it. */
const fakeClient = { id: 'fake' } as unknown as never;

let clock = 0;

beforeEach(() => {
  clock = 0;
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  setDefaultLocale(null);
  vi.restoreAllMocks();
});

/** Every reader of the default, in one list, so the two phases assert the same seven things. */
function readers(locals: App.Locals): Record<string, unknown> {
  return {
    i18n: getDefaultLocale(),
    translateObject: translateObject({ [a]: a, [b]: b }, 'zz'),
    provider: createDataProvider({ fetch, client: fakeClient }).defaultLocale,
    writer: createDataWriter({ fetch, client: fakeClient }).defaultLocale,
    config: resolveAdapterConfig({ fetch, locals: { supabase: fakeClient } }).defaultLocale,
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
    config: value,
    nameRule: value,
    locals: value
  };
}

it("follows projects.default_locale: the i18n default, the adapters' fallback and the name rule", async () => {
  let column: string | null = a;
  const source = createProjectDefaultLocaleSource({ read: async () => column, now: () => clock, baseLocale: fallback });
  const handle = createProjectDefaultLocaleHandle(source);

  async function request(): Promise<App.Locals> {
    const event = { locals: {} } as unknown as RequestEvent;
    await handle({ event, resolve: async () => new Response('ok') });
    return event.locals;
  }

  expect(readers(await request())).toEqual(allEqual(a));

  column = b;
  clock = 61_000;
  await request();
  for (let i = 0; i < 5; i++) await Promise.resolve();
  // The request's SSR load writing the value its handle saw.
  setDefaultLocale(a);

  expect(readers(await request())).toEqual(allEqual(b));
});
