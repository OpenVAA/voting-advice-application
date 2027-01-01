/** The Admin App's front page: whether it offers the wizard that sets the project up, and who the project's apps are open to. A request with no project is offered no wizard and told no access. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { readProjectAccess } from '#lib/server/admin/projectAccess.ts';
import { setupOffer } from '#lib/server/admin/projectSetup.ts';

export async function load({ fetch, locals, parent }) {
  const access = await parent();
  if (locals.projectId === undefined) return { setupState: 'closed' as const, projectAccess: null };
  const writer = createAdminWriter({ fetch, locals });
  const [setupState, projectAccess] = await Promise.all([setupOffer(writer, access), readProjectAccess(writer)]);
  return { setupState, projectAccess };
}
