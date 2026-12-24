/**
 * The run-time locale strategy's universal half: the routing an HTML root publishes, the browser scope seeded from it, and the locale of a URL under the current scope.
 *
 * No server storage is installed here, so the scope is the module's, as in a browser tab.
 *
 * @vitest-environment node
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { getDefaultLocale, getProjectLocales, setDefaultLocale, setProjectLocales } from './init';
import { projectLocaleOfUrl, readHtmlLocaleRouting, seedBrowserLocaleRouting } from './strategy';

function rootWith(attributes: Record<string, string>): { getAttribute(name: string): string | null } {
  return { getAttribute: (name) => attributes[name] ?? null };
}

const FINNISH_ROOT = rootWith({ 'data-default-locale': 'fi', 'data-locales': 'fi,en' });

beforeEach(() => {
  setDefaultLocale(undefined);
  setProjectLocales(undefined);
});

describe('readHtmlLocaleRouting', () => {
  it('reads the default and the offered locales', () => {
    expect(readHtmlLocaleRouting(FINNISH_ROOT)).toEqual({ defaultLocale: 'fi', locales: ['fi', 'en'] });
  });

  it('drops a code outside the pool', () => {
    expect(readHtmlLocaleRouting(rootWith({ 'data-default-locale': 'fi', 'data-locales': 'fi,xx' }))).toEqual({
      defaultLocale: 'fi',
      locales: ['fi']
    });
  });

  it.each([
    ['no attributes', {}],
    ['no locales', { 'data-default-locale': 'fi' }],
    ['no default', { 'data-locales': 'fi,en' }],
    ['an unsubstituted default', { 'data-default-locale': '%defaultLocale%', 'data-locales': 'fi,en' }],
    ['unsubstituted locales', { 'data-default-locale': 'fi', 'data-locales': '%locales%' }],
    ['a default outside the list', { 'data-default-locale': 'sv', 'data-locales': 'fi,en' }],
    ['empty values', { 'data-default-locale': '', 'data-locales': '' }]
  ])('answers undefined for %s', (_label, attributes) => {
    expect(readHtmlLocaleRouting(rootWith(attributes))).toBeUndefined();
  });
});

describe('seedBrowserLocaleRouting', () => {
  it('applies the published routing to the scope', () => {
    expect(seedBrowserLocaleRouting(FINNISH_ROOT)).toBe(true);
    expect(getDefaultLocale()).toBe('fi');
    expect(getProjectLocales()).toEqual(['fi', 'en']);
  });

  it('answers false and leaves the scope when nothing usable is published', () => {
    setDefaultLocale('sv');
    setProjectLocales(['sv', 'en']);
    expect(seedBrowserLocaleRouting(rootWith({}))).toBe(false);
    expect(getDefaultLocale()).toBe('sv');
    expect(getProjectLocales()).toEqual(['sv', 'en']);
  });
});

describe('projectLocaleOfUrl under a Finnish default offering fi and en', () => {
  beforeEach(() => {
    seedBrowserLocaleRouting(FINNISH_ROOT);
  });

  it.each([
    ['https://h/en/x', 'en'],
    ['https://h/x', 'fi'],
    ['https://h/', 'fi'],
    ['https://h/fi/x', 'fi'],
    ['https://h/sv/x', 'fi']
  ])('%s is in %s', (url, locale) => {
    expect(projectLocaleOfUrl(url)).toBe(locale);
  });

  it('takes a URL object', () => {
    expect(projectLocaleOfUrl(new URL('https://h/en/results?q=1'))).toBe('en');
  });
});
