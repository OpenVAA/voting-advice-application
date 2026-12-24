import { DISTANCE_METRIC } from '@openvaa/matching';
import type { DistanceMetricName } from '@openvaa/app-shared';
import type { DistanceMetric } from '@openvaa/matching';

/**
 * The distance metric named by the `matching.distanceMetric` setting. `'euclidean'` gives the Euclidean metric; any other value, a missing one included, gives Manhattan.
 * @param name - The metric's name in the settings.
 * @returns The metric function to construct a `MatchingAlgorithm` with.
 */
export function toDistanceMetric(name: DistanceMetricName | undefined): DistanceMetric {
  return name === 'euclidean' ? DISTANCE_METRIC.Euclidean : DISTANCE_METRIC.Manhattan;
}
