import { orderByDifference, orderByDistance } from '@openvaa/matching';
import type { HasAnswers, Id } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { DistanceMetric } from '@openvaa/matching';

/**
 * The orders of the questions in a comparison: by category, as given, by how far the entities are from each other or from the voter, or by how much the questions matter to the voter.
 */
export const QUESTION_ORDER = {
  Category: 'category',
  Difference: 'difference',
  Distance: 'distance',
  Weight: 'weight'
} as const;

export type QuestionOrder = (typeof QUESTION_ORDER)[keyof typeof QUESTION_ORDER];

/**
 * Sort the questions of a comparison, across their categories. Questions the order cannot tell apart stay in the order given, and those it says nothing of, such as ones only one side has answered, come last.
 * @param options.entities - The entities compared.
 * @param options.voter - The voter's answers.
 * @param options.getWeight - Returns how much a question matters to the voter.
 * @param options.distanceMetric - The metric that tells how far two answers are from each other.
 */
export function orderQuestions({
  questions,
  order,
  entities,
  voter,
  getWeight,
  distanceMetric
}: {
  questions: ReadonlyArray<AnyQuestionVariant>;
  order: QuestionOrder;
  entities: ReadonlyArray<HasAnswers>;
  voter: HasAnswers;
  getWeight: (questionId: Id) => number;
  distanceMetric: DistanceMetric;
}): Array<AnyQuestionVariant> {
  switch (order) {
    case QUESTION_ORDER.Difference:
      return orderByDifference({ questions, targets: entities, distanceMetric });
    case QUESTION_ORDER.Distance:
      return orderByDistance({ questions, reference: voter, targets: entities, distanceMetric });
    case QUESTION_ORDER.Weight:
      return questions.toSorted((a, b) => getWeight(b.id) - getWeight(a.id));
    case QUESTION_ORDER.Category:
      return [...questions];
  }
}
