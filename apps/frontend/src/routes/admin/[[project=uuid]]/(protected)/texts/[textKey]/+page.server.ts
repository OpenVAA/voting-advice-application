/** One text of the apps. */

import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { loadText } from '#lib/server/admin/textPages.ts';

export async function load({ fetch, locals, params, parent }) {
  return {
    text: await loadText(createAdminWriter({ fetch, locals }), await parent(), params.textKey, projectLocales())
  };
}
