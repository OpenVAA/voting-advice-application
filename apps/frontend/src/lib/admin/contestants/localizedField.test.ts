import { describe, expect, test } from 'vitest';
import { mergeLocalizedField } from './localizedField';

describe('mergeLocalizedField', () => {
  test('a submitted locale replaces only its own text, and every other stored locale survives', () => {
    expect(mergeLocalizedField({ fi: 'Puolue', sv: 'Parti', en: 'Party' }, { fi: 'Uusi' }, ['fi', 'sv', 'en'])).toEqual(
      { fi: 'Uusi', sv: 'Parti', en: 'Party' }
    );
  });

  test('a submitted empty text removes only that locale', () => {
    expect(mergeLocalizedField({ fi: 'A', sv: 'B' }, { sv: '' }, ['fi', 'sv'])).toEqual({ fi: 'A' });
  });

  test('a stored locale outside the supported locales is kept', () => {
    expect(mergeLocalizedField({ fi: 'A', de: 'X' }, { fi: 'B' }, ['fi'])).toEqual({ fi: 'B', de: 'X' });
  });

  test('a submitted locale outside the supported locales is ignored', () => {
    expect(mergeLocalizedField({ fi: 'A' }, { de: 'X', fi: 'B' }, ['fi'])).toEqual({ fi: 'B' });
  });

  test('a stored locale outside the supported locales is not removed by an empty submission', () => {
    expect(mergeLocalizedField({ fi: 'A', de: 'X' }, { de: '' }, ['fi'])).toEqual({ fi: 'A', de: 'X' });
  });

  test('submitted texts are trimmed, and whitespace alone removes the locale', () => {
    expect(mergeLocalizedField({ fi: 'A', sv: 'B' }, { fi: '  Uusi  ', sv: '   ' }, ['fi', 'sv'])).toEqual({
      fi: 'Uusi'
    });
  });

  test('nothing stored and nothing non-empty submitted is null', () => {
    expect(mergeLocalizedField(null, { fi: '', sv: ' ' }, ['fi', 'sv'])).toBeNull();
    expect(mergeLocalizedField(null, {}, ['fi'])).toBeNull();
  });

  test('removing the last locale is null', () => {
    expect(mergeLocalizedField({ fi: 'A' }, { fi: '' }, ['fi'])).toBeNull();
  });

  test('nothing stored and one locale submitted is that locale alone', () => {
    expect(mergeLocalizedField(null, { sv: 'Parti' }, ['fi', 'sv'])).toEqual({ sv: 'Parti' });
  });

  test('neither argument is mutated', () => {
    const stored = { fi: 'A', sv: 'B' };
    const submitted = { fi: 'C' };
    mergeLocalizedField(stored, submitted, ['fi', 'sv']);
    expect(stored).toEqual({ fi: 'A', sv: 'B' });
    expect(submitted).toEqual({ fi: 'C' });
  });

  test('a submitted own __proto__ key is ignored and the result is a plain object', () => {
    const submitted: Record<string, string> = Object.fromEntries([
      ['__proto__', 'X'],
      ['fi', 'B']
    ]);
    const merged = mergeLocalizedField({ fi: 'A' }, submitted, ['fi']);
    expect(merged).toEqual({ fi: 'B' });
    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
  });

  test('a locale the stored value lacks is not read from its prototype', () => {
    expect(mergeLocalizedField({ fi: 'A' }, {}, ['fi', 'toString'])).toEqual({ fi: 'A' });
  });
});
