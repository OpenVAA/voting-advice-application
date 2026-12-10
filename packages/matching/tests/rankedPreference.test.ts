import { MISSING_VALUE, normalizePreferenceOrder } from '@openvaa/core';
import { describe, expect, test } from 'vitest';
import { Candidate } from './utils';
import { MatchingAlgorithm } from '../src/algorithms';
import { DISTANCE_METRIC } from '../src/distance';
import { MISSING_VALUE_METHOD } from '../src/missingValue';
import { OrdinalQuestion, RankedPreferenceQuestion } from '../src/question';
import type { DistanceMetric } from '../src/distance';
import type { MissingValueMethod } from '../src/missingValue';

const CHOICES = ['A', 'B', 'C', 'D'];

function rankingQuestion(choiceIds: Array<string> = CHOICES): RankedPreferenceQuestion {
  return new RankedPreferenceQuestion({ id: 'r', values: choiceIds.map((id) => ({ id })) });
}

function algorithm(distanceMetric: DistanceMetric, method: MissingValueMethod): MatchingAlgorithm {
  return new MatchingAlgorithm({ distanceMetric, missingValueOptions: { method } });
}

/**
 * Every ordering of `items`.
 */
function permutations<TItem>(items: Array<TItem>): Array<Array<TItem>> {
  if (items.length <= 1) return [items.slice()];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])
  );
}

/**
 * Every ordered list of `k` distinct items for `k` = 1 … `items.length`.
 */
function topKLists<TItem>(items: Array<TItem>): Array<Array<TItem>> {
  const lists = new Array<Array<TItem>>();
  function extend(prefix: Array<TItem>): void {
    if (prefix.length > 0) lists.push(prefix);
    for (const item of items) if (!prefix.includes(item)) extend([...prefix, item]);
  }
  extend([]);
  return lists;
}

/**
 * The relation of a pair in a possibly partial ranking: 1 when `a` is above `b`, -1 when below, 0 when both are unranked.
 */
function relation(ranking: Array<string>, a: string, b: string): number {
  const ia = ranking.indexOf(a);
  const ib = ranking.indexOf(b);
  if (ia === -1 && ib === -1) return 0;
  if (ib === -1 || (ia !== -1 && ia < ib)) return 1;
  return -1;
}

/**
 * The distance between two rankings with a penalty of 1 for each pair ordered oppositely and 1/2 for each pair exactly one of them leaves tied, normalised by the number of pairs. For complete rankings this is the normalised Kendall tau distance.
 */
function penaltyHalfDistance(choiceIds: Array<string>, a: Array<string>, b: Array<string>): number {
  let sum = 0;
  let pairs = 0;
  for (let i = 0; i < choiceIds.length; i++) {
    for (let j = i + 1; j < choiceIds.length; j++) {
      const ra = relation(a, choiceIds[i], choiceIds[j]);
      const rb = relation(b, choiceIds[i], choiceIds[j]);
      if (ra !== 0 && rb !== 0 && ra !== rb) sum += 1;
      else if ((ra === 0) !== (rb === 0)) sum += 0.5;
      pairs++;
    }
  }
  return sum / pairs;
}

/**
 * The number of pairs two complete rankings order oppositely.
 */
function discordantPairs(a: Array<string>, b: Array<string>): number {
  let count = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      if (b.indexOf(a[i]) > b.indexOf(a[j])) count++;
    }
  }
  return count;
}

describe('RankedPreferenceQuestion through MatchingAlgorithm', () => {
  test('a swap of the top two choices gives the Kendall distance 1/6', () => {
    const question = rankingQuestion();
    const voter = new Candidate({ r: { value: ['A', 'B', 'C', 'D'] } });
    const target = new Candidate({ r: { value: ['B', 'A', 'C', 'D'] } });
    const matches = algorithm(DISTANCE_METRIC.Manhattan, MISSING_VALUE_METHOD.Neutral).match({
      questions: [question],
      reference: voter,
      targets: [target]
    });
    expect(matches.find((m) => m.target === target)?.distance).toBeCloseTo(1 / 6, 10);
  });

  test('normalizeValue equals the core helper', () => {
    expect(rankingQuestion().normalizeValue(['C', 'A'])).toEqual(
      normalizePreferenceOrder({ choiceIds: CHOICES, ranking: ['C', 'A'] })
    );
  });
});

