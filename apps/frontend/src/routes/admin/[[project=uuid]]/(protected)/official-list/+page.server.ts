import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadOfficialList } from '#lib/server/admin/officialListPages.ts';

/** What an official nomination list is compared with. */
export async function load({ fetch, locals, parent, url }) {
  return loadOfficialList(createAdminWriter({ fetch, locals }), await parent(), url.searchParams);
}
