import { getCustomData } from '@openvaa/app-shared';
import { untrack } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { getVoterContext } from '#lib/contexts/voter/index.ts';
import { nominationOrEntityId, unwrapEntity } from '#lib/utils/entities.ts';
import { toDistanceMetric } from '#lib/utils/matching/index.ts';
import { QUESTION_ORDER, questionOrdering } from '#lib/utils/questions/index.ts';
import { compareMaybeWrappedEntities } from '#lib/utils/sorting.ts';
import type { Id } from '@openvaa/core';
import type { AnyQuestionVariant, EntityType } from '@openvaa/data';
import type { QuestionOrder } from '#lib/utils/questions/index.ts';

/**
 * The state of the bookmarks page's comparison: who is compared and in which order, and the questions to show. Neither the entities nor the questions are ordered anew while the voter edits an answer. Call it once, at component init, below the `VoterContext`.
 * @param options.bookmarked - Returns the bookmarked entities of the election and type in view.
 * @param options.electionId - Returns the id of the election in view.
 * @param options.entityType - Returns the type in view.
 * @param options.isComparing - Returns whether the comparison is in view.
 */
export function createComparison({
  bookmarked,
  electionId,
  entityType,
  isComparing
}: {
  bookmarked: () => Array<MaybeWrappedEntityVariant>;
  electionId: () => Id | undefined;
  entityType: () => EntityType;
  isComparing: () => boolean;
}): Comparison {
  // The reactive accessors (appSettings, locale) are read via voterCtx.X.
  const voterCtx = getVoterContext();
  const { answers, commands, flow, getOpinionQuestions, questionWeights } = voterCtx;

  const leftOut = new SvelteSet<Id>();

  /** The bookmarked entities as one value, which stays the same when only their matches change. */
  const bookmarkedIds = $derived(bookmarked().map(nominationOrEntityId).join());
  const columnIds = $derived.by(() => {
    void [bookmarkedIds, isComparing()];
    return untrack(() => bookmarked().toSorted(compareMaybeWrappedEntities(voterCtx.locale)).map(nominationOrEntityId));
  });
  const comparable = $derived(
    columnIds.flatMap((id) => bookmarked().find((item) => nominationOrEntityId(item) === id) ?? [])
  );
  const compared = $derived(comparable.filter((item) => !leftOut.has(nominationOrEntityId(item))));

  let pickedOrder = $state<QuestionOrder>(QUESTION_ORDER.Category);
  const infoQuestions = $derived.by((): Array<AnyQuestionVariant> => {
    const applicable = compared.flatMap((item) => unwrapEntity(item).nomination?.applicableQuestions ?? []);
    return [...new Set(applicable)].filter((question) => question.category.isInfo && !getCustomData(question).hidden);
  });

  /** The questions any of the compared has answered. */
  const opinionQuestions = $derived.by(() => {
    const id = electionId();
    if (!id || !isComparing()) return [];
    const entities = compared.map((item) => unwrapEntity(item).entity);
    return getOpinionQuestions(id, entityType()).filter((question) =>
      entities.some((entity) => question.isAnswered(entity.answers[question.id]))
    );
  });
  const ordering = questionOrdering({
    picked: () => pickedOrder,
    questions: () => opinionQuestions,
    entities: () => compared.map((item) => unwrapEntity(item).entity),
    voter: () => answers,
    questionWeights: () => questionWeights,
    distanceMetric: () => toDistanceMetric(voterCtx.appSettings.matching.distanceMetric)
  });

  // While the comparison is in view, the Commands act on it here.
  $effect(() => {
    if (!isComparing()) return;
    flow.comparison = {
      setCompared(id, isCompared) {
        if (!comparable.some((item) => nominationOrEntityId(item) === id)) return false;
        if (isCompared) leftOut.delete(id);
        else leftOut.add(id);
        return true;
      },
      setOrder: (order) => (pickedOrder = order)
    };
    return () => (flow.comparison = undefined);
  });

  return {
    leftOut,
    toggleLeftOut: (id) => void commands.compareEntity({ nominationId: id, compared: leftOut.has(id) }),
    get comparable() {
      return comparable;
    },
    get compared() {
      return compared;
    },
    get order() {
      return ordering.order;
    },
    set order(value) {
      void commands.orderQuestions({ of: 'comparison', order: value });
    },
    get orders() {
      return ordering.orders;
    },
    get infoQuestions() {
      return infoQuestions;
    },
    get questions() {
      return ordering.questions;
    }
  };
}

/**
 * The state of a comparison. Its members other than `leftOut` and `toggleLeftOut` are reactive getters: read them as `comparison.X` and never destructure them from it.
 */
export type Comparison = {
  /** The nominations the voter has left out of the comparison. */
  readonly leftOut: SvelteSet<Id>;
  /** Leaves a nomination out of the comparison, or takes it back. */
  readonly toggleLeftOut: (id: Id) => void;
  /** The bookmarked entities in the order of the columns, also those left out. */
  readonly comparable: Array<MaybeWrappedEntityVariant>;
  /** The entities compared, in the order of the columns. */
  readonly compared: Array<MaybeWrappedEntityVariant>;
  /** The order of the questions: the one last set, or by category while that one is not among `orders`. */
  order: QuestionOrder;
  /** The orders the voter can choose from. */
  readonly orders: Array<QuestionOrder>;
  /** The info questions that apply to any of the compared. */
  readonly infoQuestions: Array<AnyQuestionVariant>;
  /** The opinion questions any of the compared has answered, in the order chosen. */
  readonly questions: Array<AnyQuestionVariant>;
};
