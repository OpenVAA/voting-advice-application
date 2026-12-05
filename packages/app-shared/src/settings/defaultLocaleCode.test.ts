/**
 * `defaultLocaleCode` — the code of the default locale of a supported-locale list.
 *
 * Covers a marked locale that is not first, a list with no marked locale (where an explicit `isDefault: false` does not count as marked), a list with more than one marked locale and an empty list.
 */

import { describe, expect, it } from 'vitest';
import { defaultLocaleCode } from './defaultLocaleCode';

describe('defaultLocaleCode', () => {
  it('returns the locale marked isDefault even when it is not first', () => {
    expect(defaultLocaleCode([{ code: 'en' }, { code: 'fi', isDefault: true }])).toBe('fi');
  });

  it('returns the first locale when none is marked, and isDefault: false does not mark one', () => {
    expect(defaultLocaleCode([{ code: 'sv' }, { code: 'fi', isDefault: false }])).toBe('sv');
  });

  it('returns the first marked locale when several are marked', () => {
    expect(defaultLocaleCode([{ code: 'en' }, { code: 'fi', isDefault: true }, { code: 'sv', isDefault: true }])).toBe(
      'fi'
    );
  });

  it('throws on an empty list', () => {
    expect(() => defaultLocaleCode([])).toThrow('supportedLocales is empty');
  });
});
