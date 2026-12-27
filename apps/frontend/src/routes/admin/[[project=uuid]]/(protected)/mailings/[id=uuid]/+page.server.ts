/** One mass mail. */

import { MAILING_DEPENDENCY } from '#lib/admin/mailings/mailingDependency.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadMailing } from '#lib/server/admin/mailingPages.ts';

export async function load({ depends, fetch, locals, params, parent }) {
  depends(MAILING_DEPENDENCY);
  return { mail: await loadMailing(createAdminWriter({ fetch, locals }), await parent(), params.id) };
}
