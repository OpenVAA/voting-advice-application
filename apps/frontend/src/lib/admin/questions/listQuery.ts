import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { QUESTION_CATEGORY_TYPE } from '@openvaa/data';
import { choiceKey, defineListQuery, uuidKey } from '#lib/admin/utils/listQuery.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { QuestionCategoryType } from '@openvaa/data';

/**
 * The question list's filters as the address bar carries them, so a filtered view can be bookmarked, shared and reloaded.
 *
 * The keys are `election`, `constituency`, `entityType`, `categoryType` and `status`; null is an unset filter.
 */
export interface QuestionListQuery {
  /** An election id, in lower case. */
  election: string | null;
  /** A constituency id, in lower case. */
  constituency: string | null;
  /** The entity type whose questions are shown. */
  entityType: ServedEntityType | null;
  /** The category type whose categories are shown. */
  categoryType: QuestionCategoryType | null;
  /** The status whose questions are shown. */
  status: QuestionListStatus | null;
}

/** The category types the list filters by. */
export const QUESTION_LIST_CATEGORY_TYPES: ReadonlyArray<QuestionCategoryType> = [
  QUESTION_CATEGORY_TYPE.Opinion,
  QUESTION_CATEGORY_TYPE.Info
];

/** The statuses the list filters by. `hidden` covers a draft question and a question hidden by its draft category. */
export const QUESTION_LIST_STATUSES = ['visible', 'hidden', 'draft'] as const;

/** A status the list filters by. */
export type QuestionListStatus = (typeof QUESTION_LIST_STATUSES)[number];

const QUERY = defineListQuery({
  election: uuidKey(),
  constituency: uuidKey(),
  entityType: choiceKey<ServedEntityType>(SERVED_ENTITY_TYPES),
  categoryType: choiceKey(QUESTION_LIST_CATEGORY_TYPES),
  status: choiceKey(QUESTION_LIST_STATUSES)
});

/** The query with no filter set. */
export const EMPTY_QUESTION_LIST_QUERY: Readonly<QuestionListQuery> = Object.freeze({
  election: null,
  constituency: null,
  entityType: null,
  categoryType: null,
  status: null
});

/**
 * Read the list query from the address bar.
 *
 * The parameters are any text at all: a value this list does not know, and a parameter given more than once, are dropped to the unset filter. The election and constituency are uuids, read in lower case.
 * @param params - The URL's search parameters.
 * @returns The query.
 */
export function parseQuestionListQuery(params: URLSearchParams): QuestionListQuery {
  return { ...EMPTY_QUESTION_LIST_QUERY, ...QUERY.parse(params) };
}

/**
 * Write the list query as the search part of a URL, leaving out every unset filter.
 *
 * {@link parseQuestionListQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, which is `?` alone when no filter is set.
 */
export function serializeQuestionListQuery(query: QuestionListQuery): string {
  return QUERY.serialize(query);
}

/**
 * Whether the query sets any filter.
 * @param query - The query.
 * @returns `true` when at least one filter is set.
 */
export function hasActiveFilter(query: QuestionListQuery): boolean {
  return Object.values(query).some((value) => value !== null);
}
