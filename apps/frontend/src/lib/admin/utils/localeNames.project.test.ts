/**
 * `projectLocales` read in a request's own i18n scope: the locales the project offers, its default first, and the names readiness demands in them.
 */

import { describe, expect, it } from 'vitest';
import { questionReadiness } from '#lib/admin/questions/readiness.ts';
import { locales } from '#lib/i18n/init.ts';
import { inProject } from '#lib/server/i18n/requestScope.testUtils.ts';
import { projectLocales } from './localeNames';

describe('the project locales', () => {
  it("are the project's offered locales, its default first", () => {
    expect(inProject('fi', ['en', 'fi'], projectLocales)).toEqual(['fi', 'en']);
  });

  it('are the whole pool, the default first, when the project names no list', () => {
    expect(inProject('en', null, projectLocales)).toEqual(['en', ...locales.filter((code) => code !== 'en')]);
  });

  it("put the project's default first and keep pool order after it", () => {
    expect(inProject('sv', ['en', 'fi', 'sv'], projectLocales)).toEqual(['sv', 'en', 'fi']);
  });

  it('do not demand a name in a pool locale outside the project', () => {
    const question = { name: { fi: 'F', en: 'E' }, short_name: null, info: null, type: 'text' as const, choices: null };
    expect(inProject('fi', ['en', 'fi'], () => questionReadiness(question, projectLocales()))).toEqual([]);
    expect(inProject('en', null, () => questionReadiness(question, projectLocales()))).toEqual([
      { code: 'nameMissing', locales: locales.filter((code) => code !== 'en' && code !== 'fi') }
    ]);
  });
});
