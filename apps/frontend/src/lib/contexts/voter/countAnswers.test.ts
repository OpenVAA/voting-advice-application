import {
  DataRoot,
  DateQuestion,
  MultipleChoiceCategoricalQuestion,
  NumberQuestion,
  SingleChoiceOrdinalQuestion
} from '@openvaa/data';
import { describe, expect, test } from 'vitest';
import { countAnswers } from './countAnswers';

const root = new DataRoot();

const likert = new SingleChoiceOrdinalQuestion({
  root,
  data: {
    id: 'likert',
    type: 'singleChoiceOrdinal',
    name: '',
    categoryId: 'X',
    choices: [1, 2, 3].map((normalizableValue) => ({ id: `l${normalizableValue}`, label: '', normalizableValue }))
  }
});

const multipleChoice = new MultipleChoiceCategoricalQuestion({
  root,
  data: {
    id: 'mc',
    type: 'multipleChoiceCategorical',
    name: '',
    categoryId: 'X',
    choices: ['a', 'b', 'c'].map((id) => ({ id, label: id }))
  }
});

const number = new NumberQuestion({
  root,
  data: { id: 'number', type: 'number', name: '', categoryId: 'X', min: 0, max: 10 }
});

const date = new DateQuestion({
  root,
  data: { id: 'date', type: 'date', name: '', categoryId: 'X', min: '2022-01-01', max: '2023-01-01' }
});

describe('countAnswers', () => {
  test('Should count the answers to the given questions only', () => {
    expect(
      countAnswers({
        questions: [likert],
        answers: { likert: { value: 'l2' }, mc: { value: ['a'] }, other: { value: 'x' } }
      })
    ).toBe(1);
  });

  test('Should count a valid multiple-choice answer', () => {
    expect(countAnswers({ questions: [likert, multipleChoice], answers: { mc: { value: ['a', 'c'] } } })).toBe(1);
  });

  test('Should not count a multiple-choice answer whose choices no longer exist', () => {
    expect(
      countAnswers({ questions: [likert, multipleChoice], answers: { likert: { value: 'l1' }, mc: { value: ['x'] } } })
    ).toBe(1);
  });

  test('Should not count, nor throw on, a number or date answer outside the question range', () => {
    const questions = [number, date];
    expect(countAnswers({ questions, answers: { number: { value: 15 }, date: { value: '2100-01-01' } } })).toBe(0);
    expect(countAnswers({ questions, answers: { number: { value: 5 }, date: { value: '2022-06-01' } } })).toBe(2);
  });

  test('Should not count missing answers', () => {
    expect(countAnswers({ questions: [likert, multipleChoice], answers: { likert: undefined } })).toBe(0);
  });
});
