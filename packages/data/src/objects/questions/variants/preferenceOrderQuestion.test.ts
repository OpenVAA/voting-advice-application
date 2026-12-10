import { normalizePreferenceOrder } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import {
  DataProvisionError,
  DataRoot,
  getEffectiveRankingBounds,
  isMissingValue,
  isObjectType,
  MISSING_VALUE,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_TYPE
} from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';
import type { Choice, Id, PreferenceOrderQuestionData } from '../../../internal';

const questionData = getTestData().questions.questions;
const objData = questionData.find((q) => q.type === QUESTION_TYPE.PreferenceOrder);
if (!objData) throw new Error('Test setup error: Test data does not contain a PreferenceOrder question');

const binaryChoices: Array<Choice<undefined>> = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' }
];

describe('Registration and encoding', () => {
  test('Should load as a matchable PreferenceOrderQuestion with one dimension per choice pair', () => {
    const q = getTestDataRoot().getQuestion(objData.id);
    expect(isObjectType(q, OBJECT_TYPE.PreferenceOrderQuestion)).toBe(true);
    expect(q).toBeInstanceOf(PreferenceOrderQuestion);
    expect(q.isMatchable).toBe(true);
    expect(q.normalizedDimensions).toBe(6);
  });

  test('Should normalize a ranking exactly as the core helper does', () => {
    const q = getTestDataRoot().getQuestion(objData.id) as PreferenceOrderQuestion;
    const ranking = ['choice-3', 'choice-1', 'choice-4', 'choice-2'];
    expect(q.normalizeValue(ranking)).toEqual(
      normalizePreferenceOrder({ choiceIds: q.choices.map((c) => c.id), ranking })
    );
  });

  test('Should collapse to a single dimension and a scalar for two choices', () => {
    const q = getTestDataRoot().getQuestion(objData.id) as PreferenceOrderQuestion;
    q.data.choices = binaryChoices;
    expect(q.normalizedDimensions).toBe(1);
    expect(typeof q.normalizeValue(['b', 'a'])).toBe('number');
  });
});

const fourChoices: Array<Choice<undefined>> = [
  { id: 'choice-1', label: 'One' },
  { id: 'choice-2', label: 'Two' },
  { id: 'choice-3', label: 'Three' },
  { id: 'choice-4', label: 'Four' }
];

function makeQuestion(
  options: Partial<Pick<PreferenceOrderQuestionData, 'choices' | 'min' | 'max'>> = {}
): PreferenceOrderQuestion {
  return new PreferenceOrderQuestion({
    data: {
      id: 'question-ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Ranking',
      categoryId: 'X',
      choices: fourChoices,
      ...options
    },
    root: new DataRoot()
  });
}

describe('Validity', () => {
  const q = makeQuestion();

  test('Should drop stale ids and keep the rank order', () => {
    expect(q.ensureValue(['choice-3', 'gone', 'choice-1'])).toEqual(['choice-3', 'choice-1']);
  });

  test('Should treat a duplicate, even of a stale id, as missing', () => {
    expect(q.ensureValue(['choice-1', 'choice-1'])).toBe(MISSING_VALUE);
    expect(q.ensureValue(['gone', 'gone', 'choice-1'])).toBe(MISSING_VALUE);
  });

  test('Should treat a malformed item or a non-array as missing', () => {
    expect(q.ensureValue(['choice-1', {}])).toBe(MISSING_VALUE);
    expect(q.ensureValue('choice-1')).toBe(MISSING_VALUE);
  });

  test('Should treat an empty ranking as missing and unanswered', () => {
    expect(q.ensureValue([])).toBe(MISSING_VALUE);
    expect(q.ensureValue(['gone'])).toBe(MISSING_VALUE);
    expect(q.ensureAnswer({ value: [] })).toBeUndefined();
    expect(q.isAnswered({ value: [] })).toBe(false);
  });

  test('Should ensure a numeric item to the matching choice id', () => {
    const numeric = makeQuestion({
      choices: [
        { id: '1', label: 'One' },
        { id: '2', label: 'Two' }
      ]
    });
    expect(numeric.ensureValue([1])).toEqual(['1']);
  });
});

describe('Choices', () => {
  test('A ranking never allows duplicates, whatever its data says', () => {
    const question = new PreferenceOrderQuestion({
      data: {
        id: 'question-ranking',
        type: QUESTION_TYPE.PreferenceOrder,
        name: 'Ranking',
        categoryId: 'X',
        choices: fourChoices,
        allowDuplicates: true
      } as PreferenceOrderQuestionData,
      root: new DataRoot()
    });
    expect(question.allowDuplicates).toBe(false);
    expect(question.ordered).toBe(true);
  });
});