describe('Worked distances', () => {
  const targetRankings: Array<Array<string> | undefined> = [
    ['B', 'A', 'C', 'D'],
    ['A', 'C', 'B', 'D'],
    ['C', 'D', 'A', 'B'],
    ['D', 'C', 'B', 'A'],
    ['A', 'B'],
    ['D'],
    undefined
  ];

  const rows: Array<{
    name: string;
    voter: Array<string>;
    metric: DistanceMetric;
    method: MissingValueMethod;
    expected: Array<number>;
  }> = [
    {
      name: 'Manhattan, Neutral',
      voter: ['A', 'B', 'C', 'D'],
      metric: DISTANCE_METRIC.Manhattan,
      method: MISSING_VALUE_METHOD.Neutral,
      expected: [0.1667, 0.1667, 0.6667, 1.0, 0.0833, 0.75, 0.5]
    },
    {
      name: 'Manhattan, RelativeMaximum',
      voter: ['A', 'B', 'C', 'D'],
      metric: DISTANCE_METRIC.Manhattan,
      method: MISSING_VALUE_METHOD.RelativeMaximum,
      expected: [0.1667, 0.1667, 0.6667, 1.0, 0.0833, 0.75, 1.0]
    },
    {
      name: 'Directional, Neutral',
      voter: ['A', 'B', 'C', 'D'],
      metric: DISTANCE_METRIC.Directional,
      method: MISSING_VALUE_METHOD.Neutral,
      expected: [0.1667, 0.1667, 0.6667, 1.0, 0.0833, 0.75, 0.5]
    },
    {
      name: 'Euclidean, Neutral',
      voter: ['A', 'B', 'C', 'D'],
      metric: DISTANCE_METRIC.Euclidean,
      method: MISSING_VALUE_METHOD.Neutral,
      expected: [0.4082, 0.4082, 0.8165, 1.0, 0.2041, 0.7906, 0.5]
    },
    {
      name: 'voter top-2 B>A, Manhattan, RelativeMaximum',
      voter: ['B', 'A'],
      metric: DISTANCE_METRIC.Manhattan,
      method: MISSING_VALUE_METHOD.RelativeMaximum,
      expected: [0.0833, 0.4167, 0.9167, 0.75, 0.1667, 0.6667, 0.9167]
    }
  ];

  for (const { name, voter, metric, method, expected } of rows) {
    test(name, () => {
      const question = rankingQuestion();
      const targets = targetRankings.map((value) => new Candidate(value ? { r: { value } } : {}));
      const matches = algorithm(metric, method).match({
        questions: [question],
        reference: new Candidate({ r: { value: voter } }),
        targets
      });
      const distances = targets.map((t) => matches.find((m) => m.target === t)?.distance);
      distances.forEach((distance, i) => expect(distance, `target ${i}`).toBeCloseTo(expected[i], 3));
    });
  }
});

describe('Distance properties', () => {
  test('over all complete rankings of four choices Manhattan equals the normalised Kendall tau and Directional equals Manhattan', () => {
    const question = rankingQuestion();
    const rankings = permutations(CHOICES);
    const targets = rankings.map((value) => new Candidate({ r: { value } }));
    const manhattan = algorithm(DISTANCE_METRIC.Manhattan, MISSING_VALUE_METHOD.Neutral);
    const directional = algorithm(DISTANCE_METRIC.Directional, MISSING_VALUE_METHOD.Neutral);
    let maxKendallError = 0;
    let maxDirectionalError = 0;
    let compared = 0;
    for (const voterRanking of rankings) {
      const reference = new Candidate({ r: { value: voterRanking } });
      const manhattanMatches = manhattan.match({ questions: [question], reference, targets });
      const directionalMatches = directional.match({ questions: [question], reference, targets });
      targets.forEach((target, i) => {
        const m = manhattanMatches.find((match) => match.target === target)!.distance;
        const d = directionalMatches.find((match) => match.target === target)!.distance;
        maxKendallError = Math.max(maxKendallError, Math.abs(m - discordantPairs(voterRanking, rankings[i]) / 6));
        maxDirectionalError = Math.max(maxDirectionalError, Math.abs(d - m));
        compared++;
      });
    }
    expect(rankings.length).toBe(24);
    expect(compared).toBe(576);
    expect(maxKendallError).toBeLessThan(1e-12);
    expect(maxDirectionalError).toBeLessThan(1e-12);
  });

  // 325 match runs over 325 targets: under a full parallel `yarn test:unit` it takes several times its lone run of under a second, past the default 5 s.
  test('over every top-k list of five choices Manhattan equals the penalty-1/2 distance', { timeout: 30_000 }, () => {
    const choiceIds = ['A', 'B', 'C', 'D', 'E'];
    const question = rankingQuestion(choiceIds);
    const lists = topKLists(choiceIds);
    const targets = lists.map((value) => new Candidate({ r: { value } }));
    const manhattan = algorithm(DISTANCE_METRIC.Manhattan, MISSING_VALUE_METHOD.Neutral);
    let maxError = 0;
    let compared = 0;
    for (const voterList of lists) {
      const matches = manhattan.match({
        questions: [question],
        reference: new Candidate({ r: { value: voterList } }),
        targets
      });
      targets.forEach((target, i) => {
        const distance = matches.find((match) => match.target === target)!.distance;
        maxError = Math.max(maxError, Math.abs(distance - penaltyHalfDistance(choiceIds, voterList, lists[i])));
        compared++;
      });
    }
    expect(lists.length).toBe(325);
    expect(compared).toBe(105625);
    expect(maxError).toBeLessThan(1e-12);
  });
});

