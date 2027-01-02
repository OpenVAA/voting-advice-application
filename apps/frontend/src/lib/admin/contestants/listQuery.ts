import {
  CONTESTANT_ACCOUNT_STATES,
  CONTESTANT_LAST_SIGN_INS,
  CONTESTANT_UNANSWERED,
  SERVED_ENTITY_TYPES
} from '@openvaa/app-shared';
import { choiceKey, defineListQuery, flagKey, pageKey, searchKey, uuidKey } from '#lib/admin/utils/listQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import type {
  ContestantAccountState,
  ContestantLastSignIn,
  ContestantUnanswered,
  ServedEntityType
} from '@openvaa/app-shared';
import type { ContestantListFilters } from '#lib/api/adminWriter.ts';

/**
 * The contestant list's state as the address bar carries it, so a list view can be bookmarked, shared and reloaded.
 *
 * The keys are `entityType`, `q`, `page` and the names of the filters. A list's own address names the type in its path and has no `entityType` key; a stored query has it. The party filter is of candidates alone and is dropped for parties. The page size is the Edge Function's and is never in the URL. The shape is the admin writer's list options without the locale, so a parsed query is passed to it as it is.
 */
export interface ContestantListQuery {
  /** The entity type listed. */
  entityType: ServedEntityType;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
  /** The filters set; an absent one does not narrow the list. */
  filters: ContestantListFilters;
}

const QUERY = defineListQuery({
  entityType: choiceKey<ServedEntityType>(SERVED_ENTITY_TYPES, 'candidate'),
  q: searchKey(),
  state: choiceKey<ContestantAccountState>(CONTESTANT_ACCOUNT_STATES),
  lastSignIn: choiceKey<ContestantLastSignIn>(CONTESTANT_LAST_SIGN_INS),
  confirmed: flagKey(),
  nominated: flagKey(),
  infoMissing: flagKey(),
  unanswered: choiceKey<ContestantUnanswered>(CONTESTANT_UNANSWERED),
  election: uuidKey(),
  constituency: uuidKey(),
  party: uuidKey(),
  page: pageKey()
});

/**
 * Read the list query from the address bar.
 *
 * The parameters are any text at all: a value that is not one this list knows is dropped to its default, so every address parses to a query the Edge Function accepts. The entity type is `candidate` or `organization`, the page an integer from 1 up to the highest the function reads, the search trimmed and cut to the length it accepts, every filter with fixed values one of them, and the election, constituency and party uuids in lower case.
 * @param params - The URL's search parameters.
 * @param type - The entity type that the address names in its path, if it does. It overrides the one in the search.
 * @returns The query, with absent keys for the filters and the search it does not set.
 */
export function parseContestantListQuery(params: URLSearchParams, type?: ServedEntityType): ContestantListQuery {
  const { entityType: named, q, page, ...filters } = QUERY.parse(params);
  const entityType = type ?? named;
  if (entityType !== 'candidate') delete filters.party;
  return { entityType, page, filters, ...(q && { q }) };
}

/**
 * Write the list query as the search part of a URL, leaving out every key at its default.
 *
 * {@link parseContestantListQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, which is `?` alone when every key is at its default.
 */
export function serializeContestantListQuery({ filters, ...query }: ContestantListQuery): string {
  return QUERY.serialize({ ...query, ...filters });
}

/**
 * The search part of the address of one type's own list, which names the type in its path.
 * @param query - The query.
 * @returns The search part without the `entityType`, with its leading `?`.
 */
export function contestantListSearch({ filters, ...query }: ContestantListQuery): string {
  return QUERY.serialize({ ...query, ...filters, entityType: null });
}

/** The rows on one page of the list: the `contestant-admin` Edge Function's page size, which an agreement test pins. */
export const CONTESTANT_LIST_PAGE_SIZE = 50;

/**
 * The number of pages a list of `total` rows fills.
 * @param total - The rows over every page.
 * @returns The page count, at least 1, so an empty list is one empty page.
 */
export function contestantListPageCount(total: number): number {
  return pageCount(total, CONTESTANT_LIST_PAGE_SIZE);
}
