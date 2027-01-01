import { orderByDifference, orderByDistance } from '@openvaa/matching';
import type { HasAnswers, Id } from '@openvaa/core';
import type { AnyQuestionVariant } from '@openvaa/data';
import type { DistanceMetric } from '@openvaa/matching';

/**
 * The orders of the questions one or more entities are read by: by category, as given, by how far the entities are from each other or from the voter, or by how much the questions matter to the voter.
 */
export const QUESTION_ORDER = {
  Category: 'category',
  Difference: 'difference',
  Distance: 'distance',
  Weight: 'weight'
} as const;

export type QuestionOrder = (typeof QUESTION_ORDER)[keyof typeof QUESTION_ORDER];

/**
 * Sort questions across their categories. Questions the order cannot tell apart stay in the order given, and those it says nothing of, such as ones only one side has answered, come last.
 * @param options.entities - The entities shown.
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

/**
 * How an `OpinionQuestionList` shows the categories. They have headings only in the order by category, because the other orders go across them, and not during a search, because a folded category would hide what it finds.
 * @param options.order - The order in effect. @default 'category'
 * @param options.showCategories - Whether the project shows the categories at all.
 * @param options.isSearching - Whether the questions are being searched. @default false
 */
export function categoriesDisplay({
  order = QUESTION_ORDER.Category,
  showCategories,
  isSearching = false
}: {
  order?: QuestionOrder;
  showCategories: boolean;
  isSearching?: boolean;
}): 'none' | 'headings' | 'tags' {
  if (!showCategories) return 'none';
  return order === QUESTION_ORDER.Category && !isSearching ? 'headings' : 'tags';
}
