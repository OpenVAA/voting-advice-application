/**
 * Load one page of the Admin App's pending-tasks queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the kind, the election, the search and the page are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; `admin_pending_tasks` refuses a caller without `project.edit_entities` on its own as well, which the page shows as a read that failed.
 *
 * The load returns the parsed query, the page and which rows the caller may resolve, as the database answered it: the nomination rows and the name changes each by their own permission. It returns no page, no rights and `error` when the queue could not be read. The parties and alliances a link or a merge chooses from are the layout's `parents`, which a change of the query does not read again. It never returns any part of the session.
 */

import { PENDING_TASKS_QUERY } from '#lib/admin/pendingTasks/listQuery.ts';
import { NO_RESOLVE_RIGHTS, resolveRightsOf } from '#lib/admin/pendingTasks/resolveRights.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';

export async function load({ fetch, locals, parent, url }) {
  const query = PENDING_TASKS_QUERY.parse(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listPendingTasks(query);
  if (outcome.type !== 'success') return { query, page: null, mayResolve: NO_RESOLVE_RIGHTS, error: true };
  return { query, page: outcome.page, mayResolve: resolveRightsOf(outcome.page), error: false };
}
