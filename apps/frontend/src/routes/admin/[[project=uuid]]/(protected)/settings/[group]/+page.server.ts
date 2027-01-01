/** The address a group of settings had as a page of its own: sends to Settings with the group open. */

import { error, redirect } from '@sveltejs/kit';
import { groupOf } from '#lib/admin/settings/settingsFields.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';

export function load({ params }) {
  if (!groupOf(params.group)) error(404, t('error.404'));
  const settings = buildRoute({ route: 'AdminAppSettings', project: params.project, locale: getLocale() });
  redirect(307, `${settings}?group=${params.group}`);
}
