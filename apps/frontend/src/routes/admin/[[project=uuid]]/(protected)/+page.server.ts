/** The Admin App's front page: whether it offers the wizard that sets the project up. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { setupOffer } from '#lib/server/admin/projectSetup.ts';

export async function load({ fetch, locals, parent }) {
  return { setupState: await setupOffer(createAdminWriter({ fetch, locals }), await parent()) };
}
