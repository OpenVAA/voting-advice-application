import crypto from 'crypto';
import { expect, test } from 'vitest';
import {
  COORDINATE,
  MISSING_VALUE,
  ordinalScaleIssues,
  QUESTION_TYPE,
  SingleChoiceOrdinalQuestion
} from '../../../internal';
import { getTestData, getTestDataRoot, LIKERT_5_CHOICES } from '../../../testUtils';

const root = getTestDataRoot();
const questionData = getTestData().questions.questions;
const objData = questionData.find((q) => q.type === QUESTION_TYPE.SingleChoiceOrdinal);
if (!objData) throw new Error('Test setup error: Test data does not contain a SingleChoiceOrdinal question');
if (objData.choices.length < 3)
  throw new Error('Test setup error: Test data does not contain a SingleChoiceOrdinal question with enough choices');

test('Should normalize value', () => {
  const obj = root.getQuestion(objData.id) as SingleChoiceOrdinalQuestion;
  expect(obj).toBeInstanceOf(SingleChoiceOrdinalQuestion);

  const choiceIds = obj.choices.map((c) => c.id);
  const choiceValues = obj.choices.map((c) => c.normalizableValue);
  const minValue = Math.min(...choiceValues);
  const maxValue = Math.max(...choiceValues);
  const minIndex = choiceValues.indexOf(minValue);
  const maxIndex = choiceValues.indexOf(maxValue);

  // Find an index that's neither min or max
  let otherId = '';
  choiceIds.forEach((id, i) => {
    if (i !== minIndex && i !== maxIndex) otherId = id;
  });

  expect(obj.normalizeValue(choiceIds[minIndex])).toEqual(COORDINATE.Min);
  expect(obj.normalizeValue(choiceIds[maxIndex])).toEqual(COORDINATE.Max);
  expect(obj.normalizeValue(otherId)).toBeGreaterThan(COORDINATE.Min);
  expect(obj.normalizeValue(otherId)).toBeLessThan(COORDINATE.Max);
  expect(obj.normalizeValue(crypto.randomUUID())).toBe(MISSING_VALUE);
});

test('Should throw if value range is invalid', () => {
  const data = {
    id: crypto.randomUUID(),
    type: QUESTION_TYPE.SingleChoiceOrdinal,
    name: 'Test Question',
    categoryId: 'questionCategory-1',
    choices: LIKERT_5_CHOICES.map((props) => ({
      ...props,
      normalizableValue: 1
    }))
  };
  expect(() => new SingleChoiceOrdinalQuestion({ data, root }), 'Choices with zero range').toThrow();
});

test('ordinalScaleIssues refuses a scale whose values are all the same', () => {
  expect(ordinalScaleIssues([2, 2, 2])).toEqual([{ code: 'zeroRange' }]);
});

test('ordinalScaleIssues accepts values that rise or fall, evenly or not, and refuses any other order', () => {
  for (const values of [
    [1, 2, 5],
    [2, 0.5, -3],
    [1, 2]
  ])
    expect(ordinalScaleIssues(values)).toEqual([]);
  for (const values of [
    [1, 2, 2],
    [1, 3, 2]
  ])
    expect(ordinalScaleIssues(values)).toEqual([{ code: 'notMonotonic' }]);
});

test('loads a question whose stored values are in no order', () => {
  const root = getTestDataRoot();
  const { data } = root.questions!.find((q) => q instanceof SingleChoiceOrdinalQuestion)!;
  const choices = [1, 3, 2].map((normalizableValue, index) => ({
    id: `${index}`,
    label: `${index}`,
    normalizableValue
  }));
  expect(() => new SingleChoiceOrdinalQuestion({ data: { ...data, choices } as typeof data, root })).not.toThrow();
});
