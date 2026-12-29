import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { choiceKey, defineListQuery, searchKey, severalKey, sortKey, uuidKey } from '#lib/admin/utils/listQuery.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { ListQueryOf } from '#lib/admin/utils/listQuery.ts';

/** The category types the list filters by. */
export const QUESTION_LIST_CATEGORY_TYPES = [QUESTION_CATEGORY_TYPE.Opinion, QUESTION_CATEGORY_TYPE.Info] as const;

/** The statuses the list filters by, in the order it sorts them. */
export const QUESTION_LIST_STATUSES = ['visible', 'draft', 'hiddenByCategory'] as const;

/** The columns the questions of each category can be sorted by. */
export const QUESTION_LIST_SORTS = ['name', 'type', 'candidates', 'organizations', 'status'] as const;

const SPEC = {
  q: searchKey(),
  type: severalKey(choiceKey(Object.values(QUESTION_TYPE))),
  election: severalKey(uuidKey()),
  constituency: severalKey(uuidKey()),
  entityType: severalKey(choiceKey<ServedEntityType>(SERVED_ENTITY_TYPES)),
  categoryType: severalKey(choiceKey(QUESTION_LIST_CATEGORY_TYPES)),
  status: severalKey(choiceKey(QUESTION_LIST_STATUSES)),
  sort: sortKey(QUESTION_LIST_SORTS)
};

/**
 * The search, the filters and the order of the question list as the address bar carries them, so a view can be bookmarked, shared and reloaded. A filter holds one value or several, and a question matches any of them.
 */
export const QUESTION_LIST_QUERY = /* @__PURE__ */ defineListQuery(SPEC);

/** The question list's query. */
export type QuestionListQuery = ListQueryOf<typeof SPEC>;

/** A column the questions can be sorted by. */
export type QuestionListSort = (typeof QUESTION_LIST_SORTS)[number];

/**
 * Whether the query narrows the list.
 * @param query - The query.
 */
export function isFiltered({ sort: _sort, ...filters }: QuestionListQuery): boolean {
  return Object.values(filters).some((value) => value !== undefined);
}
