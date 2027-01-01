import { measureMeanDifference, measureMeanDistance } from './measure';
import type { HasAnswers, MatchableQuestion, NormalizedDistance } from '@openvaa/core';
import type { DistanceMetric } from '../distance';

/**
 * Order questions by how much the targets differ on them, the most first. Ties stay in the order given, and so do the questions that cannot be measured, which come last. See `measureMeanDifference`.
 * @param questions - The questions to order
 * @param targets - The entities whose answers are compared with each other
 * @param distanceMetric - The metric to use for distance calculations
 * @returns A new, ordered array of the questions
 */
export function orderByDifference<TQuestion extends MatchableQuestion>({
  questions,
  ...rest
}: {
  questions: ReadonlyArray<TQuestion>;
  targets: ReadonlyArray<HasAnswers>;
  distanceMetric: DistanceMetric;
}): Array<TQuestion> {
  return sortDescending(questions, (question) => measureMeanDifference({ question, ...rest }));
}

/**
 * Order questions by how far the targets are from the reference on them, the furthest first. Ties stay in the order given, and so do the questions that cannot be measured, which come last. See `measureMeanDistance`.
 * @param questions - The questions to order
 * @param reference - The entity to measure from, e.g. the voter
 * @param targets - The entities to measure to, e.g. candidates
 * @param distanceMetric - The metric to use for distance calculations
 * @returns A new, ordered array of the questions
 */
export function orderByDistance<TQuestion extends MatchableQuestion>({
  questions,
  ...rest
}: {
  questions: ReadonlyArray<TQuestion>;
  reference: HasAnswers;
  targets: ReadonlyArray<HasAnswers>;
  distanceMetric: DistanceMetric;
}): Array<TQuestion> {
  return sortDescending(questions, (question) => measureMeanDistance({ question, ...rest }));
}

/**
 * Sort by a measure computed once for each question, those without one last.
 */
function sortDescending<TQuestion extends MatchableQuestion>(
  questions: ReadonlyArray<TQuestion>,
  measure: (question: TQuestion) => NormalizedDistance | undefined
): Array<TQuestion> {
  return questions
    .map((question) => ({ question, value: measure(question) ?? -1 }))
    .sort((a, b) => b.value - a.value)
    .map(({ question }) => question);
}
