import { SUPPORT_TICKET_CATEGORIES, SUPPORT_TICKET_STATUSES } from '@openvaa/app-shared';
import { choiceKey, defineListQuery, pageKey, searchKey, uuidKey } from '#lib/admin/utils/listQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { SUPPORT_TICKETS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import type { SupportTicketCategory, SupportTicketStatus } from '@openvaa/app-shared';

export { SUPPORT_TICKETS_PAGE_SIZE };

/** The statuses the Support page filters by: one of a ticket's statuses, or `all`. */
export type SupportStatusFilter = SupportTicketStatus | 'all';

/** The statuses the Support page filters by, in the order its filter lists them. */
export const SUPPORT_STATUS_FILTERS: ReadonlyArray<SupportStatusFilter> = [...SUPPORT_TICKET_STATUSES, 'all'];

/** The status the Support page shows when the address names none, unless the address opens a ticket: the default is then `all`. */
export const DEFAULT_SUPPORT_STATUS: SupportStatusFilter = 'open';

const QUERY = defineListQuery({
  status: choiceKey(SUPPORT_STATUS_FILTERS),
  category: choiceKey<SupportTicketCategory>(SUPPORT_TICKET_CATEGORIES),
  ticket: uuidKey(),
  q: searchKey(),
  page: pageKey()
});

/** The status an address that names none stands for: every status when it opens a ticket, so the ticket is found whatever its state. */
function defaultStatus(ticket: string | undefined): SupportStatusFilter {
  return ticket ? 'all' : DEFAULT_SUPPORT_STATUS;
}

/**
 * The Support page's query as the address bar carries it. Its `status`, `category`, `q` and `page` are the admin writer's own keys, so the query is passed to `listSupportTickets` as it is.
 */
export interface SupportQuery {
  status: SupportStatusFilter;
  category?: SupportTicketCategory;
  /** The search text, trimmed; the opened ticket's id when `ticket` is set. */
  q?: string;
  /** The page, from 1. */
  page: number;
  /** The ticket the page opens, a canonical uuid. */
  ticket?: string;
}

/**
 * Read the Support page's query from the address bar, so a view of the queue, or one ticket, can be bookmarked, shared and reloaded.
 *
 * The keys are `status`, `category`, `q`, `page` and `ticket`. A value the queue does not know is dropped to its default: the status `open`, or `all` when the address opens a ticket, no category, no search and the first page. The page is an integer from 1 up to 10000. A `ticket` is kept only as a uuid, lower-cased; it replaces the search with its own id, which the queue's search matches, so the opened ticket is on the first page. Any other parameter is ignored.
 * @param params - The URL's search parameters.
 * @returns The query.
 */
export function parseSupportQuery(params: URLSearchParams): SupportQuery {
  const query = QUERY.parse(params);
  const { ticket, status = defaultStatus(ticket) } = query;
  return { ...query, status, ...(ticket && { q: ticket }) };
}

/**
 * The address of the Support page for a query, leaving out every key at its default; the default status is `all` when the query opens a ticket. An opened ticket is written as `ticket` alone, since it sets the search itself.
 *
 * {@link parseSupportQuery} reads the result back to the same query.
 * @param pathname - The page's path.
 * @param query - The query.
 * @returns The path alone when every key is at its default, else the path with the search part.
 */
export function supportHref(pathname: string, { status, q, ...query }: SupportQuery): string {
  return QUERY.href(pathname, {
    ...query,
    status: status === defaultStatus(query.ticket) ? undefined : status,
    q: query.ticket ? undefined : q
  });
}

/**
 * The number of pages a queue of `total` tickets fills.
 * @param total - The tickets over every page.
 * @returns The page count, at least 1, so an empty queue is one empty page.
 */
export function supportPageCount(total: number): number {
  return pageCount(total, SUPPORT_TICKETS_PAGE_SIZE);
}
