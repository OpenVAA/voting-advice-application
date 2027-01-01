/**
 * Ask the view controller whether the nomination editor is served to the entity the URL names (universal). While either lock is on, or no election admits the entity's type, the user is redirected to the nominations view, which says why.
 *
 * The load takes `params` and `parent` from the event and nothing else. It reads the `entityType` and `entityId` params alone, and no `url` property and no `route`, so it runs on entry to the editor and again whenever its parent reruns. The election step stands for the editor: every step has the condition asked here.
 */

import { followData } from '#lib/contestantFlow/index.ts';

export async function load({ params, parent }) {
  followData({ view: 'nominationElections', entity: { type: params.entityType, id: params.entityId } }, await parent());
  return {};
}
