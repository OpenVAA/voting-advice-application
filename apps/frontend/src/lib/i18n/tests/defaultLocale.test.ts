import { afterEach, describe, expect, it } from 'vitest';
import { getDefaultLocale, locales, setDefaultLocale, translateObject } from '../';

/** The fallback the module starts with: the static default. */
const fallback = getDefaultLocale();
const [a, b] = locales.filter((locale) => locale !== fallback);

describe('the runtime default locale', () => {
  afterEach(() => {
    setDefaultLocale(null);
  });

  it('starts as an offered locale, and two other offered locales exist to switch to', () => {
    expect(locales).toContain(fallback);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
  });

  it('applies an offered locale and answers that it did', () => {
    expect(setDefaultLocale(a)).toBe(true);
    expect(getDefaultLocale()).toBe(a);
    expect(setDefaultLocale(b)).toBe(true);
    expect(getDefaultLocale()).toBe(b);
  });

  it('keeps the fallback for a locale that is not offered, an empty value or a malformed one', () => {
    setDefaultLocale(a);
    for (const unusable of ['xx', '', 'en_GB', undefined]) {
      expect(setDefaultLocale(unusable)).toBe(false);
      expect(getDefaultLocale()).toBe(fallback);
    }
  });

  it('restores the fallback on null', () => {
    setDefaultLocale(a);
    expect(setDefaultLocale(null)).toBe(false);
    expect(getDefaultLocale()).toBe(fallback);
  });

  it('is the locale translateObject falls back to', () => {
    const obj = { [a]: 'A', [b]: 'B' };
    setDefaultLocale(a);
    expect(translateObject(obj, 'zz')).toBe('A');
    setDefaultLocale(b);
    expect(translateObject(obj, 'zz')).toBe('B');
  });
});
