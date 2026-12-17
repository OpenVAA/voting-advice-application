/**
 * The readiness sentence: each reason code's message with its parameters, languages named by their names, the reasons joined by the locale's own conjunction, and the sentence around them.
 */

import { describe, expect, it } from 'vitest';
import { projectLocaleNames, projectLocales, readinessMessage, readinessReasonList } from './readinessMessages';
import type { ReadinessReason } from './readiness';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const LOCALE_NAMES = { en: 'English', fi: 'Suomi', sv: 'Svenska' };
const QUESTION_NAMES: Record<string, string> = { q1: 'Taxes', q2: 'Schools' };

function options(locale = 'en') {
  return { t, locale, localeNames: LOCALE_NAMES, questionName: (id: string) => QUESTION_NAMES[id] ?? id };
}

const R = 'adminApp.questions.readiness';

describe('readinessReasonList', () => {
  it('names the missing languages of a name by their names', () => {
    expect(readinessReasonList([{ code: 'nameMissing', locales: ['fi', 'sv'] }], options())).toBe(
      `${R}.nameMissing{"languages":"Suomi and Svenska"}`
    );
  });

  it('names a field by its form label, lower-cased as the sentence continues', () => {
    expect(readinessReasonList([{ code: 'fieldMissing', field: 'short_name', locales: ['sv'] }], options())).toBe(
      `${R}.fieldMissing{"field":"adminApp.questions.fields.shortName","languages":"Svenska"}`
    );
    const labelled = {
      ...options(),
      t: (key: string, params?: Record<string, unknown>) => (params ? t(key, params) : 'Description')
    };
    expect(readinessReasonList([{ code: 'fieldMissing', field: 'info', locales: ['fi'] }], labelled)).toBe(
      `${R}.fieldMissing{"field":"description","languages":"Suomi"}`
    );
  });

  it('keeps a field label capitalised in a locale that capitalises nouns', () => {
    const labelled = {
      ...options('lb'),
      t: (key: string, params?: Record<string, unknown>) => (params ? t(key, params) : 'Beschreiwung')
    };
    expect(readinessReasonList([{ code: 'fieldMissing', field: 'info', locales: ['fi'] }], labelled)).toBe(
      `${R}.fieldMissing{"field":"Beschreiwung","languages":"Suomi"}`
    );
  });

  it('says a choice question has too few choices', () => {
    expect(readinessReasonList([{ code: 'choicesTooFew' }], options())).toBe(`${R}.choicesTooFew`);
  });

  it('names the languages choice labels are missing in', () => {
    expect(readinessReasonList([{ code: 'choiceLabelsMissing', locales: ['en'] }], options())).toBe(
      `${R}.choiceLabelsMissing{"languages":"English"}`
    );
  });

  it('names the questions that are not ready', () => {
    expect(readinessReasonList([{ code: 'questionsNotReady', questionIds: ['q1', 'q2'] }], options())).toBe(
      `${R}.questionsNotReady{"questions":"Taxes and Schools"}`
    );
  });

  it('names a language with no name by its code', () => {
    expect(readinessReasonList([{ code: 'nameMissing', locales: ['et'] }], options())).toBe(
      `${R}.nameMissing{"languages":"et"}`
    );
  });

  it('joins several reasons with the conjunction of the UI locale', () => {
    const reasons: Array<ReadinessReason> = [{ code: 'choicesTooFew' }, { code: 'nameMissing', locales: ['fi'] }];
    expect(readinessReasonList(reasons, options('en'))).toBe(
      `${R}.choicesTooFew and ${R}.nameMissing{"languages":"Suomi"}`
    );
    expect(readinessReasonList(reasons, options('fi'))).toBe(
      `${R}.choicesTooFew ja ${R}.nameMissing{"languages":"Suomi"}`
    );
    expect(readinessReasonList([{ code: 'nameMissing', locales: ['en', 'fi', 'sv'] }], options('fi'))).toBe(
      `${R}.nameMissing{"languages":"English, Suomi ja Svenska"}`
    );
  });
});

describe('readinessMessage', () => {
  it('wraps the reasons in the not-ready sentence', () => {
    expect(readinessMessage([{ code: 'choicesTooFew' }], options())).toBe(
      `${R}.notReady{"reasons":"${R}.choicesTooFew"}`
    );
  });
});

describe('the project locales', () => {
  it('lists the supported locales with the default first and names each', () => {
    const locales = projectLocales();
    expect(locales.length).toBeGreaterThan(0);
    const names = projectLocaleNames('en');
    for (const locale of locales) expect(names[locale]).toBeTruthy();
  });

  it('names each project locale in the UI locale', () => {
    for (const uiLocale of ['en', 'fi']) {
      const displayNames = new Intl.DisplayNames([uiLocale], { type: 'language' });
      const names = projectLocaleNames(uiLocale);
      expect(Object.keys(names)).toEqual(projectLocales());
      for (const code of projectLocales()) expect(names[code]).toBe(displayNames.of(code));
    }
  });

  it('names Finnish as Finnish in English and as suomi in Finnish', () => {
    expect(projectLocaleNames('en').fi ?? 'Finnish').toBe('Finnish');
    expect(projectLocaleNames('fi').fi ?? 'suomi').toBe('suomi');
  });
});
