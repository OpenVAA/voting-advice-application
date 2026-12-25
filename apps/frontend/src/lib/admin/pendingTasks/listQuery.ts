import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
import { choiceKey, defineListQuery, pageKey, searchKey, uuidKey } from '#lib/admin/utils/listQuery.ts';
import { pageCount } from '#lib/admin/utils/urlList.ts';
import { PENDING_TASKS_PAGE_SIZE } from '#lib/api/adminWriter.ts';

export { PENDING_TASKS_PAGE_SIZE };

/**
 * The pending-tasks queue's query as the address bar carries it, so a view of the queue can be bookmarked, shared and reloaded.
 *
 * The keys are the admin writer's own, so the parsed query is passed to it as it is. The page size is the database's and is never in the URL.
 */
export const PENDING_TASKS_QUERY = defineListQuery({
  kind: choiceKey(PENDING_TASK_KINDS),
  election: uuidKey(),
  q: searchKey(),
  page: pageKey()
});

/**
 * The number of pages a queue of `total` rows fills.
 * @param total - The rows over every page.
 * @returns The page count, at least 1, so an empty queue is one empty page.
 */
export function pendingTasksPageCount(total: number): number {
  return pageCount(total, PENDING_TASKS_PAGE_SIZE);
}
