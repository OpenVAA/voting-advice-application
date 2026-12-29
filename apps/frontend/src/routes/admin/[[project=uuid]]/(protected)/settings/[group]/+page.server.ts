/** One group of settings. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadSettingsGroup } from '#lib/server/admin/settingsPages.ts';

export async function load({ fetch, locals, params, parent }) {
  return { settings: await loadSettingsGroup(createAdminWriter({ fetch, locals }), await parent(), params.group) };
}
