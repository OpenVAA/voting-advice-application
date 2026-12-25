/** One text of the apps: its form and `save`, and `removeUnused` for a text the apps no longer have. */

import { redirect } from '@sveltejs/kit';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { loadText, removeUnusedTexts, saveText } from '#lib/server/admin/textPages.ts';
import type { RequestEvent } from './$types';

export async function load({ fetch, locals, params, parent }) {
  return {
    text: await loadText(createAdminWriter({ fetch, locals }), await parent(), params.textKey, projectLocales())
  };
}

export const actions = {
  save: adminFormAction(({ params }: RequestEvent, form, writer) =>
    saveText(writer, params.textKey, form, projectLocales())
  ),
  removeUnused: adminFormAction(async ({ params }: RequestEvent, form, writer) => {
    const reply = await removeUnusedTexts(writer, form);
    if (!('type' in reply)) return reply;
    // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
    redirect(303, `${buildRoute({ route: 'AdminAppTexts', project: params.project, locale: getLocale() })}?deleted`);
  })
};
