/**
 * Load one page of the Admin App's contestant list from the address bar, act on many contestants at once, and export and import all entities.
 *
 * The load reads `url.searchParams` on purpose: the tab, the search, the filters and the page are all in the URL, and every change of them is a round trip to the server, which searches, filters and pages the list. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; the `contestant-admin` Edge Function refuses such a caller on its own as well.
 *
 * The load returns the parsed query and the page, or no page and `error` when the list could not be read. It never returns any part of the session.
 */

import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { transferActions } from '#lib/server/admin/collectionRoutes.ts';
import { contestantSelectionActions } from '#lib/server/admin/contestantSelection.ts';
import { entityReader } from '#lib/server/admin/entityTransfer.ts';

export const actions = {
  ...contestantSelectionActions,
  ...transferActions(ENTITY_TRANSFER, (writer, commit) => writer.importEntities(commit), entityReader)
};

export async function load({ fetch, locals, parent, url }) {
  const query = parseContestantListQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, error: false };

  const outcome = await createAdminWriter({ fetch, locals }).listContestants({ ...query, locale: getLocale() });
  if (outcome.type !== 'success') return { query, page: null, error: true };
  return { query, page: outcome.page, error: false };
}
