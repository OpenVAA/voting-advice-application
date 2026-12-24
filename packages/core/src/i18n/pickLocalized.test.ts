import { describe, expect, test } from 'vitest';
import { matchLocale } from './matchLocale';
import { pickLocalized, pickLocalizedKey } from './pickLocalized';

test('matchLocale', () => {
  const available = ['fi-FI', 'en-US', 'es'];
  expect(matchLocale('*', available), 'Wildcard match').toEqual('fi-FI');
  expect(matchLocale(['zn', '*'], available), 'Wildcard match from list').toEqual('fi-FI');
  expect(matchLocale('en-US', available), 'Exact match').toEqual('en-US');
  expect(matchLocale('fi', available), 'Soft match').toEqual('fi-FI');
  expect(matchLocale('es-CO', available), 'Soft match, reversed').toEqual('es');
  expect(matchLocale(['fi', 'en-US'], available), 'Soft match from list').toEqual('fi-FI');
  expect(matchLocale('de', available), 'No match').toBeUndefined();
  expect(matchLocale(['de', 'zn'], available), 'No match from list').toBeUndefined();
  expect(matchLocale('fi', []), 'No locales').toBeUndefined();
});

describe('pickLocalizedKey', () => {
  const defaultLocale = 'en';

  test('answers the key as stored for a soft match', () => {
    expect(pickLocalizedKey({ en: 'Hello', 'fi-FI': 'Hei' }, { locale: 'fi', defaultLocale })).toBe('fi-FI');
  });

  test('prefers the bare language over another region of it', () => {
    expect(pickLocalizedKey({ 'pt-BR': 'Oi', pt: 'Olá' }, { locale: 'pt-PT', defaultLocale })).toBe('pt');
  });

  test('answers the key of the fallback value, skipping empty ones', () => {
    expect(pickLocalizedKey({ sv: 'Hej', fi: '', en: 'Hello' }, { locale: 'fi', defaultLocale })).toBe('en');
    expect(pickLocalizedKey({ da: '', sv: 'Hej', fi: 'Hei' }, { locale: 'de', defaultLocale })).toBe('sv');
  });

  test('matches the default locale exactly only', () => {
    expect(pickLocalizedKey({ fi: 'Hei', en: 'Hello' }, { locale: 'sv', defaultLocale: 'en-GB' })).toBe('fi');
  });

  test('answers undefined when no key holds a value', () => {
    expect(pickLocalizedKey({ fi: '', en: null }, { locale: 'fi', defaultLocale })).toBeUndefined();
  });

  describe('with the offered locales', () => {
    test('never answers a key outside them, in any tier', () => {
      expect(pickLocalizedKey({ sv: 'S', fi: 'F' }, { locale: 'sv', defaultLocale, locales: ['en', 'fi'] })).toBe('fi');
      expect(pickLocalizedKey({ sv: 'S', fi: 'F' }, { locale: 'de', defaultLocale: 'sv', locales: ['de', 'fi'] })).toBe(
        'fi'
      );
      expect(pickLocalizedKey({ sv: 'S' }, { locale: 'en', defaultLocale, locales: ['en', 'fi'] })).toBeUndefined();
    });

    test('answers the key as stored for a key of an offered locale family', () => {
      expect(pickLocalizedKey({ sv: 'S', 'fi-FI': 'F' }, { locale: 'en', defaultLocale, locales: ['en', 'fi'] })).toBe(
        'fi-FI'
      );
    });

    test('answers undefined when no locale is offered', () => {
      expect(pickLocalizedKey({ en: 'Hello' }, { locale: 'en', defaultLocale, locales: [] })).toBeUndefined();
    });
  });
});

