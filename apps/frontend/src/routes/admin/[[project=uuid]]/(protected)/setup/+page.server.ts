/** The wizard that sets an empty project up, and `create`. The answer names the page's address in the languages the project now has, since the old one may no longer be served. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { localizeHref } from '#lib/i18n/routing.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { loadProjectSetup, saveProjectSetup } from '#lib/server/admin/projectSetup.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { projectLocales } from '#lib/server/i18n/projectLocales.ts';
import { setupOptions } from './setupOptions';
import type { RequestEvent } from './$types';

export async function load({ fetch, locals, parent }) {
  const options = setupOptions();
  return { options, setup: await loadProjectSetup(createAdminWriter({ fetch, locals }), await parent(), options) };
}

export const actions = {
  create: adminFormAction(async ({ locals, url }: RequestEvent, form, writer) => {
    const reply = await saveProjectSetup(writer, form, {
      modes: setupOptions().modes,
      onLocalesSaved: () => {
        if (locals.projectId) projectLocales.forget(locals.projectId);
      }
    });
    if (!('locales' in reply)) return reply;
    const routing = { defaultLocale: reply.locales[0], locales: reply.locales };
    const locale = reply.locales.includes(getLocale()) ? getLocale() : routing.defaultLocale;
    return { type: 'created' as const, href: localizeHref(url.pathname, { locale, routing }) };
  })
};
