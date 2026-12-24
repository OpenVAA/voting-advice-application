/** The list of the project's mass mails, the newest first. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadMailings } from '#lib/server/admin/mailingPages.ts';

export async function load({ fetch, locals, parent, url }) {
  return loadMailings(createAdminWriter({ fetch, locals }), await parent(), url.searchParams);
}
