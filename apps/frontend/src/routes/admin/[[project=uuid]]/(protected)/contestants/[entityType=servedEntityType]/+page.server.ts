/**
 * Load one page of the Admin App's list of candidates or of parties from the address bar.
 *
 * The load reads `url.searchParams` on purpose: the search, the filters and the page are all in the URL, and every change of them is a round trip to the server, which searches, filters and pages the list. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; the `contestant-admin` Edge Function refuses such a caller on its own as well.
 *
 * The load returns the parsed query, the page and its rows' images, or no page and `error` when the list could not be read. It never returns any part of the session.
 */

import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';

export async function load({ fetch, locals, params, parent, url }) {
  const query = parseContestantListQuery(url.searchParams, params.entityType);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, portraits: {}, error: false };

  const outcome = await createAdminWriter({ fetch, locals }).listContestants({ ...query, locale: getLocale() });
  if (outcome.type !== 'success') return { query, page: null, portraits: {}, error: true };
  return { query, page: outcome.page, portraits: outcome.portraits, error: false };
}
