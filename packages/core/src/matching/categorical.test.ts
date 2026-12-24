import { describe, expect, test } from 'vitest';
import { categoricalDimensions, normalizeCategorical } from './categorical';
import { COORDINATE } from './distance';
import { MISSING_VALUE } from './missingValue';

const { Max, Min } = COORDINATE;

describe('normalizeCategorical', () => {
  test('gives one dimension per choice, the chosen one at Max', () => {
    expect(normalizeCategorical({ choiceIds: ['a', 'b', 'c'], value: 'b' })).toEqual([Min, Max, Min]);
  });

  test('gives a single dimension for two choices', () => {
    expect(normalizeCategorical({ choiceIds: ['a', 'b'], value: 'a' })).toBe(Min);
    expect(normalizeCategorical({ choiceIds: ['a', 'b'], value: 'b' })).toBe(Max);
  });

  test('gives all-missing coordinates for a missing value', () => {
    expect(normalizeCategorical({ choiceIds: ['a', 'b', 'c'], value: MISSING_VALUE })).toEqual([
      MISSING_VALUE,
      MISSING_VALUE,
      MISSING_VALUE
    ]);
    expect(normalizeCategorical({ choiceIds: ['a', 'b'], value: MISSING_VALUE })).toBe(MISSING_VALUE);
  });

  test('throws for an unknown choice', () => {
    expect(() => normalizeCategorical({ choiceIds: ['a', 'b', 'c'], value: 'z' })).toThrow(
      'Choice with id z not found in question.'
    );
  });
});

describe('categoricalDimensions', () => {
  test('is the choice count, or 1 for two choices', () => {
    expect(categoricalDimensions(2)).toBe(1);
    expect(categoricalDimensions(3)).toBe(3);
    expect(categoricalDimensions(5)).toBe(5);
  });
});
