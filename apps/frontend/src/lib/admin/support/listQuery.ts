import { SUPPORT_TICKET_CATEGORIES, SUPPORT_TICKET_STATUSES } from '@openvaa/app-shared';
import { pageCount, pageParam, searchParam } from '#lib/admin/utils/urlList.ts';
import { SUPPORT_TICKETS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { SupportTicketCategory, SupportTicketStatus } from '@openvaa/app-shared';

export { SUPPORT_TICKETS_PAGE_SIZE };

/** The statuses the Support page filters by: one of a ticket's statuses, or `all`. */
export type SupportStatusFilter = SupportTicketStatus | 'all';

/** The statuses the Support page filters by, in the order its filter lists them. */
export const SUPPORT_STATUS_FILTERS: ReadonlyArray<SupportStatusFilter> = [...SUPPORT_TICKET_STATUSES, 'all'];

/** The status the Support page shows when the address names none. */
export const DEFAULT_SUPPORT_STATUS: SupportStatusFilter = 'open';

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
 * The keys are `status`, `category`, `q`, `page` and `ticket`. A value the queue does not know is dropped to its default: the status `open`, no category, no search and the first page. The page is an integer from 1 up to 10000. A `ticket` is kept only as a uuid, lower-cased; it replaces the search with its own id, which the queue's search matches, so the opened ticket is on the first page. Any other parameter is ignored.
 * @param params - The URL's search parameters.
 * @returns The query.
 */
export function parseSupportQuery(params: URLSearchParams): SupportQuery {
  const status = SUPPORT_STATUS_FILTERS.find((candidate) => candidate === params.get('status'));
  const query: SupportQuery = { status: status ?? DEFAULT_SUPPORT_STATUS, page: pageParam(params.get('page')) };
  const category = SUPPORT_TICKET_CATEGORIES.find((candidate) => candidate === params.get('category'));
  if (category) query.category = category;
  const q = searchParam(params.get('q'));
  if (q) query.q = q;
  const ticket = params.get('ticket')?.toLowerCase();
  if (isCanonicalUuid(ticket)) {
    query.ticket = ticket;
    query.q = ticket;
  }
  return query;
}

/**
 * Write the Support page's query as URL search parameters, leaving out every key at its default. An opened ticket is written as `ticket` alone, since it sets the search itself.
 *
 * {@link parseSupportQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The parameters, empty when every key is at its default.
 */
export function supportQueryParams({ status, category, q, page, ticket }: SupportQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (status !== DEFAULT_SUPPORT_STATUS) params.set('status', status);
  if (category) params.set('category', category);
  if (ticket) params.set('ticket', ticket);
  else if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  return params;
}

/**
 * The number of pages a queue of `total` tickets fills.
 * @param total - The tickets over every page.
 * @returns The page count, at least 1, so an empty queue is one empty page.
 */
export function supportPageCount(total: number): number {
  return pageCount(total, SUPPORT_TICKETS_PAGE_SIZE);
}

/** The most pages linked without leaving any out. */
const ALL_PAGES_LINKED = 7;

/**
 * The pages the Support page links below its table: every page when there are few, else the first, the last and the two on each side of the current one.
 * @param page - The current page, which may lie past the last.
 * @param pageCount - The number of pages.
 * @returns The page numbers in order, none repeated; a single page for a queue that fills one.
 */
export function supportPageLinks(page: number, pageCount: number): Array<number> {
  const count = Math.max(1, Math.trunc(pageCount));
  if (count <= ALL_PAGES_LINKED) return Array.from({ length: count }, (_, index) => index + 1);
  const current = Math.min(Math.max(1, Math.trunc(page)), count);
  const pages = new Set([1, count]);
  for (let candidate = current - 2; candidate <= current + 2; candidate++)
    if (candidate >= 1 && candidate <= count) pages.add(candidate);
  return [...pages].sort((a, b) => a - b);
}
