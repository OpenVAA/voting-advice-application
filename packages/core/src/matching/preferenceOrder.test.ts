import { describe, expect, test } from 'vitest';
import { COORDINATE } from './distance';
import { normalizePreferenceOrder, preferenceOrderDimensions } from './preferenceOrder';

const { Max, Min } = COORDINATE;

describe('normalizePreferenceOrder', () => {
  test('encodes a complete ranking as one coordinate per choice pair in row-major order', () => {
    expect(normalizePreferenceOrder({ choiceIds: ['a', 'b', 'c', 'd'], ranking: ['b', 'a', 'c', 'd'] })).toEqual([
      Min,
      Max,
      Max,
      Max,
      Max,
      Max
    ]);
    expect(preferenceOrderDimensions(4)).toBe(6);
  });
});
