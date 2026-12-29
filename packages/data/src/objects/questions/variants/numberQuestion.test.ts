import { expect, test } from 'vitest';
import { COORDINATE, MISSING_VALUE, NumberQuestion, numberRangeIssues, QUESTION_TYPE } from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';
import type { NumberQuestionData } from '../../../internal';

const root = getTestDataRoot();
const questionData = getTestData().questions.questions;
const objData = questionData.find((q) => q.type === QUESTION_TYPE.Number);
if (!objData) throw new Error('Test setup error: Test data does not contain a Number question');

test('Should require min and max for normalization', () => {
  const obj = root.getQuestion(objData.id) as NumberQuestion;
  expect(obj).toBeInstanceOf(NumberQuestion);

  obj.data.min = undefined;
  expect(obj.isMatchable).toEqual(false);
  expect(() => obj.normalizeValue(50)).toThrow();

  obj.data.min = 0;
  obj.data.max = 100;
  expect(obj.isMatchable).toEqual(true);
});

test('Should assert and normalize value', () => {
  const obj = root.getQuestion(objData.id) as NumberQuestion;

  obj.data.min = 0;
  obj.data.max = 100;

  const number = 50;
  expect(obj.ensureValue(number)).toBe(number);
  expect(obj.ensureValue(`${number}`)).toBe(number);
  expect(obj.ensureValue('INVALID NUMBER')).toEqual(MISSING_VALUE);
  expect(obj.ensureValue([number])).toEqual(MISSING_VALUE);

  expect(obj.normalizeValue(obj.data.min)).toEqual(COORDINATE.Min);
  expect(obj.normalizeValue(obj.data.max)).toEqual(COORDINATE.Max);
  expect(obj.normalizeValue(number)).toBeGreaterThan(COORDINATE.Min);
  expect(obj.normalizeValue(number)).toBeLessThan(COORDINATE.Max);
});

test('Should normalize a value outside min and max as missing but keep it as an answer', () => {
  const obj = root.getQuestion(objData.id) as NumberQuestion;

  obj.data.min = 0;
  obj.data.max = 100;
  expect(obj.ensureValue(200)).toBe(200);
  expect(obj.normalizeValue(-100)).toEqual(MISSING_VALUE);
  expect(obj.normalizeValue(200)).toEqual(MISSING_VALUE);
  expect(obj.isAnswered({ value: 200 })).toBe(true);
});

test('numberRangeIssues refuses an empty and a reversed range', () => {
  expect(numberRangeIssues(3, 3)).toEqual([{ code: 'zeroRange' }]);
  expect(numberRangeIssues(0, 10)).toEqual([]);
  expect(numberRangeIssues(10, 0)).toEqual([{ code: 'minAboveMax' }]);
  expect(numberRangeIssues(3)).toEqual([]);
  expect(numberRangeIssues(null, null)).toEqual([]);
});

test('Should construct a question with a reversed range but not one with an empty range', () => {
  expect(() => new NumberQuestion({ data: { ...objData, min: 10, max: 0 } as NumberQuestionData, root })).not.toThrow();
  expect(() => new NumberQuestion({ data: { ...objData, min: 3, max: 3 } as NumberQuestionData, root })).toThrow();
});
