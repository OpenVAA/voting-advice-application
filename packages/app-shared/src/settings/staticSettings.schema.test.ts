/**
 * `StaticSettingsSchema` — the strict schema an instance overlay's merged settings are validated against.
 *
 * Covers the shipped literal, one unknown-key rejection per nesting level, the colour, asset URL and font name formats that keep a value from escaping its CSS or HTML context, and the locale list rules.
 */

import { describe, expect, it } from 'vitest';
import { staticSettings } from './staticSettings';
import { StaticSettingsSchema } from './staticSettings.schema';
import { mergeSettings } from '../utils/mergeSettings';

/**
 * Parse the shipped settings with `override` merged over them.
 */
function parseWith(override: object) {
  return StaticSettingsSchema.safeParse(mergeSettings(staticSettings, override));
}

/**
 * The paths of every issue of a failed parse, or `null` for a successful one.
 */
function issuePaths(result: ReturnType<typeof parseWith>): Array<Array<PropertyKey>> | null {
  return result.success ? null : result.error.issues.map((issue) => issue.path);
}

/**
 * The messages of every issue of a failed parse, joined, or `null` for a successful one.
 */
function issueMessages(result: ReturnType<typeof parseWith>): string | null {
  return result.success ? null : result.error.issues.map((issue) => issue.message).join('\n');
}

