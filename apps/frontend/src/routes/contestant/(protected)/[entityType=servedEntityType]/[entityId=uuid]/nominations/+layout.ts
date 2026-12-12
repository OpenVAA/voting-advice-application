/**
 * State what the nominations view and the nomination editor both rest on, for the entity the URL names (universal). It decides, in order:
 *
 * 1. **The parent.** The parent loads' data, awaited before anything else. While a user-level gate is pending the load returns no facts.
 * 2. **No entity data.** When the parent's data holds no entity with its nominations, or the root load could not read the settings, the elections or the constituencies, the load returns no facts. The entity layout and the root layout show their own error views for those cases.
 * 3. **The facts.** `nominationScope` holds whether the entity's nominations may be edited, the ids of the elections that admit the entity's type, and the ids of the entity's nominations the editor manages. For an admin acting as the entity, whom the parent's `actAs` names, the nominations may be edited under every lock of the entity's own users.
 *
 * The facts are computed from what the parent loads read, so the load makes no request, and on the server they are part of the rendered page. The view and the editor's guard read the same answer, so the two cannot disagree on whether the editor is open.
 *
 * The load takes `parent` from the event and nothing else: no param, no `url` property and no `route`. It therefore runs on entry to the nominations tree and again whenever a parent load reruns, which the entity layout makes the entity load do when a navigation moves to another section of the entity (the profile, the questions, the nominations), and not on a navigation between two pages of the tree.
 */

import { selectionDataOf } from '#lib/routes/index.ts';
import { nominationScopeOf } from './nominationScope';
import type { NominationScope } from './nominationScope';

export async function load({ parent }): Promise<{ nominationScope: NominationScope | undefined }> {
  const parentData = await parent();
  if (parentData.gate !== null) return { nominationScope: undefined };

  const userData = parentData.contestantUserData;
  if (!userData?.entity || !userData.nominations) return { nominationScope: undefined };

  const selectionData = selectionDataOf(parentData);
  if (!selectionData) return { nominationScope: undefined };

  return {
    nominationScope: nominationScopeOf({
      selectionData,
      entityType: userData.entity.type,
      nominations: userData.nominations,
      actAs: !!parentData.actAs
    })
  };
}
