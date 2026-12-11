import {
  DataRoot,
  ImageQuestion,
  isEmptyValue,
  MultipleTextQuestion,
  NumberQuestion,
  PreferenceOrderQuestion,
  QUESTION_TYPE,
  TextQuestion
} from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { requiredInfoQuestionsOf, unansweredQuestionsOf } from './unanswered';
import type { SavedAnswers } from './unanswered';

/**
 * The contract of the two filters in `unanswered.ts`, over plain fixtures shaped like the surface each filter reads. Whether one answer answers one question is `Question.isAnswered` of the data model, tested in `@openvaa/data`; the fixtures here answer it as a question that accepts any non-empty value, and one case uses a question of the data model.
 *
 * - `requiredInfoQuestionsOf` keeps a question that is required and not locked, and drops every other.
 * - `unansweredQuestionsOf` answers every question while there is no answers object, and otherwise the questions whose own `isAnswered` refuses the saved answer.
 * - Each returns a new array, in the order given, holding the caller's own question objects, and changes nothing it was handed.
 */

type InfoFixture = {
  id: string;
  required: boolean;
  customData?: { locked?: boolean };
};

type QuestionFixture = { id: string; isAnswered: (answer: SavedAnswers[string]) => boolean };

/** A question fixture that counts any non-empty saved value as an answer. */
function question(id: string): QuestionFixture {
  return { id, isAnswered: (answer) => !isEmptyValue(answer?.value) };
}

/** Freeze a list and each of its elements, so a filter that writes to its input throws. */
function frozen<TItem extends object>(items: Array<TItem>): ReadonlyArray<TItem> {
  return Object.freeze(items.map((item) => Object.freeze(item)));
}

describe('requiredInfoQuestionsOf', () => {
  const REQUIRED: InfoFixture = { id: 'required', required: true };
  const REQUIRED_EMPTY_CUSTOM_DATA: InfoFixture = { id: 'required-empty-custom-data', required: true, customData: {} };
  const REQUIRED_UNLOCKED: InfoFixture = { id: 'required-unlocked', required: true, customData: { locked: false } };
  const OPTIONAL: InfoFixture = { id: 'optional', required: false };
  const OPTIONAL_LOCKED: InfoFixture = { id: 'optional-locked', required: false, customData: { locked: true } };
  const REQUIRED_LOCKED: InfoFixture = { id: 'required-locked', required: true, customData: { locked: true } };

  it.each([
    { title: 'with no custom data', question: REQUIRED },
    { title: 'with empty custom data', question: REQUIRED_EMPTY_CUSTOM_DATA },
    { title: 'whose custom data says it is not locked', question: REQUIRED_UNLOCKED }
  ])('keeps a required question $title', ({ question }) => {
    expect(requiredInfoQuestionsOf([question])).toStrictEqual([question]);
  });

  it.each([
    { title: 'a question that is not required', question: OPTIONAL },
    { title: 'a question that is not required and is locked', question: OPTIONAL_LOCKED },
    { title: 'a required question whose custom data says it is locked', question: REQUIRED_LOCKED }
  ])('drops $title', ({ question }) => {
    expect(requiredInfoQuestionsOf([REQUIRED, question])).toStrictEqual([REQUIRED]);
  });

  it('keeps the order given and hands back the same question objects', () => {
    const questions = [REQUIRED_UNLOCKED, OPTIONAL, REQUIRED, REQUIRED_LOCKED, REQUIRED_EMPTY_CUSTOM_DATA];
    const result: Array<InfoFixture> = requiredInfoQuestionsOf(questions);
    expect(result).toHaveLength(3);
    expect(result[0]).toBe(REQUIRED_UNLOCKED);
    expect(result[1]).toBe(REQUIRED);
    expect(result[2]).toBe(REQUIRED_EMPTY_CUSTOM_DATA);
  });

  it('returns a new array even when it keeps every question', () => {
    const questions = [REQUIRED, REQUIRED_UNLOCKED];
    const result = requiredInfoQuestionsOf(questions);
    expect(result).toStrictEqual(questions);
    expect(result).not.toBe(questions);
  });

  it('returns a new empty array for an empty list', () => {
    const questions: Array<InfoFixture> = [];
    const result = requiredInfoQuestionsOf(questions);
    expect(result).toStrictEqual([]);
    expect(result).not.toBe(questions);
  });

  it('changes nothing it was handed', () => {
    const questions = frozen<InfoFixture>([
      { id: 'a', required: true },
      { id: 'b', required: false },
      { id: 'c', required: true, customData: Object.freeze({ locked: true }) }
    ]);
    expect(requiredInfoQuestionsOf(questions).map((q) => q.id)).toStrictEqual(['a']);
    expect(questions.map((q) => q.id)).toStrictEqual(['a', 'b', 'c']);
  });
});

