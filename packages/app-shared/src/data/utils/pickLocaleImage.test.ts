/**
 * `pickLocaleImage`: the locale's `byLocale` entry when there is one, otherwise the default image's files, size and focal point.
 */

import { describe, expect, it } from 'vitest';
import { pickLocaleImage } from './pickLocaleImage';

describe('pickLocaleImage', () => {
  const IMAGE = { path: 'a', pathDark: 'b', width: 1, byLocale: { fi: { path: 'c' } } };

  it("returns the locale's entry when there is one", () => {
    expect(pickLocaleImage(IMAGE, 'fi')).toEqual({ path: 'c' });
  });

  it('returns the default files for a locale without an entry, leaving out absent keys', () => {
    const picked = pickLocaleImage(IMAGE, 'sv');
    expect(picked).toEqual({ path: 'a', pathDark: 'b', width: 1 });
    expect(Object.keys(picked).sort()).toEqual(['path', 'pathDark', 'width']);
  });

  it('returns the defaults of an image without `byLocale`', () => {
    const focalPoint = { x: 0.2, y: 0.8 };
    expect(pickLocaleImage({ path: 'a', height: 4, focalPoint }, 'fi')).toEqual({ path: 'a', height: 4, focalPoint });
  });

  it('never returns the alt or the locale map', () => {
    const poster = { path: 'a', alt: { en: 'A' }, byLocale: { fi: { path: 'c' } } };
    const picked = pickLocaleImage(poster, 'en');
    expect(picked).toEqual({ path: 'a' });
    expect('alt' in picked || 'byLocale' in picked).toBe(false);
  });
});
