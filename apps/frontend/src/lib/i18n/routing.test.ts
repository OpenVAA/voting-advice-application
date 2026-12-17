/**
 * Locale routing against a project's own default and offered locales. The runtime is the test stub, which compiles `en, fi, sv, da, et, fr, lb`.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { locales as compiledLocales } from '#lib/paraglide/runtime.js';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { locales as pool, setDefaultLocale, setProjectLocales } from './init';
import {
  currentLocaleRouting,
  localeOfPath,
  localePrefixOf,
  localePrefixRedirectTarget,
  localizeHref
} from './routing';
import type { LocaleRouting } from './routing';

/** A Finnish default offering Swedish and English. */
const F: LocaleRouting = { defaultLocale: 'fi', locales: ['fi', 'sv', 'en'] };
/** A Swedish default offering English. */
const B: LocaleRouting = { defaultLocale: 'sv', locales: ['sv', 'en'] };
/** An English default offering the pool. */
const EN: LocaleRouting = { defaultLocale: 'en', locales: pool };

function target(method: string, path: string, routing: LocaleRouting, basePath?: string): string | undefined {
  return localePrefixRedirectTarget(new URL(path, 'http://localhost'), method, routing, basePath);
}

describe('localePrefixOf', () => {
  it.each([
    ['/fi/about', 'fi'],
    ['/fi', 'fi'],
    ['/finland', undefined],
    ['/', undefined],
    ['//fi/x', 'fi'],
    ['/SV/results', 'sv'],
    ['/Fi', 'fi']
  ])('%s has the prefix %s', (path, expected) => {
    expect(localePrefixOf(path)).toBe(expected);
  });
});

describe('a locale prefix in another letter case', () => {
  it('is read as the locale it names', () => {
    expect(localeOfPath('/SV/x', F)).toBe('sv');
    expect(localeOfPath('/FI/x', EN)).toBe('fi');
  });

  it.each([
    ['GET', '/SV/x?q=1', F, '/sv/x?q=1'],
    ['GET', '/En', F, '/en/'],
    ['GET', '/FI/about', F, '/about'],
    ['GET', '/DA/about', F, '/about'],
    ['GET', '/SV/x', B, '/x']
  ])('%s %s lands on %s', (method, path, routing, expected) => {
    expect(target(method, path, routing)).toBe(expected);
  });

  it('is stripped when a href is localized', () => {
    expect(localizeHref('/SV/results', { locale: 'en', routing: F })).toBe('/en/results');
    expect(localizeHref('/SV/results', { locale: 'fi', routing: F })).toBe('/results');
  });
});

describe('localeOfPath', () => {
  it.each([
    ['/', 'fi'],
    ['/about', 'fi'],
    ['/en/about', 'en'],
    ['/sv/x', 'sv'],
    ['/da/about', 'fi'],
    ['/finland', 'fi']
  ])('under a Finnish default, %s is in %s', (path, expected) => {
    expect(localeOfPath(path, F)).toBe(expected);
  });

  it('answers the default for a prefix the project does not offer', () => {
    expect(localeOfPath('/fi/x', B)).toBe('sv');
  });
});

describe('localePrefixRedirectTarget under a Finnish default', () => {
  it.each([
    ['GET', '/fi', '/'],
    ['GET', '/fi/about?q=1', '/about?q=1'],
    ['GET', '/da/about', '/about'],
    ['GET', '/fr', '/'],
    ['HEAD', '/fi/about', '/about']
  ])('%s %s lands on %s', (method, path, expected) => {
    expect(target(method, path, F)).toBe(expected);
  });

  it.each([
    ['GET', '/en/about'],
    ['GET', '/finland'],
    ['GET', '/'],
    ['POST', '/fi/about']
  ])('%s %s is not redirected', (method, path) => {
    expect(target(method, path, F)).toBeUndefined();
  });

  it('never answers a protocol-relative target', () => {
    expect(target('GET', '/fi//evil.example/x', F)).toBe('/evil.example/x');
  });
});

describe('localePrefixRedirectTarget under an English default offering the pool', () => {
  it.each([
    ['GET', '/en/intro?x=1', '/intro?x=1'],
    ['GET', '/en', '/'],
    ['GET', '/en/', '/'],
    ['HEAD', '/en/results', '/results'],
    ['GET', '/en/en/x', '/en/x'],
    ['GET', '/en/x', '/x']
  ])('%s %s lands on %s', (method, path, expected) => {
    expect(target(method, path, EN)).toBe(expected);
  });

  it.each([
    ['POST', '/en/contestant/login'],
    ['GET', '/english'],
    ['GET', '/sv/intro'],
    ['GET', '/fi/x'],
    ['GET', '/'],
    ['GET', '/intro']
  ])('%s %s is not redirected', (method, path) => {
    expect(target(method, path, EN)).toBeUndefined();
  });

  it('never answers a protocol-relative target', () => {
    expect(target('GET', '/en//evil.example/x', EN)).toBe('/evil.example/x');
  });
});

