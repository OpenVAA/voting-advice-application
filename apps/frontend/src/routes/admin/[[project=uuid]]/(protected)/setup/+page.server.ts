/** The address the setup had as a wizard of its own: sends to the list of getting started, whose first steps ask its questions. */

import { redirect } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';

export function load({ params }) {
  redirect(307, buildRoute({ route: 'AdminAppGettingStarted', project: params.project, locale: getLocale() }));
}
