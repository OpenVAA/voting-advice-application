/** Every group of settings the user may edit. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadAllSettings } from '#lib/server/admin/settingsPages.ts';

export async function load({ fetch, locals, parent }) {
  return { settings: await loadAllSettings(createAdminWriter({ fetch, locals }), await parent()) };
}
