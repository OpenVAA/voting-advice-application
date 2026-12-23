import { describe, expect, it } from 'vitest';
import { toDataObject } from '../utils/toDataObject';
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

describe('toDataObject', () => {
  it('localizes standard fields and maps columns', () => {
    const row = {
      id: 'abc',
      name: { en: 'Election' },
      short_name: { en: 'Elec' },
      info: null,
      sort_order: 5,
      custom_data: { foo: 1 }
    };
    const result = toDataObject(row, localeOptions('en'));
    expect(result).toEqual({
      id: 'abc',
      name: 'Election',
      shortName: 'Elec',
      info: null,
      order: 5,
      customData: { foo: 1 }
    });
  });

  it('passes through unmapped columns unchanged', () => {
    const row = {
      name: { en: 'A' },
      short_name: null,
      info: null,
      color: { light: '#fff' }
    };
    const result = toDataObject(row, localeOptions('en'));
    expect(result.color).toEqual({ light: '#fff' });
  });

  it('handles empty/null localized fields', () => {
    const row = {
      name: null,
      short_name: null,
      info: null
    };
    const result = toDataObject(row, localeOptions('en'));
    expect(result.name).toBeNull();
    expect(result.shortName).toBeNull();
    expect(result.info).toBeNull();
  });

  it('applies column mapping after localization (sort_order -> order, custom_data -> customData)', () => {
    const row = {
      name: { en: 'Test' },
      short_name: { fi: 'T' },
      info: null,
      sort_order: 3,
      custom_data: { key: 'val' }
    };
    const result = toDataObject(row, localeOptions('en'));
    // Column mapping happened
    expect(result.order).toBe(3);
    expect(result.customData).toEqual({ key: 'val' });
    // Original snake_case keys should not be present
    expect(result.sort_order).toBeUndefined();
    expect(result.custom_data).toBeUndefined();
  });

  it('accepts a concrete typed row without an input cast and maps identically to an untyped call (locks generic)', () => {
    // A concrete row type — NOT Record<string, unknown>. This must flow into the defaulted generic `toDataObject<TRow>` without an `as Record<string, unknown>` cast.
    // If a future change narrowed the parameter back to `Record<string, unknown>`, this typed literal would fail to typecheck (excess-property / index-signature).
    type NominationRow = {
      id: string;
      name: { en: string };
      short_name: null;
      info: null;
      sort_order: number;
    };
    const typedRow: NominationRow = {
      id: 'nom-1',
      name: { en: 'Nomination' },
      short_name: null,
      info: null,
      sort_order: 7
    };
    const typedResult = toDataObject(typedRow, localeOptions('en'));
    const untypedResult = toDataObject(
      { id: 'nom-1', name: { en: 'Nomination' }, short_name: null, info: null, sort_order: 7 },
      localeOptions('en')
    );
    expect(typedResult).toEqual(untypedResult);
    expect(typedResult).toEqual({
      id: 'nom-1',
      name: 'Nomination',
      shortName: null,
      info: null,
      order: 7
    });
  });

  it('leaves a name stored only in a locale outside the offered ones empty', () => {
    const row = { id: 'abc', name: { sv: 'S' } };
    expect(toDataObject(row, localeOptions('en', 'en', ['en', 'fi']))).toEqual({
      id: 'abc',
      name: null,
      shortName: null,
      info: null
    });
    expect(toDataObject(row, localeOptions('en'))).toEqual({ id: 'abc', name: 'S', shortName: null, info: null });
  });
});
