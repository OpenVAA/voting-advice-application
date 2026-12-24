import { describe, expect, test } from 'vitest';
import { COORDINATE } from './distance';
import { MISSING_VALUE } from './missingValue';
import { normalizePreferenceOrder, preferenceOrderDimensions } from './preferenceOrder';

const { Max, Min, Neutral } = COORDINATE;
const CHOICES = ['a', 'b', 'c', 'd'];

function permutations<TItem>(items: ReadonlyArray<TItem>): Array<Array<TItem>> {
  if (items.length <= 1) return [[...items]];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest])
  );
}

function encode(ranking: Array<string>, choiceIds: Array<string> = CHOICES): Array<number> {
  return normalizePreferenceOrder({ choiceIds, ranking }) as Array<number>;
}

/**
 * Every ordered list of `k` distinct items for `k` = 1 … `items.length`.
 */
function topKLists<TItem>(items: ReadonlyArray<TItem>): Array<Array<TItem>> {
  const lists = new Array<Array<TItem>>();
  function extend(prefix: Array<TItem>): void {
    if (prefix.length > 0) lists.push(prefix);
    for (const item of items) if (!prefix.includes(item)) extend([...prefix, item]);
  }
  extend([]);
  return lists;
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
 * The relation of a pair in a possibly partial ranking: 1 when `a` is above `b`, -1 when below, 0 when both are unranked.
 */
function relation(ranking: Array<string>, a: string, b: string): number {
  const ia = ranking.indexOf(a);
  const ib = ranking.indexOf(b);
  if (ia === -1 && ib === -1) return 0;
  if (ib === -1 || (ia !== -1 && ia < ib)) return 1;
  return -1;
}

describe('normalizePreferenceOrder', () => {
  test('encodes a complete ranking as one coordinate per choice pair in row-major order', () => {
    expect(normalizePreferenceOrder({ choiceIds: CHOICES, ranking: ['b', 'a', 'c', 'd'] })).toEqual([
      Min,
      Max,
      Max,
      Max,
      Max,
      Max
    ]);
    expect(preferenceOrderDimensions(4)).toBe(6);
  });

  test('encodes the choice order as all Max and its reverse as all Min', () => {
    expect(encode(['a', 'b', 'c', 'd'])).toEqual([Max, Max, Max, Max, Max, Max]);
    expect(encode(['d', 'c', 'b', 'a'])).toEqual([Min, Min, Min, Min, Min, Min]);
  });

  test('ranks every ranked choice above every unranked one and leaves unranked pairs neutral', () => {
    expect(encode(['a', 'b'])).toEqual([Max, Max, Max, Max, Max, Neutral]);
    expect(encode(['d'])).toEqual([Neutral, Neutral, Min, Neutral, Min, Min]);
  });

  test('returns a scalar coordinate for two choices', () => {
    const choiceIds = ['a', 'b'];
    expect(normalizePreferenceOrder({ choiceIds, ranking: ['b', 'a'] })).toBe(Min);
    expect(normalizePreferenceOrder({ choiceIds, ranking: ['a'] })).toBe(Max);
    expect(normalizePreferenceOrder({ choiceIds, ranking: ['b'] })).toBe(Min);
  });

  test('returns a scalar missing value for a missing or empty ranking of two choices', () => {
    const choiceIds = ['a', 'b'];
    expect(normalizePreferenceOrder({ choiceIds, ranking: MISSING_VALUE })).toBe(MISSING_VALUE);
    expect(normalizePreferenceOrder({ choiceIds, ranking: [] })).toBe(MISSING_VALUE);
  });

  test('returns all-missing coordinates for a missing or empty ranking of more than two choices', () => {
    const allMissing = new Array(6).fill(MISSING_VALUE);
    expect(normalizePreferenceOrder({ choiceIds: CHOICES, ranking: MISSING_VALUE })).toEqual(allMissing);
    expect(normalizePreferenceOrder({ choiceIds: CHOICES, ranking: [] })).toEqual(allMissing);
  });

  test('ignores ids that are not among the choices and keeps the order of the rest', () => {
    expect(encode(['x', 'b', 'a'])).toEqual(encode(['b', 'a']));
  });

  test('gives the normalised Kendall tau distance for every pair of complete rankings of four choices', () => {
    const pairCount = preferenceOrderDimensions(CHOICES.length);
    const rankings = permutations(CHOICES);
    let compared = 0;
    let largestError = 0;
    for (const first of rankings) {
      for (const second of rankings) {
        const firstCoordinates = encode(first);
        const secondCoordinates = encode(second);
        const encoded =
          firstCoordinates.reduce((sum, value, index) => sum + Math.abs(value - secondCoordinates[index]), 0) /
          pairCount;
        let discordant = 0;
        for (let i = 0; i < CHOICES.length; i++)
          for (let j = i + 1; j < CHOICES.length; j++) {
            const firstOrder = first.indexOf(CHOICES[i]) < first.indexOf(CHOICES[j]);
            const secondOrder = second.indexOf(CHOICES[i]) < second.indexOf(CHOICES[j]);
            if (firstOrder !== secondOrder) discordant++;
          }
        largestError = Math.max(largestError, Math.abs(encoded - discordant / pairCount));
        compared++;
      }
    }
    expect(compared).toBe(576);
    expect(largestError).toBeLessThan(1e-12);
  });

  test('gives the penalty-1/2 distance for every pair of top-k lists of five choices', () => {
    const choiceIds = ['a', 'b', 'c', 'd', 'e'];
    const pairCount = preferenceOrderDimensions(choiceIds.length);
    const lists = topKLists(choiceIds);
    let compared = 0;
    let largestError = 0;
    for (const first of lists) {
      const firstCoordinates = encode(first, choiceIds);
      for (const second of lists) {
        const secondCoordinates = encode(second, choiceIds);
        const encoded =
          firstCoordinates.reduce((sum, value, index) => sum + Math.abs(value - secondCoordinates[index]), 0) /
          pairCount;
        largestError = Math.max(largestError, Math.abs(encoded - penaltyHalfDistance(choiceIds, first, second)));
        compared++;
      }
    }
    expect(lists.length).toBe(325);
    expect(compared).toBe(105625);
    expect(largestError).toBeLessThan(1e-12);
  });
});

describe('preferenceOrderDimensions', () => {
  test('is 1 for two choices', () => {
    expect(preferenceOrderDimensions(2)).toBe(1);
  });

  test('equals the length of the encoding of a complete ranking', () => {
    for (let n = 3; n <= 8; n++) {
      const choiceIds = Array.from({ length: n }, (_, index) => `choice${index}`);
      expect(encode(choiceIds, choiceIds)).toHaveLength(preferenceOrderDimensions(n));
    }
  });
});