describe('Weighting and SubMatch', () => {
  const likert = OrdinalQuestion.fromLikert({ id: 'l', scale: 5 });
  const ranking = rankingQuestion();
  const voter = new Candidate({ l: { value: 'choice_5' }, r: { value: ['A', 'B', 'C', 'D'] } });
  const candidate = new Candidate({ l: { value: 'choice_4' }, r: { value: ['B', 'A', 'C', 'D'] } });
  const manhattan = algorithm(DISTANCE_METRIC.Manhattan, MISSING_VALUE_METHOD.Neutral);

  test('a Likert question and a ranking question average with equal weight', () => {
    const [match] = manhattan.match({ questions: [likert, ranking], reference: voter, targets: [candidate] });
    expect(match.distance).toBeCloseTo(0.2083, 3);
  });

  test('a question weight applies to the ranking question as a whole', () => {
    const [match] = manhattan.match({
      questions: [likert, ranking],
      reference: voter,
      targets: [candidate],
      options: { questionWeights: { r: 2 } }
    });
    expect(match.distance).toBeCloseTo(0.1944, 3);
  });

  test('a group holding only the ranking question gives one SubMatch of its distance', () => {
    const [match] = manhattan.match({
      questions: [likert, ranking],
      reference: voter,
      targets: [candidate],
      options: { questionGroups: [{ questions: [ranking] }] }
    });
    expect(match.subMatches).toHaveLength(1);
    expect(match.subMatches[0].distance).toBeCloseTo(0.1667, 3);
  });
});

describe('RankedPreferenceQuestion', () => {
  test('two choices give one dimension and a scalar coordinate', () => {
    const question = rankingQuestion(['A', 'B']);
    expect(question.normalizedDimensions).toBe(1);
    expect(typeof question.normalizeValue(['B'])).toBe('number');
  });

  test('four choices give six dimensions', () => {
    expect(rankingQuestion().normalizedDimensions).toBe(6);
  });

  test('a single choice throws', () => {
    expect(() => rankingQuestion(['A'])).toThrow();
  });

  test('normalizeValue throws for an unknown id, a repeated id, a non-array and a non-string item', () => {
    const question = rankingQuestion();
    expect(() => question.normalizeValue(['Z'])).toThrow('Choice with id Z not found in question.');
    expect(() => question.normalizeValue(['A', 'A'])).toThrow();
    expect(() => question.normalizeValue('A')).toThrow();
    expect(() => question.normalizeValue([1])).toThrow();
  });

  test('a missing or empty value gives all-missing coordinates', () => {
    const question = rankingQuestion();
    const allMissing = Array.from({ length: 6 }, () => MISSING_VALUE);
    expect(question.normalizeValue(null)).toEqual(allMissing);
    expect(question.normalizeValue(undefined)).toEqual(allMissing);
    expect(question.normalizeValue([])).toEqual(allMissing);
  });

  test('every top-k list of five choices normalizes as the core helper does', () => {
    const choiceIds = ['A', 'B', 'C', 'D', 'E'];
    const question = rankingQuestion(choiceIds);
    const lists = topKLists(choiceIds);
    const mismatches = lists.filter(
      (ranking) =>
        JSON.stringify(question.normalizeValue(ranking)) !==
        JSON.stringify(normalizePreferenceOrder({ choiceIds, ranking }))
    );
    expect(lists.length).toBe(325);
    expect(mismatches).toEqual([]);
  });
});
