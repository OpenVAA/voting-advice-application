/** One group of settings: its form and `save`. After a save of the languages the answer names the page's address in the languages the project now has, since the old one may no longer be served. */

import { projectLocales as localesOfProject } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { localizeHref } from '#lib/i18n/routing.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { loadSettingsGroup, saveSettings } from '#lib/server/admin/settingsPages.ts';
import { projectLocales } from '#lib/server/i18n/projectLocales.ts';
import type { RequestEvent } from './$types';

export async function load({ fetch, locals, params, parent }) {
  return { settings: await loadSettingsGroup(createAdminWriter({ fetch, locals }), await parent(), params.group) };
}

export const actions = {
  save: adminFormAction(async ({ locals, params, url }: RequestEvent, form, writer) => {
    const reply = await saveSettings(writer, params.group, form, localesOfProject());
    if (!('locales' in reply) || !reply.locales) return reply;
    if (locals.projectId) projectLocales.forget(locals.projectId);
    const routing = reply.locales;
    const locale = routing.locales.includes(getLocale()) ? getLocale() : routing.defaultLocale;
    return { type: 'saved' as const, href: localizeHref(url.pathname, { locale, routing }) };
  })
};
