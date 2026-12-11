import { describe, expect, test } from 'vitest';
import {
  COORDINATE,
  DataProvisionError,
  DataRoot,
  MISSING_VALUE,
  MultipleChoiceCategoricalQuestion,
  QUESTION_TYPE
} from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';
import type { Choice } from '../../../internal';

const root = getTestDataRoot();
const questionData = getTestData().questions.questions;
const objData = questionData.find((q) => q.type === QUESTION_TYPE.MultipleChoiceCategorical);
if (!objData) throw new Error('Test setup error: Test data does not contain a MultipleChoiceCategorical question');

const quaternaryChoices: Array<Choice<undefined>> = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
  { id: 'd', label: 'D' }
];
const binaryChoices: Array<Choice<undefined>> = [
  { id: '1', label: 'A' },
  { id: '2', label: 'B' }
];

test('Should be matchable', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  expect(obj).toBeInstanceOf(MultipleChoiceCategoricalQuestion);
  expect(obj.isMatchable).toBe(true);
});

test('Should have one binary subdimension per choice (no 2-choice shortcut)', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  obj.data.allowDuplicates = false;
  obj.data.ordered = false;

  obj.data.choices = quaternaryChoices;
  expect(obj.normalizedDimensions).toBe(4);

  // Unlike SingleChoiceCategoricalQuestion, a 2-choice multi-select still yields 2 dimensions: both choices can be selected simultaneously, so no single-dimension collapse is possible.
  obj.data.choices = binaryChoices;
  expect(obj.normalizedDimensions).toBe(2);
});

test('Should normalize selected choices to Max and unselected to Min in choices order', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  obj.data.allowDuplicates = false;
  obj.data.ordered = false;
  obj.data.choices = quaternaryChoices;

  const normalized = obj.normalizeValue(['a', 'c']);
  expect(normalized).toEqual([COORDINATE.Max, COORDINATE.Min, COORDINATE.Max, COORDINATE.Min]);

  // Every non-missing coordinate is exactly Max or Min (one binary subdimension per choice).
  for (const coord of normalized as Array<number>) {
    expect(coord === COORDINATE.Max || coord === COORDINATE.Min).toBe(true);
  }
});

test('Should normalize a missing value to an all-MISSING_VALUE subdimension array', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  obj.data.allowDuplicates = false;
  obj.data.ordered = false;
  obj.data.choices = quaternaryChoices;

  expect(obj.normalizeValue(MISSING_VALUE)).toEqual([MISSING_VALUE, MISSING_VALUE, MISSING_VALUE, MISSING_VALUE]);
});

test('Should normalize an empty selection ([]) to an all-MISSING_VALUE subdimension array', () => {
  const obj = root.getQuestion(objData.id) as MultipleChoiceCategoricalQuestion;
  obj.data.allowDuplicates = false;
  obj.data.ordered = false;
  obj.data.choices = quaternaryChoices;

  // Zero selections = unanswered.
  expect(obj.normalizeValue([])).toEqual([MISSING_VALUE, MISSING_VALUE, MISSING_VALUE, MISSING_VALUE]);
});

describe('Selection bounds', () => {
  function makeQuestion(bounds: { minSelections?: number | null; maxSelections?: number | null } = {}) {
    return new MultipleChoiceCategoricalQuestion({
      data: {
        id: 'question-multi',
        type: QUESTION_TYPE.MultipleChoiceCategorical,
        name: 'Multi',
        categoryId: 'X',
        choices: quaternaryChoices,
        ...bounds
      },
      root: new DataRoot()
    });
  }

  test('Should default to at least one and at most every choice', () => {
    const q = makeQuestion();
    expect([q.effectiveMinSelections, q.effectiveMaxSelections]).toEqual([1, 4]);
    expect(q.isAnswered({ value: ['a'] })).toBe(true);
    expect(q.isAnswered({ value: ['a', 'b', 'c', 'd'] })).toBe(true);
    expect(q.isAnswered({ value: [] })).toBe(false);
  });

  test('Should check the selected count against the bounds', () => {
    const q = makeQuestion({ minSelections: 2, maxSelections: 3 });
    expect([q.effectiveMinSelections, q.effectiveMaxSelections]).toEqual([2, 3]);
    expect(q.isAnswered({ value: ['a'] })).toBe(false);
    expect(q.isAnswered({ value: ['a', 'b'] })).toBe(true);
    expect(q.isAnswered({ value: ['a', 'b', 'c', 'd'] })).toBe(false);
  });

  test('Should floor a set minSelections of 0 to 1 rather than throw', () => {
    const q = makeQuestion({ minSelections: 0, maxSelections: 3 });
    expect(q.minSelections).toBe(1);
    expect([q.effectiveMinSelections, q.effectiveMaxSelections]).toEqual([1, 3]);
    expect(q.isAnswered({ value: [] })).toBe(false);
  });

  test('Should accept a maxSelections above the choice count, clamped to it', () => {
    const q = makeQuestion({ maxSelections: 9 });
    expect(q.effectiveMaxSelections).toBe(4);
  });

  test('Should refuse invalid bounds at construction', () => {
    expect(() => makeQuestion({ maxSelections: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 1.5 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: -1 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 3, maxSelections: 2 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 0, maxSelections: 0 })).toThrow(DataProvisionError);
    expect(() => makeQuestion({ minSelections: 6, maxSelections: 9 })).not.toThrow();
  });
});
