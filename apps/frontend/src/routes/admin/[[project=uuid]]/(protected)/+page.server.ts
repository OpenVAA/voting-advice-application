/** The Admin App's front page: whether the project's setup waits for the user, and who the project's apps are open to. A request with no project has no setup and is told no access. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { readProjectAccess } from '#lib/server/admin/projectAccess.ts';
import { setupPending } from '#lib/server/admin/projectSetup.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';

export async function load({ fetch, locals, parent, untrack, url }) {
  const access = await parent();
  if (locals.projectId === undefined) return { setupPending: false, projectAccess: null, voterAppHref: null };
  const writer = createAdminWriter({ fetch, locals });
  const [pending, projectAccess, origin] = await Promise.all([
    setupPending(writer, access, setupOptions()),
    readProjectAccess(writer),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost())
  ]);
  return {
    setupPending: pending,
    projectAccess,
    voterAppHref: origin === null ? null : `${origin}${ROUTE.AppPreview}`
  };
}
