/** The Admin App's front page: whether it offers the wizard that sets the project up. A request with no project is offered none. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { setupOffer } from '#lib/server/admin/projectSetup.ts';

export async function load({ fetch, locals, parent }) {
  const access = await parent();
  if (locals.projectId === undefined) return { setupState: 'closed' as const };
  return { setupState: await setupOffer(createAdminWriter({ fetch, locals }), access) };
}
