import type { NormalizedDistance } from '@openvaa/core';
import type { MissingValueImputationOptions } from '../missingValue';
import type { DistanceMetric } from './metric';

/**
 * Options passed to measureDistance.
 */
export type DistanceMeasurementOptions = {
  /** The distance metric to use. */
  metric: DistanceMetric;
  /** Options passed to imputeMissingValue */
  missingValueOptions: MissingValueImputationOptions;
};

/**
 * A return type for the measureDistance function that includes both the global and subspace distances. The latter are used for SubMatches.
 */
export type GlobalAndSubspaceDistances = {
  global: NormalizedDistance;
  subspaces: Array<NormalizedDistance>;
};
