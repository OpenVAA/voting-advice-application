/**
 * The readiness sentence: each reason code's message with its parameters, languages named by their names, the reasons joined by the locale's own conjunction, and the sentence around them.
 */

import { describe, expect, it } from 'vitest';
import { inSentence, readinessMessage, readinessReasonList } from './readinessMessages';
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

  it('gives each optional field its own phrase', () => {
    expect(readinessReasonList([{ code: 'fieldMissing', field: 'short_name', locales: ['sv'] }], options())).toBe(
      `${R}.shortNameMissing{"languages":"Svenska"}`
    );
    expect(readinessReasonList([{ code: 'fieldMissing', field: 'info', locales: ['fi'] }], options())).toBe(
      `${R}.infoMissing{"languages":"Suomi"}`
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

describe('inSentence', () => {
  it('lower-cases a label inside a sentence, except in a locale that capitalises nouns', () => {
    expect(inSentence('Description', 'en')).toBe('description');
    expect(inSentence('Beschreiwung', 'lb')).toBe('Beschreiwung');
  });
});
