/** The address the constituency groups had as a list of their own: sends to Constituencies, which lists them with their constituencies. */

import { redirect } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';

export function load({ params, url }) {
  redirect(
    307,
    buildRoute({ route: 'AdminAppConstituencies', project: params.project, locale: getLocale() }) + url.search
  );
}
