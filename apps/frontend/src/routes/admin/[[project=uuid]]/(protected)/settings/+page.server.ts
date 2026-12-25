/** The groups of settings the user may edit, each with what the project changed and what contradicts there. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadSettings } from '#lib/server/admin/settingsPages.ts';

export async function load({ fetch, locals, parent }) {
  return { groups: await loadSettings(createAdminWriter({ fetch, locals }), await parent()) };
}
