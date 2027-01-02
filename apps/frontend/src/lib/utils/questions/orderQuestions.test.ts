/**
 * The orders of the questions one or more entities are read by, over real questions of each kind.
 */

import { DataRoot, QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { DISTANCE_METRIC } from '@openvaa/matching';
import { describe, expect, it } from 'vitest';
import { categoriesDisplay, orderQuestions, QUESTION_ORDER } from './orderQuestions';
import type { HasAnswers, Id } from '@openvaa/core';
import type { QuestionOrder } from './orderQuestions';

const SCALE = [1, 2, 3].map((n) => ({ id: `${n}`, label: `${n}`, normalizableValue: n }));
const OPTIONS = ['a', 'b', 'c'].map((id) => ({ id, label: id }));

const root = new DataRoot();
root.provideQuestionData({
  categories: ['one', 'two'].map((id, order) => ({ id, name: id, type: QUESTION_CATEGORY_TYPE.Opinion, order })),
  questions: [
    { id: 'tax', categoryId: 'one', type: QUESTION_TYPE.SingleChoiceOrdinal, choices: SCALE },
    { id: 'pay', categoryId: 'one', type: QUESTION_TYPE.SingleChoiceOrdinal, choices: SCALE },
    { id: 'rank', categoryId: 'two', type: QUESTION_TYPE.PreferenceOrder, choices: OPTIONS },
    { id: 'free', categoryId: 'two', type: QUESTION_TYPE.Boolean },
    { id: 'age', categoryId: 'two', type: QUESTION_TYPE.Number, min: 0, max: 10 },
    { id: 'rangeless', categoryId: 'two', type: QUESTION_TYPE.Number },
    { id: 'many', categoryId: 'two', type: QUESTION_TYPE.MultipleChoiceCategorical, choices: OPTIONS }
  ].map((question, order) => ({ ...question, name: question.id, order })) as never
});
const QUESTIONS = ['tax', 'pay', 'rank', 'free'].map((id) => root.getQuestion(id));

function answering(values: Record<Id, unknown>): HasAnswers {
  return { answers: Object.fromEntries(Object.entries(values).map(([id, value]) => [id, { value }])) };
}

const ENTITIES = [
  answering({ tax: '1', pay: '1', rank: ['a', 'b', 'c'], free: true }),
  answering({ tax: '1', pay: '3', rank: ['a', 'b', 'c'], free: false })
];

function idsBy(
  order: QuestionOrder,
  voter: HasAnswers = answering({}),
  entities = ENTITIES,
  questions = QUESTIONS
): Array<Id> {
  return orderQuestions({
    questions,
    order,
    entities,
    voter,
    getWeight: (id) => (id === 'free' ? 2 : 1),
    distanceMetric: DISTANCE_METRIC.Manhattan
  }).map(({ id }) => id);
}

describe('orderQuestions', () => {
  it('keeps the order given', () => {
    expect(idsBy(QUESTION_ORDER.Category)).toEqual(['tax', 'pay', 'rank', 'free']);
  });

  it('has those the entities differ on the most first, across the categories', () => {
    expect(idsBy(QUESTION_ORDER.Difference)).toEqual(['pay', 'free', 'tax', 'rank']);
  });

  it('has those furthest from the voter first, and those the voter has not answered last', () => {
    const voter = answering({ tax: '3', rank: ['c', 'b', 'a'] });
    expect(idsBy(QUESTION_ORDER.Distance, voter)).toEqual(['tax', 'rank', 'pay', 'free']);
    expect(idsBy(QUESTION_ORDER.Distance, answering({ pay: '1' }))).toEqual(['pay', 'tax', 'rank', 'free']);
  });

  it('has the most important first', () => {
    expect(idsBy(QUESTION_ORDER.Weight)).toEqual(['free', 'tax', 'pay', 'rank']);
  });

  it('has a question that fewer than two entities have answered last', () => {
    const entities = [ENTITIES[0], answering({ tax: '1' })];
    expect(idsBy(QUESTION_ORDER.Difference, answering({}), entities)).toEqual(['tax', 'pay', 'rank', 'free']);
  });

  it('has a question whose reference answer has no place on its scale, or that has no scale, last', () => {
    const questions = ['age', 'rangeless', 'many', 'tax'].map((id) => root.getQuestion(id));
    const unplaced = answering({ age: 11, rangeless: 1, many: [], tax: '1' });
    const placed = answering({ age: 5, rangeless: 2, many: ['a'], tax: '1' });
    const expected = ['tax', 'age', 'rangeless', 'many'];
    expect(idsBy(QUESTION_ORDER.Difference, answering({}), [unplaced, placed], questions)).toEqual(expected);
    expect(idsBy(QUESTION_ORDER.Distance, unplaced, [placed], questions)).toEqual(expected);
  });
});

describe('categoriesDisplay', () => {
  it('has headings only in the order by category with no search', () => {
    expect(categoriesDisplay({ showCategories: true })).toBe('headings');
    expect(categoriesDisplay({ showCategories: true, isSearching: true })).toBe('tags');
    expect(categoriesDisplay({ showCategories: true, order: QUESTION_ORDER.Distance })).toBe('tags');
    expect(categoriesDisplay({ showCategories: false })).toBe('none');
  });
});
