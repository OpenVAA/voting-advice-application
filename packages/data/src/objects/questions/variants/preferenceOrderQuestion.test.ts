import { normalizePreferenceOrder } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import { isObjectType, OBJECT_TYPE, PreferenceOrderQuestion, QUESTION_TYPE } from '../../../internal';
import { getTestData, getTestDataRoot } from '../../../testUtils';
import type { Choice } from '../../../internal';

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
