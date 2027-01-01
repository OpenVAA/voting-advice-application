import { untrack } from 'svelte';
import { orderQuestions, QUESTION_ORDER } from './orderQuestions';
import type { HasAnswers, Id } from '@openvaa/core';
import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';
import type { DistanceMetric } from '@openvaa/matching';
import type { QuestionOrder } from './orderQuestions';

/**
 * Create the reactive order of the questions one or more entities are read by. It is worked out anew only when the questions, the entities, the order or the metric change, so that no question moves while the voter edits an answer or a weight.
 * @param options.picked - Returns the order the voter has picked.
 * @param options.questions - Returns the questions by category.
 * @param options.entities - Returns the entities shown.
 * @param options.voter - Returns the voter's answers, if there are any.
 * @param options.questionWeights - Returns the voter's question weights, if there are any.
 * @param options.distanceMetric - Returns the metric that tells how far two answers are from each other.
 * @returns An object of reactive getters: read them as `ordering.X` and never destructure them from it.
 */
export function questionOrdering({
  picked,
  questions,
  entities,
  voter,
  questionWeights,
  distanceMetric
}: {
  picked: () => QuestionOrder;
  questions: () => ReadonlyArray<AnyQuestionVariant>;
  entities: () => ReadonlyArray<AnyEntityVariant>;
  voter: () => HasAnswers | undefined;
  questionWeights: () => { readonly enabled: boolean; getWeight: (questionId: Id) => number } | undefined;
  distanceMetric: () => DistanceMetric;
}): QuestionOrdering {
  /** Whether the voter and an entity have both answered any of the questions. */
  const hasDistances = $derived(
    questions().some(
      (question) =>
        question.isAnswered(voter()?.answers[question.id]) &&
        entities().some(({ answers }) => question.isAnswered(answers[question.id]))
    )
  );
  const orders = $derived(
    Object.values(QUESTION_ORDER).filter(
      (id) =>
        // One alone differs from no one.
        (id !== QUESTION_ORDER.Difference || entities().length > 1) &&
        // Kept while it is picked, so that deleting the last answer moves no question.
        (id !== QUESTION_ORDER.Distance || picked() === id || hasDistances) &&
        (id !== QUESTION_ORDER.Weight || !!questionWeights()?.enabled)
    )
  );
  const order = $derived(orders.find((id) => id === picked()) ?? QUESTION_ORDER.Category);

  // Strings, so that a new array of the same questions or entities, as each change of the matches gives, changes nothing.
  const questionIds = $derived(joinIds(questions()));
  const entityIds = $derived(joinIds(entities()));

  const ranks = $derived.by(() => {
    const tracked = { order, distanceMetric: distanceMetric() };
    void questionIds;
    void entityIds;
    const ordered = untrack(() =>
      orderQuestions({
        ...tracked,
        questions: questions(),
        entities: entities(),
        voter: voter() ?? { answers: {} },
        getWeight: (id) => questionWeights()?.getWeight(id) ?? 1
      })
    );
    return new Map(ordered.map(({ id }, index) => [id, index]));
  });
  const ordered = $derived(questions().toSorted((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0)));

  return {
    get order() {
      return order;
    },
    get orders() {
      return orders;
    },
    get questions() {
      return ordered;
    }
  };
}

/**
 * The order of the questions, as reactive getters.
 */
export type QuestionOrdering = {
  /** The order in effect: the one picked, or by category while that one is not among `orders`. */
  readonly order: QuestionOrder;
  /** The orders the voter can choose from. */
  readonly orders: Array<QuestionOrder>;
  /** The questions in that order. */
  readonly questions: Array<AnyQuestionVariant>;
};

function joinIds(objects: ReadonlyArray<{ id: Id }>): string {
  return objects.map(({ id }) => id).join();
}
