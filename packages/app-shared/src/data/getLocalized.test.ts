import { describe, expect, it } from 'vitest';
import { getLocalized } from './getLocalized';
import type { PickLocalizedOptions } from '@openvaa/core';

/**
 * The options of a read, of a project that defaults to English and offers every locale these cases store.
 */
function localeOptions(
  locale: string,
  defaultLocale = 'en',
  locales: ReadonlyArray<string> = ['en', 'fi', 'sv']
): Required<PickLocalizedOptions> {
  return { locale, defaultLocale, locales };
}

describe('getLocalized', () => {
  it('returns exact locale match (tier 1)', () => {
    expect(getLocalized({ en: 'Hello', fi: 'Hei' }, localeOptions('en'))).toBe('Hello');
  });

  it('returns correct value for different locales (tier 1)', () => {
    expect(getLocalized({ en: 'Hello', fi: 'Hei', sv: 'Hej' }, localeOptions('fi'))).toBe('Hei');
    expect(getLocalized({ en: 'Hello', fi: 'Hei', sv: 'Hej' }, localeOptions('sv'))).toBe('Hej');
  });

  it('falls back to default locale when requested not found (tier 2)', () => {
    expect(getLocalized({ en: 'Hello', fi: 'Hei' }, localeOptions('sv'))).toBe('Hello');
  });

  it('prefers the default locale over the first key (tier 2)', () => {
    expect(getLocalized({ fi: 'a', en: 'b' }, localeOptions('sv'))).toBe('b');
    expect(getLocalized({ fi: 'a', en: 'b' }, localeOptions('fi'))).toBe('a');
  });

  it('falls back to first available key when neither requested nor default found (tier 3)', () => {
    expect(getLocalized({ fi: 'Hei', sv: 'Hej' }, localeOptions('de'))).toBe('Hei');
  });

  it('returns null for null input', () => {
    expect(getLocalized(null, localeOptions('en'))).toBeNull();
  });

  it('returns null for undefined input', () => {
    expect(getLocalized(undefined, localeOptions('en'))).toBeNull();
  });

  it('returns null for empty object', () => {
    expect(getLocalized({}, localeOptions('en'))).toBeNull();
  });

  it('requested locale takes priority over default locale', () => {
    expect(getLocalized({ en: 'Hello', fi: 'Hei' }, localeOptions('en', 'fi'))).toBe('Hello');
  });

  it('soft-matches the requested locale before the default locale (tier 2)', () => {
    expect(getLocalized({ en: 'Hello', 'fi-FI': 'Hei' }, localeOptions('fi'))).toBe('Hei');
  });

  it('skips an empty string in every tier', () => {
    expect(getLocalized({ fi: '', en: 'Hello' }, localeOptions('fi'))).toBe('Hello');
    expect(getLocalized({ fi: '', en: '', sv: 'Hej' }, localeOptions('fi'))).toBe('Hej');
    expect(getLocalized({ fi: '' }, localeOptions('fi'))).toBeNull();
  });

  describe('with the offered locales', () => {
    it('never picks a key outside them in the last tier', () => {
      expect(getLocalized({ sv: 'S' }, localeOptions('en', 'en', ['en', 'fi']))).toBeNull();
      expect(getLocalized({ sv: 'S' }, localeOptions('en'))).toBe('S');
    });

    it('never picks the requested locale when it is not offered', () => {
      expect(getLocalized({ sv: 'S', fi: 'F' }, localeOptions('sv', 'en', ['en', 'fi']))).toBe('F');
    });
  });

  /**
   * The declared parameter type is not enforced by the database: the localized columns are bare `jsonb`, so a row can hold a scalar, an array, or an object whose values are not strings. `localizeRow` runs over every row of a read, so each of these must degrade to `null` rather than throw.
   */
  describe('is total for any JSONB value the database can hold', () => {
    it('returns null for a scalar, which no constraint prevents a localized column from holding', () => {
      // `'"plain name"'::jsonb` — a JSON string, which is what `JSON.parse('"plain name"')` yields.
      expect(getLocalized(JSON.parse('"plain name"'), localeOptions('en'))).toBeNull();
      expect(getLocalized(42 as never, localeOptions('en'))).toBeNull();
      expect(getLocalized(true as never, localeOptions('en'))).toBeNull();
    });

    it('returns null for an array rather than its first element', () => {
      // Arrays are objects, so without the guard the first-key tier would return `'a'`.
      expect(getLocalized(['a', 'b'] as never, localeOptions('en'))).toBeNull();
      expect(getLocalized([] as never, localeOptions('en'))).toBeNull();
    });

    it('returns null when the matching tier holds a non-string', () => {
      expect(getLocalized({ en: 42 } as never, localeOptions('en'))).toBeNull();
      expect(getLocalized({ en: null } as never, localeOptions('en'))).toBeNull();
      expect(getLocalized({ en: { nested: 'x' } } as never, localeOptions('en'))).toBeNull();
    });

    it('skips a non-string tier and falls through to the next one', () => {
      expect(getLocalized({ fi: 42, en: 'Hello' } as never, localeOptions('fi'))).toBe('Hello');
      expect(getLocalized({ en: null, fi: 'x' } as never, localeOptions('en'))).toBe('x');
      expect(getLocalized({ sv: 1, de: null, fi: 'Hei' } as never, localeOptions('en'))).toBe('Hei');
    });

    it('does not throw for any of them', () => {
      for (const value of [JSON.parse('"plain name"'), 42, true, ['a'], [], { en: 42 }, { en: null }]) {
        expect(() => getLocalized(value as never, localeOptions('en'))).not.toThrow();
      }
    });
  });
});
