import { hasMatchableAnswer } from '../algorithms';
import { MatchingSpace, Position } from '../space';
import type { HasAnswers, MatchableQuestion, NormalizedDistance } from '@openvaa/core';
import type { DistanceMetric } from '../distance';

/**
 * Measure how much the targets differ on a question: the mean of the distances between the answers of each pair of them. Targets without a matchable answer (see `hasMatchableAnswer`) are left out, not imputed.
 * @param question - The question to measure
 * @param targets - The entities whose answers are compared with each other
 * @param distanceMetric - The metric to use for distance calculations
 * @returns The mean distance, or `undefined` if fewer than two of the targets have a matchable answer.
 */
export function measureMeanDifference({
  question,
  targets,
  distanceMetric
}: {
  question: MatchableQuestion;
  targets: ReadonlyArray<HasAnswers>;
  distanceMetric: DistanceMetric;
}): NormalizedDistance | undefined {
  const positions = projectAnswers(question, targets);
  return mean(positions.flatMap((a, i) => positions.slice(i + 1).map((b) => distanceMetric({ a, b }))));
}

/**
 * Measure how far the targets are from the reference on a question: the mean of the distances from the reference's answer to those of the targets. Targets without a matchable answer (see `hasMatchableAnswer`) are left out, not imputed.
 * @param question - The question to measure
 * @param reference - The entity to measure from, e.g. the voter
 * @param targets - The entities to measure to, e.g. candidates
 * @param distanceMetric - The metric to use for distance calculations
 * @returns The mean distance, or `undefined` if the reference or all of the targets lack a matchable answer.
 */
export function measureMeanDistance({
  question,
  reference,
  targets,
  distanceMetric
}: {
  question: MatchableQuestion;
  reference: HasAnswers;
  targets: ReadonlyArray<HasAnswers>;
  distanceMetric: DistanceMetric;
}): NormalizedDistance | undefined {
  const [a] = projectAnswers(question, [reference]);
  if (!a) return undefined;
  return mean(projectAnswers(question, targets).map((b) => distanceMetric({ a, b })));
}

/**
 * The positions of the matchable answers to `question` in a space of that question alone.
 */
function projectAnswers(question: MatchableQuestion, entities: ReadonlyArray<HasAnswers>): Array<Position> {
  const space = MatchingSpace.fromQuestions({ questions: [question] });
  return entities
    .map(({ answers }) => answers[question.id]?.value)
    .filter((value) => hasMatchableAnswer(question, value))
    .map((value) => new Position({ coordinates: [question.normalizeValue(value)], space }));
}

function mean(values: ReadonlyArray<number>): number | undefined {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined;
}
