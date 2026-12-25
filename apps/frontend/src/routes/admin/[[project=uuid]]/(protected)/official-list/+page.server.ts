/** The official nomination list: what a list is compared with, `match`, which asks whom its identifiers name, and `apply`, which writes the administrator's choices. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { applyList, loadOfficialList, matchListIdentifiers } from '#lib/server/admin/officialListPages.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import type { RequestEvent } from './$types';

export async function load({ fetch, locals, parent, url }) {
  return loadOfficialList(createAdminWriter({ fetch, locals }), await parent(), url.searchParams);
}

export const actions = {
  match: adminFormAction((_event: RequestEvent, form, writer) => matchListIdentifiers(writer, form)),
  apply: adminFormAction((_event: RequestEvent, form, writer) => applyList(writer, form))
};
