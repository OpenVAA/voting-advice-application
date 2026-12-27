/**
 * `localeNames.ts`: languages named in the UI locale through `Intl.DisplayNames`, with the project's locale name and then the code as fallbacks.
 */

import { describe, expect, it, vi } from 'vitest';
import { localeName, localeNames, namedLocales, projectLocaleNames, projectLocales } from './localeNames';
import type * as AppShared from '@openvaa/app-shared';

vi.mock('#lib/i18n/index.ts', () => ({ getDefaultLocale: () => 'zz', getProjectLocales: () => ['fi', 'zz'] }));

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: [
        { code: 'fi', name: 'Suomi', isDefault: true },
        { code: 'zz', name: 'Zedish' }
      ]
    }
  };
});

describe('localeName', () => {
  it('names a language in the UI locale', () => {
    expect(localeName('fi', 'en')).toBe('Finnish');
    expect(localeName('sv', 'en')).toBe('Swedish');
    expect(localeName('lb', 'en')).toBe('Luxembourgish');
    expect(localeName('fi', 'fi')).toBe('suomi');
  });

  it("falls back to the supported locale's name when Intl returns the code", () => {
    expect(localeName('zz', 'en')).toBe('Zedish');
  });

  it("falls back to the supported locale's name when Intl throws", () => {
    expect(localeName('fi', 'not a locale!')).toBe('Suomi');
  });

  it('falls back to the code when nothing names it', () => {
    expect(localeName('xq', 'en')).toBe('xq');
    expect(localeName('not a code!', 'en')).toBe('not a code!');
  });
});

describe('localeNames', () => {
  it('maps each code to its name', () => {
    expect(localeNames(['fi', 'sv', 'zz'], 'en')).toEqual({ fi: 'Finnish', sv: 'Swedish', zz: 'Zedish' });
    expect(localeNames([], 'en')).toEqual({});
  });
});

describe('namedLocales', () => {
  it('names the codes in the order given', () => {
    expect(namedLocales(['sv', 'fi'], 'en')).toEqual([
      { code: 'sv', name: 'Swedish' },
      { code: 'fi', name: 'Finnish' }
    ]);
  });
});

describe('the project locales', () => {
  it('lists the offered locales with the default first', () => {
    expect(projectLocales()).toEqual(['zz', 'fi']);
  });

  it('names each project locale in the UI locale, the default first', () => {
    const names = projectLocaleNames('en');
    expect(Object.keys(names)).toEqual(['zz', 'fi']);
    expect(names).toEqual({ zz: 'Zedish', fi: 'Finnish' });
  });
});
