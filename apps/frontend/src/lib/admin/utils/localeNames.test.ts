/**
 * `localeNames.ts`: languages named in the UI locale through `Intl.DisplayNames`, with the project's locale name and then the code as fallbacks.
 */

import { describe, expect, it, vi } from 'vitest';
import { localeName, localeNames } from './localeNames';
import type * as AppShared from '@openvaa/app-shared';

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