describe('Bounds', () => {
  test('getEffectiveRankingBounds derives the effective bounds', () => {
    expect(getEffectiveRankingBounds(4)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveRankingBounds(4, null, null)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveRankingBounds(4, 2)).toEqual({ min: 2, max: 4 });
    expect(getEffectiveRankingBounds(4, undefined, 2)).toEqual({ min: 1, max: 2 });
    expect(getEffectiveRankingBounds(4, 2, 3)).toEqual({ min: 2, max: 3 });
    expect(getEffectiveRankingBounds(4, 6, 9)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveRankingBounds(4, 2, 9)).toEqual({ min: 2, max: 4 });
  });

  test('getEffectiveRankingBounds rejects the bounds the constructor rejects', () => {
    expect(() => getEffectiveRankingBounds(4, 1.5)).toThrow(DataProvisionError);
    expect(() => getEffectiveRankingBounds(4, 0)).toThrow(DataProvisionError);
    expect(() => getEffectiveRankingBounds(4, undefined, 0)).toThrow(DataProvisionError);
    expect(() => getEffectiveRankingBounds(4, 3, 2)).toThrow(DataProvisionError);
  });

  test('The getters report the effective bounds', () => {
    const complete = makeQuestion();
    expect([complete.effectiveMin, complete.effectiveMax, complete.requiresCompleteRanking]).toEqual([4, 4, true]);
    const partial = makeQuestion({ min: 2 });
    expect([partial.effectiveMin, partial.effectiveMax, partial.requiresCompleteRanking]).toEqual([2, 4, false]);
    const clamped = makeQuestion({ min: 6 });
    expect([clamped.effectiveMin, clamped.effectiveMax, clamped.requiresCompleteRanking]).toEqual([4, 4, true]);
  });

  test('The constructor rejects impossible bounds', () => {
    expect(() => makeQuestion({ min: 1.5 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ max: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ min: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ min: 3, max: 2 })).toThrow(DataProvisionError);
  });

  test('The constructor clamps bounds above the choice count', () => {
    expect(() => makeQuestion({ min: 6 })).not.toThrow();
    expect(() => makeQuestion({ max: 9 })).not.toThrow();
  });

  test('isAnswered requires a complete ranking when neither bound is set', () => {
    const q = makeQuestion();
    expect(q.isAnswered({ value: ['choice-4', 'choice-3', 'choice-2', 'choice-1'] })).toBe(true);
    expect(q.isAnswered({ value: ['choice-4', 'choice-3', 'choice-2'] })).toBe(false);
  });

  test('isAnswered checks the ranked count against the bounds', () => {
    const q = makeQuestion({ min: 2, max: 3 });
    expect(q.isAnswered({ value: ['choice-1', 'choice-2'] })).toBe(true);
    expect(q.isAnswered({ value: ['choice-1'] })).toBe(false);
    expect(q.isAnswered({ value: ['choice-1', 'choice-2', 'choice-3', 'choice-4'] })).toBe(false);
  });

  test('isAnswered counts after dropping stale ids', () => {
    const q = makeQuestion({ min: 2 });
    expect(q.isAnswered({ value: ['choice-1', 'gone', 'choice-2'] })).toBe(true);
  });

  test('Bounds never reach matching', () => {
    const q = makeQuestion();
    const value = ['choice-1', 'choice-2'];
    expect(q.isAnswered({ value })).toBe(false);
    const normalized = q.normalizeValue(value) as Array<unknown>;
    expect(normalized.some((c) => isMissingValue(c))).toBe(false);
  });
});

describe('Parity with the core helper', () => {
  test('Every top-k ranking of five choices normalizes as normalizePreferenceOrder does', () => {
    const choiceIds = ['a', 'b', 'c', 'd', 'e'];
    const q = makeQuestion({ choices: choiceIds.map((id) => ({ id, label: id.toUpperCase() })) });
    const rankings = new Array<Array<Id>>();
    function extend(prefix: Array<Id>): void {
      if (prefix.length) rankings.push(prefix);
      for (const id of choiceIds) if (!prefix.includes(id)) extend([...prefix, id]);
    }
    extend([]);
    expect(rankings).toHaveLength(325);
    for (const ranking of rankings)
      expect(q.normalizeValue(ranking)).toEqual(normalizePreferenceOrder({ choiceIds, ranking }));
  });
});
