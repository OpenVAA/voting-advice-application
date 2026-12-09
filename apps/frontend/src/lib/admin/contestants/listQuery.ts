import { CONTESTANT_ACCOUNT_STATES, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ContestantAccountState, ServedEntityType } from '@openvaa/app-shared';

/**
 * The contestant list's state as the address bar carries it, so a list view can be bookmarked, shared and reloaded.
 *
 * The keys are `tab`, `q`, `state`, `confirmed`, `election`, `constituency` and `page`. The page size is the Edge Function's and is never in the URL. The shape is the admin writer's list options without the locale, so a parsed query is passed to it as it is.
 */
export interface ContestantListQuery {
  /** The entity type listed. */
  tab: ServedEntityType;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
  /** The filters set; an absent one does not narrow the list. */
  filters: {
    state?: ContestantAccountState;
    confirmed?: boolean;
    /** An election id, in lower case. */
    election?: string;
    /** A constituency id, in lower case. */
    constituency?: string;
  };
}

/** The tab shown when the address names none. */
const DEFAULT_TAB: ServedEntityType = 'candidate';

/** The longest search text, in characters, the Edge Function accepts after trimming. */
const QUERY_MAX_LENGTH = 200;

/** The highest page the Edge Function reads; a higher one reads as this one. */
const MAX_PAGE = 10000;

/** The address-bar values of the confirmation filter. */
const CONFIRMED_KEYS = ['yes', 'no'] as const;

/** The confirmation each address-bar value filters by. */
const CONFIRMED_VALUES: Record<(typeof CONFIRMED_KEYS)[number], boolean> = { yes: true, no: false };

/**
 * Read the list query from the address bar.
 *
 * The parameters are any text at all: a value that is not one this list knows is dropped to its default, so every address parses to a query the Edge Function accepts. The tab is `candidate` or `organization`, the page an integer from 1 up to the highest the function reads, the search trimmed and cut to the length it accepts, the account state and the confirmation one of their known values, and the election and constituency uuids in lower case.
 * @param params - The URL's search parameters.
 * @returns The query, with absent keys for the filters and the search it does not set.
 */
export function parseContestantListQuery(params: URLSearchParams): ContestantListQuery {
  const query: ContestantListQuery = {
    tab: oneOf(SERVED_ENTITY_TYPES, params.get('tab')) ?? DEFAULT_TAB,
    page: pageOf(params.get('page')),
    filters: {}
  };
  const q = (params.get('q') ?? '').trim().slice(0, QUERY_MAX_LENGTH).trim();
  if (q !== '') query.q = q;

  const state = oneOf<ContestantAccountState>(CONTESTANT_ACCOUNT_STATES, params.get('state'));
  if (state) query.filters.state = state;
  const confirmed = oneOf(CONFIRMED_KEYS, params.get('confirmed'));
  if (confirmed) query.filters.confirmed = CONFIRMED_VALUES[confirmed];
  const election = uuidOf(params.get('election'));
  if (election) query.filters.election = election;
  const constituency = uuidOf(params.get('constituency'));
  if (constituency) query.filters.constituency = constituency;
  return query;
}

/**
 * Write the list query as the search part of a URL, leaving out every key at its default.
 *
 * {@link parseContestantListQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, which is `?` alone when every key is at its default.
 */
export function serializeContestantListQuery({ tab, q, page, filters }: ContestantListQuery): string {
  const params = new URLSearchParams();
  if (tab !== DEFAULT_TAB) params.set('tab', tab);
  if (q) params.set('q', q);
  if (filters.state) params.set('state', filters.state);
  if (filters.confirmed !== undefined) params.set('confirmed', filters.confirmed ? 'yes' : 'no');
  if (filters.election) params.set('election', filters.election);
  if (filters.constituency) params.set('constituency', filters.constituency);
  if (page > 1) params.set('page', String(page));
  return `?${params.toString()}`;
}

/** The value when it is one of `values`, else undefined. */
function oneOf<TValue extends string>(values: ReadonlyArray<TValue>, value: string | null): TValue | undefined {
  return values.find((candidate) => candidate === value);
}

/** The page: an integer written in decimal digits alone, from 1 up to {@link MAX_PAGE}; 1 for anything else. */
function pageOf(value: string | null): number {
  if (value === null || !/^[0-9]+$/.test(value)) return 1;
  const page = Number(value);
  return page < 1 ? 1 : Math.min(page, MAX_PAGE);
}

/** A uuid in lower case, or undefined when the value is not one. */
function uuidOf(value: string | null): string | undefined {
  const lowered = value?.toLowerCase();
  return isCanonicalUuid(lowered) ? lowered : undefined;
}

/** The rows on one page of the list: the `contestant-admin` Edge Function's page size, which an agreement test pins. */
export const CONTESTANT_LIST_PAGE_SIZE = 50;

/**
 * The number of pages a list of `total` rows fills.
 * @param total - The rows over every page.
 * @returns The page count, at least 1, so an empty list is one empty page.
 */
export function contestantListPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / CONTESTANT_LIST_PAGE_SIZE));
}
