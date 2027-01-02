/** The Admin App's front page: who the project's apps are open to, and the way into its Voter App. A request with no project is told neither. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { readProjectAccess } from '#lib/server/admin/projectAccess.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';

export async function load({ fetch, locals, untrack, url }) {
  if (locals.projectId === undefined) return { projectAccess: null, voterAppHref: null };
  const writer = createAdminWriter({ fetch, locals });
  const [projectAccess, origin] = await Promise.all([
    readProjectAccess(writer),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost())
  ]);
  return {
    projectAccess,
    voterAppHref: origin === null ? null : `${origin}${ROUTE.AppPreview}`
  };
}
