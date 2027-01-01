/** The address the contestant lists had before each type got its own: sends to the list the `tab` names, the candidates' without one, with the rest of the query. */

import { redirect } from '@sveltejs/kit';
import { contestantListSearch, parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { listHref } from '#lib/admin/utils/urlList.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';

export function load({ params, url }) {
  const query = parseContestantListQuery(url.searchParams);
  const path = buildRoute({
    route: 'AdminAppContestantList',
    entityType: query.tab,
    project: params.project,
    locale: getLocale()
  });
  redirect(307, listHref(path, contestantListSearch(query)));
}
