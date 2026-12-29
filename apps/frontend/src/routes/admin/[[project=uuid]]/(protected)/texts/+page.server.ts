/** The list of the texts of the apps. */

import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { loadTexts } from '#lib/server/admin/textPages.ts';

export async function load({ fetch, locals, parent, url }) {
  return loadTexts(
    createAdminWriter({ fetch, locals }),
    await parent(),
    url.searchParams,
    projectLocales(),
    getLocale()
  );
}
