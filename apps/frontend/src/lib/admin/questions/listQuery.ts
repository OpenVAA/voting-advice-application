import { isCanonicalUuid } from '#lib/utils/uuid.ts';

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
  entityType: QuestionListEntityType | null;
  /** The category type whose categories are shown. */
  categoryType: QuestionListCategoryType | null;
  /** The status whose questions are shown. */
  status: QuestionListStatus | null;
}

/** The entity types the list filters by. */
export const QUESTION_LIST_ENTITY_TYPES = ['candidate', 'organization'] as const;

/** An entity type the list filters by. */
export type QuestionListEntityType = (typeof QUESTION_LIST_ENTITY_TYPES)[number];

/** The category types the list filters by. */
export const QUESTION_LIST_CATEGORY_TYPES = ['opinion', 'info'] as const;

/** A category type the list filters by. */
export type QuestionListCategoryType = (typeof QUESTION_LIST_CATEGORY_TYPES)[number];

/** The statuses the list filters by. `hidden` covers a draft question and a question hidden by its draft category. */
export const QUESTION_LIST_STATUSES = ['visible', 'hidden', 'draft'] as const;

/** A status the list filters by. */
export type QuestionListStatus = (typeof QUESTION_LIST_STATUSES)[number];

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
  return {
    election: uuidOf(single(params, 'election')),
    constituency: uuidOf(single(params, 'constituency')),
    entityType: oneOf(QUESTION_LIST_ENTITY_TYPES, single(params, 'entityType')),
    categoryType: oneOf(QUESTION_LIST_CATEGORY_TYPES, single(params, 'categoryType')),
    status: oneOf(QUESTION_LIST_STATUSES, single(params, 'status'))
  };
}

/**
 * Write the list query as the search part of a URL, leaving out every unset filter.
 *
 * {@link parseQuestionListQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, or `''` when no filter is set.
 */
export function serializeQuestionListQuery(query: QuestionListQuery): string {
  const params = new URLSearchParams();
  if (query.election) params.set('election', query.election);
  if (query.constituency) params.set('constituency', query.constituency);
  if (query.entityType) params.set('entityType', query.entityType);
  if (query.categoryType) params.set('categoryType', query.categoryType);
  if (query.status) params.set('status', query.status);
  const search = params.toString();
  return search ? `?${search}` : '';
}

/**
 * Whether the query sets any filter.
 * @param query - The query.
 * @returns `true` when at least one filter is set.
 */
export function hasActiveFilter(query: QuestionListQuery): boolean {
  return (
    query.election !== null ||
    query.constituency !== null ||
    query.entityType !== null ||
    query.categoryType !== null ||
    query.status !== null
  );
}

/** The parameter's value when it is given exactly once, else null. */
function single(params: URLSearchParams, key: string): string | null {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] : null;
}

/** The value when it is one of `values`, else null. */
function oneOf<TValue extends string>(values: ReadonlyArray<TValue>, value: string | null): TValue | null {
  return values.find((candidate) => candidate === value) ?? null;
}

/** A uuid in lower case, or null when the value is not one. */
function uuidOf(value: string | null): string | null {
  const lowered = value?.toLowerCase();
  return isCanonicalUuid(lowered) ? lowered : null;
}
