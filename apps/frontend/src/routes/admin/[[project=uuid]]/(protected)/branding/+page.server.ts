/**
 * The Admin App's branding page: the project's colours, font, logos, favicon, posters, link preview image, partner logos and the content pages' hero images.
 *
 * Admission is the protected layout's. The load answers a caller it does not admit with `mayEdit` false and makes no call; for anyone else it asks `project.edit_app_settings` and reads the stored row only for a holder. It never returns any part of the session.
 */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadBranding } from '#lib/server/branding/loadBranding.ts';
import { constants } from '#lib/utils/constants.ts';

export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted) return { mayEdit: false as const, loadFailed: false as const };
  return loadBranding({ writer: createAdminWriter({ fetch, locals }), supabaseUrl: constants.PUBLIC_SUPABASE_URL });
}
