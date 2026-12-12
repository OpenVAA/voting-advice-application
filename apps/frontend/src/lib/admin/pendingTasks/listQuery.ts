import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { pageCount, pageParam, searchParam } from '#lib/admin/utils/urlList.ts';
import { PENDING_TASKS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { PendingTasksQuery } from '#lib/api/adminWriter.ts';

export { PENDING_TASKS_PAGE_SIZE };

/**
 * Read the pending-tasks queue's query from the address bar, so a view of the queue can be bookmarked, shared and reloaded.
 *
 * The keys are `kind`, `election`, `q` and `page`, the admin writer's own, so the parsed query is passed to it as it is. The page size is the database's and is never in the URL. A value this queue does not know is dropped to its default, so every address parses to a query the database accepts: the kind one of `PENDING_TASK_KINDS`, the election a uuid in lower case, the search trimmed and cut to 200 characters, and the page an integer from 1 up to 10000. Any other parameter is ignored.
 * @param params - The URL's search parameters.
 * @returns The query, with absent keys for the filters and the search it does not set.
 */
export function parsePendingTasksQuery(params: URLSearchParams): PendingTasksQuery {
  const query: PendingTasksQuery = { page: pageParam(params.get('page')) };
  const kind = PENDING_TASK_KINDS.find((candidate) => candidate === params.get('kind'));
  if (kind) query.kind = kind;
  const election = params.get('election')?.toLowerCase();
  if (isCanonicalUuid(election)) query.election = election;
  const q = searchParam(params.get('q'));
  if (q) query.q = q;
  return query;
}

/**
 * Write the queue query as the search part of a URL, leaving out every key at its default.
 *
 * {@link parsePendingTasksQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, which is `?` alone when every key is at its default.
 */
export function serializePendingTasksQuery({ kind, election, q, page }: PendingTasksQuery): string {
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (election) params.set('election', election);
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  return `?${params.toString()}`;
}

/**
 * The number of pages a queue of `total` rows fills.
 * @param total - The rows over every page.
 * @returns The page count, at least 1, so an empty queue is one empty page.
 */
export function pendingTasksPageCount(total: number): number {
  return pageCount(total, PENDING_TASKS_PAGE_SIZE);
}
