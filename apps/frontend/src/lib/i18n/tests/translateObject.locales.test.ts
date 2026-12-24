/**
 * `translateObject` and `translate` pick only among the project's offered locales.
 *
 * @vitest-environment node
 */

import { describe, expect, it } from 'vitest';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { translate, translateObject } from '../';

describe('a localized value under the offered locales', () => {
  it('is not shown from a locale the project does not offer', () => {
    runInI18nScope({ overrides: {}, defaultLocale: 'en', locales: ['en', 'fi'] }, () => {
      expect(translateObject({ sv: 'S' }, 'en')).toBeUndefined();
      expect(translate({ sv: 'S' })).toBe('');
    });
  });

  it('falls back to an offered locale when the requested one is not offered', () => {
    runInI18nScope({ overrides: {}, defaultLocale: 'en', locales: ['en', 'fi'] }, () => {
      expect(translateObject({ fi: 'F', sv: 'S' }, 'sv')).toBe('F');
    });
  });

  it('is shown from any locale of the pool when the project offers the whole pool', () => {
    runInI18nScope({ overrides: {}, defaultLocale: 'en' }, () => {
      expect(translateObject({ sv: 'S' }, 'en')).toBe('S');
      expect(translate({ sv: 'S' }, 'en')).toBe('S');
    });
  });
});
