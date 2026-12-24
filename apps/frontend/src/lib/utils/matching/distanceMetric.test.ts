import { DISTANCE_METRIC } from '@openvaa/matching';
import { describe, expect, test } from 'vitest';
import { toDistanceMetric } from './distanceMetric';

describe('toDistanceMetric', () => {
  test('maps euclidean to the Euclidean metric', () => {
    expect(toDistanceMetric('euclidean')).toBe(DISTANCE_METRIC.Euclidean);
  });

  test('maps manhattan to the Manhattan metric', () => {
    expect(toDistanceMetric('manhattan')).toBe(DISTANCE_METRIC.Manhattan);
  });

  test('falls back to Manhattan for a missing or unsupported name', () => {
    expect(toDistanceMetric(undefined)).toBe(DISTANCE_METRIC.Manhattan);
    expect(toDistanceMetric('directional' as never)).toBe(DISTANCE_METRIC.Manhattan);
  });
});
