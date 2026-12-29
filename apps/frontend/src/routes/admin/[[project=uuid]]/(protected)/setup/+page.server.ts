/** The wizard that sets an empty project up. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadProjectSetup } from '#lib/server/admin/projectSetup.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';

export async function load({ fetch, locals, parent }) {
  const options = setupOptions();
  return { options, setup: await loadProjectSetup(createAdminWriter({ fetch, locals }), await parent(), options) };
}
