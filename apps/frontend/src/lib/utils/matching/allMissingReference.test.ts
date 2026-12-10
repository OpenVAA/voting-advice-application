import { DataRoot, MultipleChoiceCategoricalQuestion, SingleChoiceOrdinalQuestion } from '@openvaa/data';
import { DISTANCE_METRIC, MatchingAlgorithm, MISSING_VALUE_METHOD } from '@openvaa/matching';
import { describe, expect, test } from 'vitest';
import type { AnswerDict, HasAnswers, MatchableQuestion } from '@openvaa/core';

const root = new DataRoot();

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

const likert = new SingleChoiceOrdinalQuestion({
  root,
  data: {
    id: 'lk',
    type: 'singleChoiceOrdinal',
    name: '',
    categoryId: 'X',
    choices: [1, 2, 3, 4, 5].map((n) => ({ id: `c${n}`, label: `${n}`, normalizableValue: n }))
  }
});

function entity(values: Record<string, unknown>): HasAnswers {
  const answers: AnswerDict = {};
  for (const [id, value] of Object.entries(values)) answers[id] = { value };
  return { answers };
}

const target = entity({ mc: ['a'], lk: 'c4' });

const algorithm = new MatchingAlgorithm({
  distanceMetric: DISTANCE_METRIC.Manhattan,
  missingValueOptions: { method: MISSING_VALUE_METHOD.RelativeMaximum }
});

function distance(questions: Array<MatchableQuestion>, reference: HasAnswers): number {
  const matches = algorithm.match({ questions, reference, targets: [target] });
  const match = matches.find((m) => m.target === target);
  if (!match) throw new Error('No match for the target');
  return match.distance;
}

describe('a voter answer that normalises to all-missing', () => {
  const questions: Array<MatchableQuestion> = [multipleChoice, likert];

  test('an empty multiple-choice selection drops its question', () => {
    expect(distance(questions, entity({ mc: [], lk: 'c5' }))).toBeCloseTo(distance([likert], entity({ lk: 'c5' })), 10);
  });

  test('a stale multiple-choice id drops its question', () => {
    expect(distance(questions, entity({ mc: ['zzz'], lk: 'c5' }))).toBeCloseTo(
      distance([likert], entity({ lk: 'c5' })),
      10
    );
  });

  test('a stale Likert id drops its question', () => {
    expect(distance(questions, entity({ mc: ['a'], lk: 'c9' }))).toBeCloseTo(
      distance([multipleChoice], entity({ mc: ['a'] })),
      10
    );
  });

  test('a voter whose only answer is an empty selection has no answers matching the questions', () => {
    expect(() => algorithm.match({ questions, reference: entity({ mc: [] }), targets: [target] })).toThrow(
      'Reference has no answers matching the questions'
    );
  });
});
