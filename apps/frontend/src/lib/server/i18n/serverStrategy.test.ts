/**
 * The server half of the run-time locale strategy: registered once, it answers a request's locale from the request's i18n scope, and nothing outside one.
 *
 * @vitest-environment node
 */

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { runInI18nScope } from './requestScope';
import { registerServerProjectStrategy } from './serverStrategy';
import type { I18nScope } from '#lib/i18n/scope.ts';

const define = vi.hoisted(() => vi.fn());

vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  defineCustomServerStrategy: define
}));

type ServerHandler = { getLocale: (request?: Request) => string | undefined };

const FINNISH: I18nScope = { defaultLocale: 'fi', locales: ['fi', 'en'], overrides: {} };

/** The registrations made before the first case, kept apart from the mock, whose calls Vitest clears before each case. */
let registrations: Array<Array<unknown>> = [];
let registeredHandler: ServerHandler | undefined;

beforeAll(() => {
  registerServerProjectStrategy();
  registerServerProjectStrategy();
  registrations = [...define.mock.calls];
  registeredHandler = registrations[0]?.[1] as ServerHandler | undefined;
});

/** The handler the module registered. */
function handler(): ServerHandler {
  if (!registeredHandler) throw new Error('The strategy was not registered.');
  return registeredHandler;
}

describe('registerServerProjectStrategy', () => {
  it('registers custom-project once, however often it is called', () => {
    expect(registrations).toHaveLength(1);
    expect(registrations[0][0]).toBe('custom-project');
  });
});

describe('the registered strategy', () => {
  it.each([
    ['http://h/en/x', 'en'],
    ['http://h/x', 'fi'],
    ['http://h/fi/x', 'fi'],
    ['http://h/sv/x', 'fi']
  ])('answers %s with %s inside a scope carrying locales', (url, locale) => {
    expect(runInI18nScope(FINNISH, () => handler().getLocale(new Request(url)))).toBe(locale);
  });

  it('answers undefined with no request', () => {
    expect(runInI18nScope(FINNISH, () => handler().getLocale(undefined))).toBeUndefined();
  });

  it('answers undefined outside any scope', () => {
    expect(handler().getLocale(new Request('http://h/en/x'))).toBeUndefined();
  });

  it('answers undefined in a scope without locales', () => {
    expect(
      runInI18nScope({ defaultLocale: 'fi', overrides: {} }, () => handler().getLocale(new Request('http://h/en/x')))
    ).toBeUndefined();
  });
});
