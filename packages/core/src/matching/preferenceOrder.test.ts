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

  test('emits only Max, Min and Neutral for every complete ranking of four choices', () => {
    const allowed = new Set([Max, Min, Neutral]);
    for (const ranking of permutations(CHOICES)) for (const value of encode(ranking)) expect(allowed).toContain(value);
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
});

describe('preferenceOrderDimensions', () => {
  test('is 1 for two choices and one per pair otherwise', () => {
    expect(preferenceOrderDimensions(2)).toBe(1);
    for (let n = 3; n <= 12; n++) expect(preferenceOrderDimensions(n)).toBe((n * (n - 1)) / 2);
  });

  test('equals the length of the encoding of a complete ranking', () => {
    for (let n = 3; n <= 8; n++) {
      const choiceIds = Array.from({ length: n }, (_, index) => `choice${index}`);
      expect(encode(choiceIds, choiceIds)).toHaveLength(preferenceOrderDimensions(n));
    }
  });
});
