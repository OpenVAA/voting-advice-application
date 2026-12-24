import { describe, expect, it } from 'vitest';
import { localeFileName, parseLocaleFileName } from './imageFileName';

describe('the names of a locale’s image files', () => {
  it('are read back as the locale and the variant they were made of', () => {
    expect(localeFileName('fi', 'light')).toBe('locale.fi.light');
    for (const variant of ['light', 'dark'] as const)
      expect(parseLocaleFileName(localeFileName('sv', variant))).toEqual({ code: 'sv', variant });
  });

  it.each(['light', 'dark', 'locale.fi', 'locale..light', 'locale.fi.both', 'locale.fi.light.dark', ''])(
    'are not read from "%s"',
    (name) => {
      expect(parseLocaleFileName(name)).toBeUndefined();
    }
  );
});
