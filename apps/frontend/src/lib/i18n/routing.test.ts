/**
 * Locale routing against a project's own default and offered locales. The runtime is the test stub, which compiles `en, fi, sv, da, et, fr, lb`.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { locales as pool, setDefaultLocale, setProjectLocales } from './init';
import {
  currentLocaleRouting,
  localeOfPath,
  localePrefixOf,
  localePrefixRedirectTarget,
  localizeHref,
  prefixedHref
} from './routing';
import type { LocaleRouting } from './routing';

/** A Finnish default offering Swedish and English. */
const F: LocaleRouting = { defaultLocale: 'fi', locales: ['fi', 'sv', 'en'] };
/** A Swedish default offering English. */
const B: LocaleRouting = { defaultLocale: 'sv', locales: ['sv', 'en'] };
/** An English default offering the pool. */
const EN: LocaleRouting = { defaultLocale: 'en', locales: pool };

function target(method: string, path: string, routing: LocaleRouting): string | undefined {
  return localePrefixRedirectTarget(new URL(path, 'http://localhost'), method, routing);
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

describe('localizeHref under an English default offering the pool', () => {
  it.each([
    ['/', 'en', '/'],
    ['/', 'fi', '/fi/'],
    ['/about', 'en', '/about'],
    ['/about', 'fi', '/fi/about'],
    ['/about?q=1', 'fi', '/fi/about?q=1'],
    ['/about#h', 'fi', '/fi/about#h'],
    ['/fi/about', 'fi', '/fi/about'],
    ['/fi/about', 'sv', '/sv/about'],
    ['/fi/about', 'en', '/about'],
    ['/en/about?q=1', 'en', '/about?q=1'],
    ['/fi', 'fi', '/fi/'],
    ['/finland', 'fi', '/fi/finland']
  ])('%s in %s is %s', (href, locale, expected) => {
    expect(localizeHref(href, { locale, routing: EN })).toBe(expected);
  });
});

describe('prefixedHref', () => {
  it.each([
    ['/admin', 'en', '/en/admin'],
    ['/admin', 'fi', '/fi/admin'],
    ['/fi/admin', 'en', '/en/admin'],
    ['/en/admin', 'en', '/en/admin'],
    ['/', 'en', '/en/'],
    ['/finland', 'en', '/en/finland'],
    [
      '/admin/00000000-0000-0000-0000-000000000001/support?ticket=00000000-0000-0000-0000-000000000002#h',
      'en',
      '/en/admin/00000000-0000-0000-0000-000000000001/support?ticket=00000000-0000-0000-0000-000000000002#h'
    ]
  ])('%s in %s is %s, the default locale named too', (href, locale, expected) => {
    expect(prefixedHref(href, locale)).toBe(expected);
  });

  it('is served as named by a project that offers the locale, and redirected to the unprefixed path by one that has it as its default or does not offer it', () => {
    const href = prefixedHref('/admin', 'en');
    expect(target('GET', href, F)).toBeUndefined();
    expect(target('GET', href, EN)).toBe('/admin');
    expect(target('GET', href, { defaultLocale: 'fi', locales: ['fi', 'sv'] })).toBe('/admin');
  });
});
