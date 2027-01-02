/** The list of the project's test candidates and parties: its query, and the page of it that the query asks for. All of them are loaded at once, so the list is searched, filtered, sorted and cut to pages where it is shown. */

import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { COLLECTION_PAGE_SIZE } from '#lib/admin/collections/collectionListPage.ts';
import { choiceKey, defineListQuery, pageKey, searchKey, sortKey } from '#lib/admin/utils/listQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { toSearchKey } from '#lib/utils/text/toSearchKey.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { ListQueryOf } from '#lib/admin/utils/listQuery.ts';

const TEST_CONTESTANT_LIST_SPEC = {
  q: searchKey(),
  type: choiceKey(SERVED_ENTITY_TYPES),
  sort: sortKey(['name']),
  page: pageKey()
};

/** The query of the list as the address bar carries it. */
export const TEST_CONTESTANT_LIST_QUERY = defineListQuery(TEST_CONTESTANT_LIST_SPEC);

export type TestContestantListQuery = ListQueryOf<typeof TEST_CONTESTANT_LIST_SPEC>;

/** One test candidate or party, with its name in the locale of the page. */
export type TestContestantRow = { id: string; name: string; type: ServedEntityType };

/**
 * One page of the list.
 * @param all - Every test candidate and party, in the order of the unsorted list.
 * @param query - The search, the type, the sort and the page.
 * @param locale - The locale names are compared in.
 * @returns The rows of the page, how many the search and the filter leave, and how many pages they fill. A page past the last is empty.
 */
export function testContestantListPage(
  all: ReadonlyArray<TestContestantRow>,
  { q, type, sort, page }: TestContestantListQuery,
  locale: string
): { rows: Array<TestContestantRow>; total: number; pageCount: number } {
  const sought = q ? toSearchKey(q) : undefined;
  const found = all.filter(
    (row) => (!type || row.type === type) && (!sought || toSearchKey(row.name).includes(sought))
  );
  if (sort) {
    const collator = new Intl.Collator(locale, { numeric: true });
    const sign = sort.direction === 'descending' ? -1 : 1;
    found.sort((a, b) => sign * collator.compare(a.name, b.name));
  }
  return {
    rows: found.slice((page - 1) * COLLECTION_PAGE_SIZE, page * COLLECTION_PAGE_SIZE),
    total: found.length,
    pageCount: pageCount(found.length, COLLECTION_PAGE_SIZE)
  };
}
