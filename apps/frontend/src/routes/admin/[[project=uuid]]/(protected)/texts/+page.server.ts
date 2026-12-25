/** The texts of the apps: the list's load, the removal of the texts of keys the apps no longer have, and the export and import. */

import { TEXT_TRANSFER } from '#lib/admin/texts/textTransfer.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { transferActions } from '#lib/server/admin/collectionRoutes.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { importTexts, loadTexts, removeUnusedTexts, textReader } from '#lib/server/admin/textPages.ts';

export async function load({ fetch, locals, parent, url }) {
  return loadTexts(
    createAdminWriter({ fetch, locals }),
    await parent(),
    url.searchParams,
    projectLocales(),
    getLocale()
  );
}

export const actions = {
  removeUnused: adminFormAction((_event, form, writer) => removeUnusedTexts(writer, form)),
  ...transferActions(TEXT_TRANSFER, importTexts, textReader)
};
