import type { Id } from '@openvaa/core';
import type { DistanceMetric } from '../distance';
import type { MissingValueImputationOptions } from '../missingValue';
import type { MatchableQuestionGroup } from '../question';

/**
 * Constructor options passed to a matching algorithm
 */
export interface MatchingAlgorithmOptions {
  /** The distance metric to use. */
  distanceMetric: DistanceMetric;
  /** Options passed to imputeMissingValue */
  missingValueOptions: MissingValueImputationOptions;
}

/**
 * Options passed to the match method of a MatchingAlgorithm
 */
export interface MatchingOptions<TGroup extends MatchableQuestionGroup> {
  /**
   * A list of question subgroups or categories in which distances are also measured.
   * Note that if these subgroups have no overlap with the the `referenceEntity`'s question (or `questionList`) passed to `match`, the `SubMatches` distance for them will have a score of `COORDINATE.Extent / 2` but no error will be thrown.
   * The `questionWeights` apply to the distances measured in these subgroups as well.
   */
  questionGroups?: Array<TGroup>;
  /**
   * A full or partial record of question weights by id for calculating the distances. If not specified at all or a given question, the weights default to 1.
   * The weights apply to the overall distance and to the distance of every group in `questionGroups`.
   */
  questionWeights?: Record<Id, number>;
}
