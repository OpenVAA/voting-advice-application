/**
 * The project's `default_locale` is the one source of the runtime default: the i18n default, the adapters' fallback and the name rule follow the column once it names the build's base locale. A later answer naming another locale is refused, and the agreeing value stays in force, even when a stray write lands between two requests.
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

/** Every reader of the default, in one list, so the two phases assert the same six things. */
function readers(locals: App.Locals): Record<string, unknown> {
  return {
    i18n: getDefaultLocale(),
    translateObject: translateObject({ [a]: a, [b]: b }, 'zz'),
    provider: createDataProvider({ fetch, client: fakeClient }).defaultLocale,
    writer: createDataWriter({ fetch, client: fakeClient }).defaultLocale,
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

it('follows projects.default_locale while it names the base locale, and keeps that value when the column later disagrees', async () => {
  let column: string | null = a;
  const source = createProjectDefaultLocaleSource({ read: async () => column, now: () => clock, baseLocale: a });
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
  // A stray write of the refused value between two requests.
  setDefaultLocale(b);

  expect(readers(await request())).toEqual(allEqual(a));
  expect(source.disagreement()).toContain(`"${b}"`);
});
