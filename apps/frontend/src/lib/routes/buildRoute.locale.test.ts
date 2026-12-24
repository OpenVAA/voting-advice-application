/**
 * `buildRoute` adds the locale prefix by the project's routing: the project's default is served without a prefix and every other offered locale under its own. The runtime is the test stub, whose `getLocale()` answers `en`.
 *
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { setDefaultLocale, setProjectLocales } from '#lib/i18n/init.ts';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { buildRoute } from './buildRoute';

/** The base `resolve` puts in front of a path: empty in a browser, relative to the current page on a server (`paths.relative`). */
const paths = vi.hoisted(() => ({ relativeBase: '' }));

vi.mock('$app/paths', async (importOriginal) => {
  const actual = await importOriginal<{ resolve: (route: string, params?: Record<string, string>) => string }>();
  return {
    resolve: (route: string, params?: Record<string, string>) => `${paths.relativeBase}${actual.resolve(route, params)}`
  };
});

afterEach(() => {
  paths.relativeBase = '';
});

/**
 * Run a callback in an i18n scope routed with a Finnish default offering Finnish, Swedish and English.
 * @param callback - The callback.
 * @returns The callback's result.
 */
function underFinnishDefault<TResult>(callback: () => TResult): TResult {
  return runInI18nScope({ overrides: {} }, () => {
    setDefaultLocale('fi');
    setProjectLocales(['fi', 'sv', 'en']);
    return callback();
  });
}

describe('buildRoute under a Finnish default', () => {
  it('prefixes a locale other than the default', () => {
    expect(underFinnishDefault(() => buildRoute({ route: 'Home', locale: 'en' }))).toBe('/en/');
    expect(underFinnishDefault(() => buildRoute({ route: 'Help', locale: 'sv' }))).toBe('/sv/about');
  });

  it('serves the default without a prefix', () => {
    expect(underFinnishDefault(() => buildRoute({ route: 'Home', locale: 'fi' }))).toBe('/');
    expect(underFinnishDefault(() => buildRoute({ route: 'Help', locale: 'fi' }))).toBe('/about');
  });

  it('keeps the query after the prefix', () => {
    expect(
      underFinnishDefault(() =>
        buildRoute({ route: 'ContestantAppLogin', locale: 'en', redirectTo: 'contestant/profile' })
      )
    ).toBe('/en/contestant/login?redirectTo=contestant%2Fprofile');
  });

  it('uses the current locale when none is given', () => {
    expect(underFinnishDefault(() => buildRoute({ route: 'Help' }))).toBe('/en/about');
  });
});

describe('buildRoute under the default routing (an English default offering the pool)', () => {
  it('serves English without a prefix, as before', () => {
    expect(buildRoute({ route: 'Home', locale: 'en' })).toBe('/');
    expect(buildRoute({ route: 'Help', locale: 'en' })).toBe('/about');
    expect(buildRoute({ route: 'Help' })).toBe('/about');
    expect(buildRoute({ route: 'ContestantAppLogin', locale: 'en', redirectTo: 'contestant/profile' })).toBe(
      '/contestant/login?redirectTo=contestant%2Fprofile'
    );
  });

  it('prefixes another locale of the pool', () => {
    expect(buildRoute({ route: 'Help', locale: 'fi' })).toBe('/fi/about');
  });
});

describe('buildRoute on a server, where resolve answers a path relative to the current page', () => {
  it('answers a path from the root, in the locale', () => {
    paths.relativeBase = '../..';
    expect(buildRoute({ route: 'ContestantAppLogin', locale: 'sv', redirectTo: 'contestant/settings' })).toBe(
      '/sv/contestant/login?redirectTo=contestant%2Fsettings'
    );
    expect(underFinnishDefault(() => buildRoute({ route: 'Help', locale: 'fi' }))).toBe('/about');
    expect(buildRoute({ route: 'Home', locale: 'en' })).toBe('/');
  });

  it('answers a path from the root for a page at the root', () => {
    paths.relativeBase = '.';
    expect(buildRoute({ route: 'Home', locale: 'fi' })).toBe('/fi/');
    expect(buildRoute({ route: 'Help', locale: 'en' })).toBe('/about');
  });
});