describe('localePrefixRedirectTarget under a base path', () => {
  it('keeps the base path and drops the locale segment', () => {
    expect(target('GET', '/vaa/fi/x', F, '/vaa')).toBe('/vaa/x');
    expect(target('GET', '/vaa/fi', F, '/vaa')).toBe('/vaa/');
  });

  it('does not redirect a prefix outside the base path', () => {
    expect(target('GET', '/fi/x', F, '/vaa')).toBeUndefined();
  });
});

describe('localizeHref under a Finnish default', () => {
  it.each([
    ['/about', 'en', '/en/about'],
    ['/about', 'fi', '/about'],
    ['/en/about?q=1#h', 'fi', '/about?q=1#h'],
    ['/', 'sv', '/sv/'],
    ['https://example.org/x', 'en', 'https://example.org/x']
  ])('%s in %s is %s', (href, locale, expected) => {
    expect(localizeHref(href, { locale, routing: F })).toBe(expected);
  });

  it("reads the current locale and the scope's routing when given neither", () => {
    runInI18nScope({ overrides: {} }, () => {
      setDefaultLocale('fi');
      setProjectLocales(['fi', 'en']);
      expect(currentLocaleRouting()).toEqual({ defaultLocale: 'fi', locales: ['fi', 'en'] });
      // The stubbed runtime's current locale is `en`.
      expect(localizeHref('/about')).toBe('/en/about');
      expect(localizeHref('/en/about', { locale: 'fi' })).toBe('/about');
    });
  });
});

/**
 * Paraglide's own `localizeHref` under the base locale `en`, per href in the order of the compiled locales, except three hrefs that are already prefixed, answered in their canonical form.
 */
const PARAGLIDE_EQUIVALENCE: Array<[string, Array<string>]> = [
  ['/', ['/', '/fi/', '/sv/', '/da/', '/et/', '/fr/', '/lb/']],
  ['/about', ['/about', '/fi/about', '/sv/about', '/da/about', '/et/about', '/fr/about', '/lb/about']],
  [
    '/about?q=1',
    ['/about?q=1', '/fi/about?q=1', '/sv/about?q=1', '/da/about?q=1', '/et/about?q=1', '/fr/about?q=1', '/lb/about?q=1']
  ],
  ['/about#h', ['/about#h', '/fi/about#h', '/sv/about#h', '/da/about#h', '/et/about#h', '/fr/about#h', '/lb/about#h']],
  [
    '/results/candidate/1',
    [
      '/results/candidate/1',
      '/fi/results/candidate/1',
      '/sv/results/candidate/1',
      '/da/results/candidate/1',
      '/et/results/candidate/1',
      '/fr/results/candidate/1',
      '/lb/results/candidate/1'
    ]
  ],
  ['/fi', ['/', '/fi/' /* canonical: Paraglide answers '/fi' */, '/sv/', '/da/', '/et/', '/fr/', '/lb/']],
  ['/fi/about', ['/about', '/fi/about', '/sv/about', '/da/about', '/et/about', '/fr/about', '/lb/about']],
  [
    '/en/about?q=1',
    [
      '/about?q=1' /* canonical: Paraglide answers '/en/about?q=1' */,
      '/fi/about?q=1',
      '/sv/about?q=1',
      '/da/about?q=1',
      '/et/about?q=1',
      '/fr/about?q=1',
      '/lb/about?q=1'
    ]
  ],
  [
    '/sv/results',
    ['/results', '/fi/results', '/sv/results', '/da/results', '/et/results', '/fr/results', '/lb/results']
  ],
  ['/da', ['/', '/fi/', '/sv/', '/da/' /* canonical: Paraglide answers '/da' */, '/et/', '/fr/', '/lb/']],
  ['/finland', ['/finland', '/fi/finland', '/sv/finland', '/da/finland', '/et/finland', '/fr/finland', '/lb/finland']],
  [
    '/contestant/login?next=%2Fx',
    [
      '/contestant/login?next=%2Fx',
      '/fi/contestant/login?next=%2Fx',
      '/sv/contestant/login?next=%2Fx',
      '/da/contestant/login?next=%2Fx',
      '/et/contestant/login?next=%2Fx',
      '/fr/contestant/login?next=%2Fx',
      '/lb/contestant/login?next=%2Fx'
    ]
  ]
];

describe('localizeHref under an English default offering every compiled locale', () => {
  const routing: LocaleRouting = { defaultLocale: 'en', locales: compiledLocales };
  const cases = PARAGLIDE_EQUIVALENCE.flatMap(([href, expected]) =>
    compiledLocales.map((locale, i) => [href, locale, expected[i]] as const)
  );

  it('covers twelve hrefs in seven locales', () => {
    expect(cases).toHaveLength(84);
  });

  it.each(cases)('%s in %s is %s', (href, locale, expected) => {
    expect(localizeHref(href, { locale, routing })).toBe(expected);
  });
});
