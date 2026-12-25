import { normalizePreferenceOrder } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import {
  DataProvisionError,
  DataRoot,
  getDefaultSelectionBounds,
  getEffectiveSelectionBounds,
  isMissingValue,
  isObjectType,
  isSelectionCountWithinBounds,
  MISSING_VALUE,
  OBJECT_TYPE,
  PreferenceOrderQuestion,
  QUESTION_TYPE
} from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';
import type { Choice, PreferenceOrderQuestionData } from '../../../internal';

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
  options: Partial<Pick<PreferenceOrderQuestionData, 'choices' | 'minSelections' | 'maxSelections'>> = {}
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
  test('getEffectiveSelectionBounds derives the effective bounds', () => {
    expect(getEffectiveSelectionBounds(4)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveSelectionBounds(4, null, null)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveSelectionBounds(4, 2)).toEqual({ min: 2, max: 4 });
    expect(getEffectiveSelectionBounds(4, undefined, 2)).toEqual({ min: 1, max: 2 });
    expect(getEffectiveSelectionBounds(4, 2, 3)).toEqual({ min: 2, max: 3 });
    expect(getEffectiveSelectionBounds(4, 6, 9)).toEqual({ min: 4, max: 4 });
    expect(getEffectiveSelectionBounds(4, 2, 9)).toEqual({ min: 2, max: 4 });
    expect(getEffectiveSelectionBounds(4, null, null, { min: 1, max: 4 })).toEqual({ min: 1, max: 4 });
  });

  test('getDefaultSelectionBounds takes one to every choice, and every choice of a ranking', () => {
    expect(getDefaultSelectionBounds(QUESTION_TYPE.MultipleChoiceCategorical, 4)).toEqual({ min: 1, max: 4 });
    expect(getDefaultSelectionBounds(QUESTION_TYPE.PreferenceOrder, 4)).toEqual({ min: 4, max: 4 });
  });

  test('getEffectiveSelectionBounds is idempotent', () => {
    for (const n of [1, 2, 5]) {
      const values = [undefined, ...Array.from({ length: n }, (_, i) => i + 1)];
      for (const min of values)
        for (const max of values) {
          if (min != null && max != null && min > max) continue;
          const e = getEffectiveSelectionBounds(n, min, max);
          expect(getEffectiveSelectionBounds(n, e.min, e.max)).toEqual(e);
        }
    }
  });

  test('getEffectiveSelectionBounds rejects the bounds the constructor rejects', () => {
    expect(() => getEffectiveSelectionBounds(4, 1.5)).toThrow(DataProvisionError);
    expect(() => getEffectiveSelectionBounds(4, 0)).toThrow(DataProvisionError);
    expect(() => getEffectiveSelectionBounds(4, undefined, 0)).toThrow(DataProvisionError);
    expect(() => getEffectiveSelectionBounds(4, 3, 2)).toThrow(DataProvisionError);
  });

  test('isSelectionCountWithinBounds includes both bounds', () => {
    const bounds = { min: 2, max: 3 };
    expect([1, 2, 3, 4].map((count) => isSelectionCountWithinBounds(count, bounds))).toEqual([
      false,
      true,
      true,
      false
    ]);
  });

  test('The getters report the bounds', () => {
    const complete = makeQuestion();
    expect([complete.minSelections, complete.maxSelections]).toEqual([null, null]);
    expect([complete.effectiveMinSelections, complete.effectiveMaxSelections]).toEqual([4, 4]);
    const partial = makeQuestion({ minSelections: 2 });
    expect([partial.minSelections, partial.maxSelections]).toEqual([2, null]);
    expect([partial.effectiveMinSelections, partial.effectiveMaxSelections]).toEqual([2, 4]);
    const capped = makeQuestion({ maxSelections: 3 });
    expect([capped.effectiveMinSelections, capped.effectiveMaxSelections]).toEqual([1, 3]);
  });

  test('The constructor rejects impossible bounds', () => {
    expect(() => makeQuestion({ minSelections: 1.5 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ maxSelections: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 3, maxSelections: 2 })).toThrow(DataProvisionError);
  });

  test('The constructor rejects bounds above the choice count', () => {
    expect(() => makeQuestion({ minSelections: 6 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ maxSelections: 9 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 4, maxSelections: 4 })).not.toThrow();
  });

  test('isAnswered requires a complete ranking when neither bound is set', () => {
    const q = makeQuestion();
    expect(q.isAnswered({ value: ['choice-4', 'choice-3', 'choice-2', 'choice-1'] })).toBe(true);
    expect(q.isAnswered({ value: ['choice-4', 'choice-3', 'choice-2'] })).toBe(false);
  });

  test('isAnswered checks the ranked count against the bounds', () => {
    const q = makeQuestion({ minSelections: 2, maxSelections: 3 });
    expect(q.isAnswered({ value: ['choice-1', 'choice-2'] })).toBe(true);
    expect(q.isAnswered({ value: ['choice-1'] })).toBe(false);
    expect(q.isAnswered({ value: ['choice-1', 'choice-2', 'choice-3', 'choice-4'] })).toBe(false);
  });

  test('isAnswered counts after dropping stale ids', () => {
    const q = makeQuestion({ minSelections: 2 });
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