describe('unansweredQuestionsOf', () => {
  const FIRST = question('first');
  const SECOND = question('second');
  const THIRD = question('third');
  const QUESTIONS = [FIRST, SECOND, THIRD];

  it.each([
    { title: 'undefined', answers: undefined },
    { title: 'null', answers: null }
  ])('answers every question while the answers object is $title', ({ answers }) => {
    const result: Array<QuestionFixture> = unansweredQuestionsOf(QUESTIONS, answers);
    expect(result).toStrictEqual(QUESTIONS);
    expect(result).not.toBe(QUESTIONS);
  });

  it('answers every question for an answers object with no entry', () => {
    expect(unansweredQuestionsOf(QUESTIONS, {})).toStrictEqual(QUESTIONS);
  });

  it.each<{ title: string; entry: SavedAnswers[string] }>([
    { title: 'an entry with no value', entry: {} },
    { title: 'an entry whose value is undefined', entry: { value: undefined } },
    { title: 'an entry whose value is null', entry: { value: null } },
    { title: 'an entry whose value is an empty string', entry: { value: '' } },
    { title: 'a null entry', entry: null },
    { title: 'an undefined entry', entry: undefined }
  ])('counts a question with $title as unanswered', ({ entry }) => {
    expect(unansweredQuestionsOf([SECOND], { second: entry })).toStrictEqual([SECOND]);
  });

  it.each<{ title: string; entry: SavedAnswers[string] }>([
    { title: 'false', entry: { value: false } },
    { title: 'zero', entry: { value: 0 } },
    { title: 'a non-empty string', entry: { value: 'an answer' } }
  ])('counts a question whose saved value is $title as answered', ({ entry }) => {
    expect(unansweredQuestionsOf([FIRST, SECOND], { second: entry })).toStrictEqual([FIRST]);
  });

  it('reads the question’s own isAnswered', () => {
    const refusing: QuestionFixture = { id: 'second', isAnswered: () => false };
    expect(unansweredQuestionsOf([refusing], { second: { value: 'an answer' } })).toStrictEqual([refusing]);
  });

  it('counts a saved value that is not valid for a data-model question’s type as unanswered', () => {
    const numberQuestion = new NumberQuestion({
      root: new DataRoot(),
      data: { id: 'second', type: 'number', name: 'Number', categoryId: 'category' }
    });
    expect(unansweredQuestionsOf([numberQuestion], { second: { value: 'not a number' } })).toStrictEqual([
      numberQuestion
    ]);
    expect(unansweredQuestionsOf([numberQuestion], { second: { value: 3 } })).toStrictEqual([]);
  });

  describe('saved answers in their stored shape', () => {
    const root = new DataRoot();
    const textQuestion = new TextQuestion({
      root,
      data: { id: 'text', type: 'text', name: 'Text', categoryId: 'category' }
    });
    const multipleTextQuestion = new MultipleTextQuestion({
      root,
      data: { id: 'multipleText', type: 'multipleText', name: 'Multiple text', categoryId: 'category' }
    });
    const imageQuestion = new ImageQuestion({
      root,
      data: { id: 'image', type: 'image', name: 'Image', categoryId: 'category' }
    });

    it.each<{
      title: string;
      question: TextQuestion | MultipleTextQuestion | ImageQuestion;
      entry: SavedAnswers[string];
    }>([
      { title: 'a localized text', question: textQuestion, entry: { value: { en: 'A biography.' } } },
      {
        title: 'a localized text whose first locale is empty',
        question: textQuestion,
        entry: { value: { fi: '', en: 'A biography.' } }
      },
      {
        title: 'a list of localized texts',
        question: multipleTextQuestion,
        entry: { value: [{ en: 'One' }, { en: 'Two' }] }
      },
      {
        title: 'a stored image',
        question: imageQuestion,
        entry: { value: { path: 'project/candidates/id/image.png' } }
      }
    ])('counts a question whose saved value is $title as answered', ({ question, entry }) => {
      expect(unansweredQuestionsOf([question], { [question.id]: entry })).toStrictEqual([]);
    });

    it.each<{ title: string; question: TextQuestion | ImageQuestion; entry: SavedAnswers[string] }>([
      {
        title: 'a localized text with no text in any locale',
        question: textQuestion,
        entry: { value: { en: '', fi: null } }
      },
      { title: 'a localized text of blanks', question: textQuestion, entry: { value: { en: '  ' } } },
      { title: 'an empty localized text', question: textQuestion, entry: { value: {} } },
      { title: 'a stored image with an empty path', question: imageQuestion, entry: { value: { path: '' } } }
    ])('counts a question whose saved value is $title as unanswered', ({ question, entry }) => {
      expect(unansweredQuestionsOf([question], { [question.id]: entry })).toStrictEqual([question]);
    });
  });

  describe('a ranking', () => {
    const root = new DataRoot();
    /** A ranking of two or three of its four choices. */
    const bounded = new PreferenceOrderQuestion({
      root,
      data: {
        id: 'bounded',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Bounded ranking',
        categoryId: 'category',
        choices: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id })),
        min: 2,
        max: 3
      }
    });
    /** A ranking with no bounds, which every one of its three choices must be in. */
    const complete = new PreferenceOrderQuestion({
      root,
      data: {
        id: 'complete',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Complete ranking',
        categoryId: 'category',
        choices: ['a', 'b', 'c'].map((id) => ({ id, label: id }))
      }
    });

    it.each<{ title: string; question: PreferenceOrderQuestion; value: Array<string> }>([
      { title: 'a ranking below its minimum', question: bounded, value: ['a'] },
      { title: 'an empty ranking', question: bounded, value: [] },
      {
        title: 'a ranking holding a removed choice, which leaves it below its minimum',
        question: bounded,
        value: ['a', 'x']
      },
      { title: 'a partial ranking of a question that takes a complete one', question: complete, value: ['c', 'a'] }
    ])('counts a question whose saved value is $title as unanswered', ({ question, value }) => {
      expect(unansweredQuestionsOf([question], { [question.id]: { value } })).toStrictEqual([question]);
    });

    it.each<{ title: string; question: PreferenceOrderQuestion; value: Array<string> }>([
      { title: 'a ranking within its bounds', question: bounded, value: ['a', 'b'] },
      { title: 'a complete ranking of a question with no bounds', question: complete, value: ['c', 'a', 'b'] }
    ])('counts a question whose saved value is $title as answered', ({ question, value }) => {
      expect(unansweredQuestionsOf([question], { [question.id]: { value } })).toStrictEqual([]);
    });
  });

  it('counts a question as unanswered when the only entry is for another question', () => {
    expect(unansweredQuestionsOf([FIRST], { second: { value: 'an answer' } })).toStrictEqual([FIRST]);
  });

  it('keeps the order given and hands back the same question objects', () => {
    const result = unansweredQuestionsOf(QUESTIONS, { second: { value: 2 } });
    expect(result).toHaveLength(2);
    expect(result[0]).toBe(FIRST);
    expect(result[1]).toBe(THIRD);
  });

  it('returns a new empty array when every question is answered', () => {
    const answers = { first: { value: 1 }, second: { value: 'two' }, third: { value: false } };
    const result = unansweredQuestionsOf(QUESTIONS, answers);
    expect(result).toStrictEqual([]);
    expect(result).not.toBe(QUESTIONS);
  });

  it('returns a new empty array for an empty list, with and without an answers object', () => {
    const questions: Array<QuestionFixture> = [];
    expect(unansweredQuestionsOf(questions, undefined)).toStrictEqual([]);
    expect(unansweredQuestionsOf(questions, undefined)).not.toBe(questions);
    expect(unansweredQuestionsOf(questions, { first: { value: 1 } })).toStrictEqual([]);
  });

  it('changes nothing it was handed', () => {
    const questions = frozen<QuestionFixture>([question('a'), question('b')]);
    const answers: SavedAnswers = Object.freeze({ a: Object.freeze({ value: 'kept' }), b: null });
    expect(unansweredQuestionsOf(questions, answers).map((q) => q.id)).toStrictEqual(['b']);
    expect(questions.map((q) => q.id)).toStrictEqual(['a', 'b']);
    expect(answers).toStrictEqual({ a: { value: 'kept' }, b: null });
  });
});
