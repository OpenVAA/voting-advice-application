/**
 * Load one page of the Admin App's pending-tasks queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the kind, the election, the search and the page are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; `admin_pending_tasks` refuses a caller without `project.edit_entities` on its own as well, which the page shows as a read that failed.
 *
 * The load returns the parsed query, the page and whether the caller may resolve the tasks, as the database answered it, or no page and `error` when the queue could not be read. It never returns any part of the session.
 */

import { parsePendingTasksQuery, writerQueryOf } from '#lib/admin/pendingTasks/queueQuery.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';

export async function load({ fetch, locals, parent, url }) {
  const query = parsePendingTasksQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: false, error: false };

  const outcome = await createAdminWriter({ fetch, locals }).listPendingTasks(writerQueryOf(query));
  if (outcome.type !== 'ok') return { query, page: null, mayResolve: false, error: true };
  return { query, page: outcome.page, mayResolve: outcome.page.may_resolve, error: false };
}
