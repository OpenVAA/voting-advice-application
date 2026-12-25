/** One mass mail: its texts and `save`, `preview`, `test` and `start` of a draft, `stop` and `continue` of one under way, and `delete` of a draft, which goes to the list. */

import { redirect } from '@sveltejs/kit';
import { MAILING_DEPENDENCY } from '#lib/admin/mailings/mailingDependency.ts';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import {
  controlMailing,
  loadMailing,
  previewMailing,
  saveMailing,
  startMailing,
  testMailing
} from '#lib/server/admin/mailingPages.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import type { RequestEvent } from './$types';

export async function load({ depends, fetch, locals, params, parent }) {
  depends(MAILING_DEPENDENCY);
  return { mail: await loadMailing(createAdminWriter({ fetch, locals }), await parent(), params.id) };
}

export const actions = {
  save: adminFormAction(({ params }: RequestEvent, form, writer) =>
    saveMailing(writer, params.id, form, projectLocales())
  ),
  preview: adminFormAction(({ params }: RequestEvent, form, writer) => previewMailing(writer, params.id, form)),
  test: adminFormAction(({ params }: RequestEvent, form, writer) => testMailing(writer, params.id, form)),
  start: adminFormAction(({ params }: RequestEvent, form, writer) => startMailing(writer, params.id, form)),
  stop: adminFormAction(({ params }: RequestEvent, _form, writer) => controlMailing(writer, params.id, 'stop')),
  continue: adminFormAction(({ params }: RequestEvent, _form, writer) => controlMailing(writer, params.id, 'continue')),
  delete: adminFormAction(async ({ params }: RequestEvent, _form, writer) => {
    const reply = await controlMailing(writer, params.id, 'delete');
    if (!('type' in reply)) return reply;
    // A server action has no current page to carry params over from, so the project the URL names is passed on by hand.
    redirect(303, `${buildRoute({ route: 'AdminAppMailings', project: params.project, locale: getLocale() })}?deleted`);
  })
};
