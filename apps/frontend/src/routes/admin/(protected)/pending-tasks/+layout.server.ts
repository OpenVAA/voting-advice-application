/**
 * Load the project's parties and alliances, which a link or a merge on the pending-tasks queue chooses from.
 *
 * The lists are the layout's, not the page's, so that a change of the queue's kind, election, search or page does not read them again: the load reads no `url`, `route` or `params`. A rerun of every load, as after an action is applied, reads them again, so a party just created is listed.
 *
 * Admission is the protected layout's. A user it does not admit is answered `parents: null` and no call is made. The lists are read only for a user who holds `nomination.confirm` on the project, as the database's `user_can` answers it, which is the right to resolve the nomination rows; `parents` is null otherwise, or when either list could not be read. It never returns any part of the session.
 */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { ParentEntityLists } from '#lib/admin/pendingTasks/components/index.ts';

export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted) return { parents: null };

  const writer = createAdminWriter({ fetch, locals });
  if (!(await writer.callerMayOnProject('nomination.confirm'))) return { parents: null };
  const [organization, alliance] = await Promise.all([
    writer.listParentEntities('organization'),
    writer.listParentEntities('alliance')
  ]);
  const parents: ParentEntityLists | null =
    organization.type === 'success' && alliance.type === 'success'
      ? { organization: organization.entities, alliance: alliance.entities }
      : null;
  return { parents };
}
