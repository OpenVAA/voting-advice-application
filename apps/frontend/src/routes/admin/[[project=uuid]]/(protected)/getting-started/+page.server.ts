/** The list of getting started: the steps from an empty project to an open one, with the setup's answers while they can be given there. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadGettingStarted } from '#lib/server/admin/projectSetup.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';

export async function load({ fetch, locals, parent }) {
  const options = setupOptions();
  return {
    options,
    gettingStarted: await loadGettingStarted(createAdminWriter({ fetch, locals }), await parent(), options)
  };
}