describe('StaticSettingsSchema', () => {
  it('accepts the shipped settings unchanged', () => {
    const result = StaticSettingsSchema.safeParse(staticSettings);
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
    expect(result.success && result.data).toEqual(staticSettings);
  });

  it('holds the brand colour inputs of each scheme in the shipped settings', () => {
    const inputKeys = ['primary', 'secondary', 'accent', 'neutral', 'base-100', 'warning', 'tint'];
    expect(Object.keys(staticSettings.colors.light).sort()).toEqual([...inputKeys].sort());
    expect(Object.keys(staticSettings.colors.dark ?? {}).sort()).toEqual([...inputKeys].sort());
  });

  it('accepts overrides and a publisher logo when valid', () => {
    const result = parseWith({
      colors: {
        light: { overrides: { 'base-200': '#eeeeee', 'primary-content': '#FFFFFF' } },
        dark: { overrides: { 'line-color': '#333333' } }
      },
      publisherLogo: { url: '/images/logo.svg', urlDark: 'https://example.org/logo-dark.svg' }
    });
    expect(result.success === false ? result.error.issues : result.success).toBe(true);
  });

  it('refuses a derived colour at the top level of a scheme', () => {
    const result = parseWith({ colors: { light: { 'base-200': '#eeeeee' } } });
    expect(result.success).toBe(false);
    expect(issueMessages(result)).toMatch(/Unrecognized key/);
    expect(issuePaths(result)).toEqual([['colors', 'light']]);
  });

  it('refuses a palette that fails a contrast pair, naming the scheme, the pair and the ratio', () => {
    const result = parseWith({ colors: { light: { secondary: '#707070' } } });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([
      ['colors', 'light'],
      ['colors', 'light']
    ]);
    expect(issueMessages(result)).toMatch(/the light scheme fails 'secondary' on 'base-300': \d\.\d\d:1, below 4\.5:1/);
  });

  it('refuses a failing override, naming it', () => {
    const result = parseWith({ colors: { dark: { overrides: { 'base-300': '#a0a0a0' } } } });
    expect(result.success).toBe(false);
    expect(issuePaths(result)?.every((path) => path.join('.') === 'colors.dark')).toBe(true);
    expect(issueMessages(result)).toMatch(/the dark scheme fails .*\(override 'base-300'\)/);
  });

  describe('rejects an unknown key at every level', () => {
    it.each([
      ['the top level', { colours: {} }, []],
      ['colors.light', { colors: { light: { primay: '#123456' } } }, ['colors', 'light']],
      ['font', { font: { weight: 400 } }, ['font']],
      ['dataAdapter', { dataAdapter: { type: 'supabase' } }, ['dataAdapter']],
      ['publisherLogo', { publisherLogo: { url: '/images/logo.svg', alt: 'Logo' } }, ['publisherLogo']],
      [
        'a publisherLogo.byLocale logo',
        { publisherLogo: { url: '/images/logo.svg', byLocale: { en: { url: '/images/logo-en.svg', alt: 'Logo' } } } },
        ['publisherLogo', 'byLocale', 'en']
      ]
    ])('inside %s', (_level, override, path) => {
      const result = parseWith(override);
      expect(result.success).toBe(false);
      expect(issueMessages(result)).toMatch(/Unrecognized key/);
      expect(issuePaths(result)).toContainEqual(path);
    });

    it('inside a supportedLocales element', () => {
      const result = parseWith({ supportedLocales: [{ code: 'fi', name: 'Suomi', isDefault: true, flag: 'fi' }] });
      expect(result.success).toBe(false);
      expect(issueMessages(result)).toMatch(/Unrecognized key/);
      expect(issuePaths(result)).toContainEqual(['supportedLocales', 0]);
    });
  });

  it.each(['#12345', 'red', '#1234567', '#123456;}'])('rejects the colour %j', (colour) => {
    const result = parseWith({ colors: { light: { accent: colour } } });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([['colors', 'light', 'accent']]);
  });

  it('rejects an invalid override, reporting the format only', () => {
    const result = parseWith({ colors: { dark: { overrides: { 'primary-content': 'white' } } } });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([['colors', 'dark', 'overrides', 'primary-content']]);
  });

  it('rejects two default locales', () => {
    const result = parseWith({
      supportedLocales: [
        { code: 'fi', name: 'Suomi', isDefault: true },
        { code: 'sv', name: 'Svenska', isDefault: true }
      ]
    });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([['supportedLocales']]);
    expect(issueMessages(result)).toMatch(/supportedLocales/);
  });

  it('rejects an empty locale list', () => {
    const result = parseWith({ supportedLocales: [] });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([['supportedLocales']]);
  });

  describe('asset URLs', () => {
    const accepted = ['/fonts/x.css', '/images/logo.svg', 'https://example.org/a.css'];
    const rejected = [
      '//evil.example/x',
      'http://example.org/x',
      'javascript:alert(1)',
      '/a/../b',
      '/a b.css',
      '/a"b.css',
      "/a'b.css",
      '/a<b.css',
      '/a>b.css',
      '/a)b.css',
      '/a\\b.css',
      'fonts/x.css'
    ];

    it.each(accepted)('accepts %j as font.url, publisherLogo.url and publisherLogo.urlDark', (url) => {
      const result = parseWith({ font: { url }, publisherLogo: { url, urlDark: url } });
      expect(result.success === false ? result.error.issues : result.success).toBe(true);
    });

    it.each(rejected)('rejects %j as font.url', (url) => {
      const result = parseWith({ font: { url } });
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual([['font', 'url']]);
    });

    it.each(rejected)('rejects %j as publisherLogo.url and publisherLogo.urlDark', (url) => {
      const result = parseWith({ publisherLogo: { url, urlDark: url } });
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual([
        ['publisherLogo', 'url'],
        ['publisherLogo', 'urlDark']
      ]);
    });
  });

  describe('font.name', () => {
    it.each(['Inter', 'Open Sans', 'Source_Serif-4'])('accepts %j', (name) => {
      const result = parseWith({ font: { name } });
      expect(result.success === false ? result.error.issues : result.success).toBe(true);
    });

    it.each(["'Inter'", 'Inter;}', 'a"b', '', ' Inter'])('rejects %j', (name) => {
      const result = parseWith({ font: { name } });
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual([['font', 'name']]);
    });
  });

  it('rejects a font style other than sans or serif', () => {
    const result = parseWith({ font: { style: 'mono' } });
    expect(result.success).toBe(false);
    expect(issuePaths(result)).toEqual([['font', 'style']]);
  });

  describe('publisherLogo.byLocale', () => {
    it('accepts a replacement logo for a supported locale', () => {
      const result = parseWith({
        publisherLogo: {
          url: '/images/logo.svg',
          byLocale: { en: { url: '/images/logo-en.svg', urlDark: '/images/logo-en-dark.svg' } }
        }
      });
      expect(result.success === false ? result.error.issues : result.success).toBe(true);
    });

    it('refuses a locale that is not one of supportedLocales, at its own path', () => {
      const result = parseWith({
        supportedLocales: [{ code: 'fi', name: 'Suomi', isDefault: true }],
        publisherLogo: { url: '/images/logo.svg', byLocale: { sv: { url: '/images/logo-sv.svg' } } }
      });
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual([['publisherLogo', 'byLocale', 'sv']]);
      expect(issueMessages(result)).toMatch(/'sv'.*supportedLocales/);
    });

    it('refuses an unsafe URL in a replacement logo', () => {
      const result = parseWith({
        publisherLogo: { url: '/images/logo.svg', byLocale: { en: { url: 'javascript:alert(1)' } } }
      });
      expect(result.success).toBe(false);
      expect(issuePaths(result)).toEqual([['publisherLogo', 'byLocale', 'en', 'url']]);
    });
  });
});
