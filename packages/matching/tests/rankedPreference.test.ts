import { normalizePreferenceOrder } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import { Candidate } from './utils';
import { MatchingAlgorithm } from '../src/algorithms';
import { DISTANCE_METRIC } from '../src/distance';
import { MISSING_VALUE_METHOD } from '../src/missingValue';
import { RankedPreferenceQuestion } from '../src/question';

const CHOICES = ['A', 'B', 'C', 'D'];

function rankingQuestion(choiceIds: Array<string> = CHOICES): RankedPreferenceQuestion {
  return new RankedPreferenceQuestion({ id: 'r', values: choiceIds.map((id) => ({ id })) });
}

describe('RankedPreferenceQuestion through MatchingAlgorithm', () => {
  test('a swap of the top two choices gives the Kendall distance 1/6', () => {
    const question = rankingQuestion();
    const voter = new Candidate({ r: { value: ['A', 'B', 'C', 'D'] } });
    const target = new Candidate({ r: { value: ['B', 'A', 'C', 'D'] } });
    const algorithm = new MatchingAlgorithm({
      distanceMetric: DISTANCE_METRIC.Manhattan,
      missingValueOptions: { method: MISSING_VALUE_METHOD.Neutral }
    });
    const matches = algorithm.match({ questions: [question], reference: voter, targets: [target] });
    expect(matches.find((m) => m.target === target)?.distance).toBeCloseTo(1 / 6, 10);
  });

  test('normalizeValue equals the core helper', () => {
    expect(rankingQuestion().normalizeValue(['C', 'A'])).toEqual(
      normalizePreferenceOrder({ choiceIds: CHOICES, ranking: ['C', 'A'] })
    );
  });
});
