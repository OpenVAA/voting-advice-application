/**
 * Load one page of the Admin App's support queue from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the status, the category, the search, the page and the opened ticket are all in the URL, and every change of them is a round trip to the server, which filters, searches and pages the queue. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made. `admin_support_tickets` refuses a caller without `feedback.read` on its own, which the page shows as a read that failed. The page carries `may_resolve` (the caller holds `feedback.manage`) and the caller's own contact opt-in, as the database answered them. It never returns any part of the session.
 */

import { parseSupportQuery } from '#lib/admin/support/listQuery.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';

export async function load({ fetch, locals, parent, url }) {
  const query = parseSupportQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, error: false };

  const writer = createAdminWriter({ fetch, locals });
  const outcome = await writer.listSupportTickets(query);
  if (outcome.type !== 'success') return { query, page: null, error: true };
  return { query, page: outcome.page, error: false };
}