describe('pickLocalized', () => {
  const defaultLocale = 'en';

  test('picks the requested locale', () => {
    expect(pickLocalized({ en: 'Hello', fi: 'Hei' }, { locale: 'fi', defaultLocale })).toBe('Hei');
  });

  test('soft-matches the requested locale before the default', () => {
    expect(pickLocalized({ en: 'Hello', 'fi-FI': 'Hei' }, { locale: 'fi', defaultLocale })).toBe('Hei');
    expect(pickLocalized({ en: 'Hello', es: 'Hola' }, { locale: 'es-CO', defaultLocale })).toBe('Hola');
  });

  test('falls back to the default locale before the first key', () => {
    expect(pickLocalized({ fi: 'Hei', en: 'Hello' }, { locale: 'sv', defaultLocale })).toBe('Hello');
  });

  test('falls back to the first key holding a value', () => {
    expect(pickLocalized({ fi: 'Hei', sv: 'Hej' }, { locale: 'de', defaultLocale })).toBe('Hei');
  });

  test('skips empty and nullish values in every tier', () => {
    expect(pickLocalized({ fi: '', en: 'Hello' }, { locale: 'fi', defaultLocale })).toBe('Hello');
    expect(pickLocalized({ 'fi-FI': '', en: 'Hello' }, { locale: 'fi', defaultLocale })).toBe('Hello');
    expect(pickLocalized({ en: '', sv: null, fi: 'Hei' }, { locale: 'de', defaultLocale })).toBe('Hei');
  });

  test('answers undefined when no key holds a value', () => {
    expect(pickLocalized({}, { locale: 'fi', defaultLocale })).toBeUndefined();
    expect(pickLocalized({ fi: '', en: null }, { locale: 'fi', defaultLocale })).toBeUndefined();
  });

  describe('with the offered locales', () => {
    const locales = ['en', 'fi'];

    test('never picks a key outside them in the last tier', () => {
      expect(pickLocalized({ sv: 'S' }, { locale: 'en', defaultLocale, locales })).toBeUndefined();
      expect(pickLocalized({ sv: 'S' }, { locale: 'en', defaultLocale })).toBe('S');
    });

    test('never picks the requested locale when it is not offered', () => {
      expect(pickLocalized({ sv: 'S', fi: 'F' }, { locale: 'sv', defaultLocale, locales })).toBe('F');
    });

    test('picks a key of an offered locale family through the soft match', () => {
      expect(pickLocalized({ 'en-GB': 'G' }, { locale: 'en', defaultLocale, locales: ['en'] })).toBe('G');
      expect(pickLocalized({ 'fi-FI': 'x' }, { locale: 'fi', defaultLocale, locales: ['fi'] })).toBe('x');
      expect(
        pickLocalized({ es: 'Hola', en: '' }, { locale: 'es-CO', defaultLocale: 'es-CO', locales: ['es-CO', 'en'] })
      ).toBe('Hola');
    });

    test('prefers an exact key over a key of the same family', () => {
      expect(pickLocalized({ 'fi-FI': 'R', fi: 'E' }, { locale: 'fi', defaultLocale, locales: ['fi'] })).toBe('E');
    });

    test('never picks a key outside every offered locale family', () => {
      expect(pickLocalized({ 'sv-FI': 'S' }, { locale: 'sv', defaultLocale, locales: ['en', 'fi'] })).toBeUndefined();
      expect(pickLocalized({ 'sv-FI': 'S', fi: 'F' }, { locale: 'sv', defaultLocale, locales: ['fi'] })).toBe('F');
    });

    test('picks nothing when no locale is offered', () => {
      expect(pickLocalized({ en: 'Hello', fi: 'Hei' }, { locale: 'en', defaultLocale, locales: [] })).toBeUndefined();
      expect(pickLocalized({ sv: 'Hej' }, { locale: 'sv', defaultLocale, locales: [] })).toBeUndefined();
    });
  });

  test('keeps non-string values', () => {
    expect(pickLocalized({ fi: ['a'], en: ['b'] }, { locale: 'fi', defaultLocale })).toEqual(['a']);
  });
});
