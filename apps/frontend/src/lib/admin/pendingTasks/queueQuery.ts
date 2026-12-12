import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { PENDING_TASKS_PAGE_SIZE } from '#lib/api/adminWriter.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { PendingTaskKind } from '@openvaa/app-shared';
import type { PendingTasksQuery } from '#lib/api/adminWriter.ts';

export { PENDING_TASKS_PAGE_SIZE };

/**
 * The pending-tasks queue's state as the address bar carries it, so a view of the queue can be bookmarked, shared and reloaded.
 *
 * The keys are `kind`, `election`, `q` and `page`. The page size is the database's and is never in the URL. {@link writerQueryOf} turns a parsed query into the admin writer's options.
 */
export interface PendingTasksListQuery {
  /** The kind of task shown; absent for every kind. */
  kind?: PendingTaskKind;
  /** An election id, in lower case; absent for every election. */
  election?: string;
  /** The search text, trimmed; absent for none. */
  q?: string;
  /** The page, from 1. */
  page: number;
}

/** The longest search text kept, in characters, after trimming. */
const QUERY_MAX_LENGTH = 200;

/** The highest page read; a higher one reads as this one. */
const MAX_PAGE = 10000;

/**
 * Read the queue query from the address bar.
 *
 * A value this queue does not know is dropped to its default, so every address parses to a query the database accepts: the kind one of `PENDING_TASK_KINDS`, the election a uuid in lower case, the search trimmed and cut to 200 characters, and the page an integer from 1 up to 10000. Any other parameter is ignored.
 * @param params - The URL's search parameters.
 * @returns The query, with absent keys for the filters and the search it does not set.
 */
export function parsePendingTasksQuery(params: URLSearchParams): PendingTasksListQuery {
  const query: PendingTasksListQuery = { page: pageOf(params.get('page')) };
  const kind = PENDING_TASK_KINDS.find((candidate) => candidate === params.get('kind'));
  if (kind) query.kind = kind;
  const election = params.get('election')?.toLowerCase();
  if (isCanonicalUuid(election)) query.election = election;
  const q = (params.get('q') ?? '').trim().slice(0, QUERY_MAX_LENGTH).trim();
  if (q !== '') query.q = q;
  return query;
}

/**
 * Write the queue query as the search part of a URL, leaving out every key at its default.
 *
 * {@link parsePendingTasksQuery} reads the result back to the same query.
 * @param query - The query.
 * @returns The search part with its leading `?`, which is `?` alone when every key is at its default.
 */
export function serializePendingTasksQuery({ kind, election, q, page }: PendingTasksListQuery): string {
  const params = new URLSearchParams();
  if (kind) params.set('kind', kind);
  if (election) params.set('election', election);
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  return `?${params.toString()}`;
}

/**
 * The admin writer's options for a parsed query.
 * @param query - The query.
 * @returns The options, with absent keys for the filters and the search it does not set.
 */
export function writerQueryOf({ kind, election, q, page }: PendingTasksListQuery): PendingTasksQuery {
  const options: PendingTasksQuery = { page };
  if (kind) options.kind = kind;
  if (election) options.electionId = election;
  if (q) options.search = q;
  return options;
}

/**
 * The number of pages a queue of `total` rows fills.
 * @param total - The rows over every page.
 * @returns The page count, at least 1, so an empty queue is one empty page.
 */
export function pendingTasksPageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PENDING_TASKS_PAGE_SIZE));
}

/** The page: an integer written in decimal digits alone, from 1 up to {@link MAX_PAGE}; 1 for anything else. */
function pageOf(value: string | null): number {
  if (value === null || !/^[0-9]+$/.test(value)) return 1;
  const page = Number(value);
  return page < 1 ? 1 : Math.min(page, MAX_PAGE);
}
