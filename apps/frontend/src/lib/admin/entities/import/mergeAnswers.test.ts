import { INTERCHANGE_CLEAR_TOKEN as CLEAR } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { mergeAnswers } from './mergeAnswers';
import type { InterchangeAnswers } from './mergeAnswers';

const OPTIONS = {
  questions: {
    q1: { type: 'singleChoiceOrdinal', choices: ['1', '2'], draft: false },
    motto: { type: 'text', choices: [], draft: false },
    draft: { type: 'text', choices: [], draft: true },
    photo: { type: 'image', choices: [], draft: false }
  },
  locales: ['en', 'fi'],
  defaultLocale: 'en'
};
const STORED: InterchangeAnswers = {
  q1: { value: '1', info: { en: 'Because', fi: 'Koska' } },
  motto: { value: { en: 'Onwards', fi: 'Eteenpäin' } }
};

function merge(given: Record<string, unknown>, stored = STORED) {
  return mergeAnswers(given, stored, OPTIONS);
}

describe('mergeAnswers', () => {
  it('leaves an answer that is not named, and one whose cells are empty', () => {
    expect(merge({ q1: { value: '' } })).toEqual({ answers: STORED, unserved: [], issues: [] });
  });

  it('replaces a value and keeps its comment', () => {
    expect(merge({ q1: { value: '2' } }).answers.q1).toEqual({ value: '2', info: STORED.q1.info });
  });

  it('joins a text and a comment by locale, plain text in the default locale', () => {
    const { answers } = merge({ q1: { info: 'Since' }, motto: { value: { fi: 'Ylös' } } });
    expect(answers.q1.info).toEqual({ en: 'Since', fi: 'Koska' });
    expect(answers.motto.value).toEqual({ en: 'Onwards', fi: 'Ylös' });
  });

  it('keeps every stored translation when the file gives a text question plain text', () => {
    const { answers } = merge({ motto: { value: 'Upwards' } });
    expect(answers.motto.value).toEqual({ en: 'Upwards', fi: 'Eteenpäin' });
  });

  it('keeps a stored plain text when the file gives one language', () => {
    const { answers } = merge({ motto: { value: { fi: 'Ylös' } } }, { motto: { value: 'Onwards' } });
    expect(answers.motto.value).toEqual({ en: 'Onwards', fi: 'Ylös' });
  });

  it('keeps the stored text of a language the project does not serve', () => {
    const { answers } = merge({ motto: { value: 'Upwards' } }, { motto: { value: { en: 'Onwards', sv: 'Framåt' } } });
    expect(answers.motto.value).toEqual({ en: 'Upwards', sv: 'Framåt' });
  });

  it('removes an answer, or one locale of its comment, by the clear token', () => {
    expect(merge({ q1: CLEAR }).answers).toEqual({ motto: STORED.motto });
    expect(merge({ q1: { info: { fi: CLEAR } } }).answers.q1.info).toEqual({ en: 'Because' });
  });

  it('leaves out and names the locales the project does not serve', () => {
    const { answers, unserved } = merge({ motto: { value: { sv: 'Framåt' } } });
    expect(answers.motto).toEqual(STORED.motto);
    expect(unserved).toEqual(['sv']);
  });

  it.each([
    [{ gone: { value: '1' } }, 'unknown_question'],
    [{ draft: { value: 'x' } }, 'draft_question'],
    [{ photo: { value: 'x' } }, 'image_answer'],
    [{ q1: { value: '9' } }, 'invalid_answer'],
    [{ q1: { info: 'Why' } }, 'comment_without_answer']
  ])('refuses %o as %s', (given, code) => {
    const { answers, issues } = merge(given, {});
    expect(answers).toEqual({});
    expect(issues).toEqual([{ code, path: Object.keys(given), params: { id: Object.keys(given)[0] } }]);
  });
});
