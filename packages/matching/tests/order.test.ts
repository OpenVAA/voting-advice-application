import { COORDINATE, MISSING_VALUE, normalizeCoordinate } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import { Candidate } from './utils';
import { DISTANCE_METRIC } from '../src/distance';
import { measureMeanDifference, measureMeanDistance, orderByDifference, orderByDistance } from '../src/order';
import { OrdinalQuestion, PreferenceOrderQuestion } from '../src/question';
import type { CoordinateOrMissing, Id, MatchableQuestion } from '@openvaa/core';

const distanceMetric = DISTANCE_METRIC.Manhattan;

const [a, b, c] = ['a', 'b', 'c'].map((id) => OrdinalQuestion.fromLikert({ id, scale: 5 }));
const ranking = new PreferenceOrderQuestion({ id: 'ranking', values: ['A', 'B', 'C'].map((id) => ({ id })) });

/** A number question for which an answer out of its range is missing. */
const number: MatchableQuestion = {
  id: 'number',
  normalizeValue: (value) =>
    typeof value === 'number' && value >= 0 && value <= 10
      ? normalizeCoordinate({ value, min: 0, max: 10 })
      : MISSING_VALUE
};

/** A multiple-choice question for which an empty selection is missing. */
const multipleChoice: MatchableQuestion = {
  id: 'multipleChoice',
  normalizedDimensions: 2,
  normalizeValue: (value): Array<CoordinateOrMissing> => {
    const selected = value as Array<Id> | undefined;
    return ['A', 'B'].map((id) =>
      selected?.length ? (selected.includes(id) ? COORDINATE.Max : COORDINATE.Min) : MISSING_VALUE
    );
  }
};

/** A question that cannot normalize any answer, as a number question with no range. */
const unmatchable: MatchableQuestion = {
  id: 'unmatchable',
  isMatchable: false,
  normalizeValue: () => {
    throw new Error('Not supported');
  }
};

/** An entity whose Likert answers are given by their number. */
function answering(values: Record<Id, unknown>): Candidate {
  return new Candidate(
    Object.fromEntries(
      Object.entries(values).map(([id, value]) => [
        id,
        { value: [a, b, c].some((q) => q.id === id) ? `choice_${value}` : value }
      ])
    )
  );
}

function ids(questions: ReadonlyArray<MatchableQuestion>): Array<Id> {
  return questions.map(({ id }) => id);
}

describe('measureMeanDifference', () => {
  test('is the mean distance of the pairs of targets', () => {
    const targets = [answering({ a: 1 }), answering({ a: 3 }), answering({ a: 5 })];
    expect(measureMeanDifference({ question: a, targets, distanceMetric })).toBeCloseTo((0.5 + 1 + 0.5) / 3);
  });

  test('leaves out the targets that have not answered', () => {
    const targets = [answering({ a: 1 }), answering({}), answering({ a: 5 })];
    expect(measureMeanDifference({ question: a, targets, distanceMetric })).toBe(1);
  });

  test('is undefined with fewer than two answers', () => {
    expect(measureMeanDifference({ question: a, targets: [], distanceMetric })).toBeUndefined();
    const targets = [answering({ a: 1 }), answering({})];
    expect(measureMeanDifference({ question: a, targets, distanceMetric })).toBeUndefined();
  });
});

describe('measureMeanDistance', () => {
  test('is the mean distance from the reference to the targets that have answered', () => {
    const targets = [answering({ a: 1 }), answering({}), answering({ a: 3 })];
    expect(measureMeanDistance({ question: a, reference: answering({ a: 1 }), targets, distanceMetric })).toBe(0.25);
  });

  test('uses the metric given', () => {
    const params = {
      question: ranking,
      reference: answering({ ranking: ['A', 'B', 'C'] }),
      targets: [answering({ ranking: ['A', 'C', 'B'] })]
    };
    expect(measureMeanDistance({ ...params, distanceMetric: DISTANCE_METRIC.Manhattan })).toBeCloseTo(1 / 3);
    expect(measureMeanDistance({ ...params, distanceMetric: DISTANCE_METRIC.Euclidean })).toBeCloseTo(1 / Math.sqrt(3));
  });

  test('is undefined without an answer from the reference or from any target', () => {
    const answered = answering({ a: 1 });
    const unanswered = answering({});
    expect(
      measureMeanDistance({ question: a, reference: unanswered, targets: [answered], distanceMetric })
    ).toBeUndefined();
    expect(
      measureMeanDistance({ question: a, reference: answered, targets: [unanswered], distanceMetric })
    ).toBeUndefined();
  });
});

describe('orderByDifference', () => {
  test('has the most divisive first, keeps ties in the order given and does not change the input', () => {
    const questions = [a, b, c, ranking];
    const targets = [
      answering({ a: 1, b: 1, c: 2, ranking: ['A', 'B', 'C'] }),
      answering({ a: 1, b: 5, c: 2, ranking: ['C', 'B', 'A'] })
    ];
    expect(ids(orderByDifference({ questions, targets, distanceMetric }))).toEqual(['b', 'ranking', 'a', 'c']);
    expect(questions).toEqual([a, b, c, ranking]);
  });

  test('has the questions that cannot be measured last, after those of no difference, in the order given', () => {
    const targets = [
      answering({ unmatchable: 1, number: 11, multipleChoice: [], a: 1, b: 1, c: 1 }),
      answering({ unmatchable: 2, number: 1, multipleChoice: ['A'], b: 1, c: 5 })
    ];
    const questions = [unmatchable, number, multipleChoice, a, b, c];
    expect(ids(orderByDifference({ questions, targets, distanceMetric }))).toEqual([
      'c',
      'b',
      'unmatchable',
      'number',
      'multipleChoice',
      'a'
    ]);
  });
});

describe('orderByDistance', () => {
  test('has the furthest from the reference first and keeps ties in the order given', () => {
    const reference = answering({ a: 1, b: 1, c: 1 });
    const targets = [answering({ a: 2, b: 5, c: 2 }), answering({ a: 2, b: 3, c: 2 })];
    expect(ids(orderByDistance({ questions: [a, b, c], reference, targets, distanceMetric }))).toEqual(['b', 'a', 'c']);
  });

  test('has the questions the reference has no matchable answer to last, in the order given', () => {
    const reference = answering({ unmatchable: 1, number: 11, multipleChoice: [], b: 1, c: 1 });
    const targets = [answering({ unmatchable: 2, number: 1, multipleChoice: ['A'], a: 1, b: 1, c: 5 })];
    const questions = [unmatchable, number, multipleChoice, a, b, c];
    expect(ids(orderByDistance({ questions, reference, targets, distanceMetric }))).toEqual([
      'c',
      'b',
      'unmatchable',
      'number',
      'multipleChoice',
      'a'
    ]);
  });
});
