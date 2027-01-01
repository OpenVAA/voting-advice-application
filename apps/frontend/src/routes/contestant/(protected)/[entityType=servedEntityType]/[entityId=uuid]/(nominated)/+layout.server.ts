/**
 * Ask the view controller whether the pages an entity needs a nomination for are served: the profile, the questions with each question's page, and the preview (server-side). An entity with no nomination is redirected to its own home; while a gate is pending or the entity's data is not there, nothing is decided here and the layouts above show their own view.
 *
 * The load takes `params` and `parent` from the request event and nothing else. It reads the `entityType` and `entityId` params alone, and no `url` property and no `route`, so it runs on entry to the group and again whenever its parent reruns. The profile stands for the group: every page of it has the condition asked here.
 */

import { followData } from '#lib/contestantFlow/index.ts';

export async function load({ params, parent }) {
  followData({ view: 'profile', entity: { type: params.entityType, id: params.entityId } }, await parent());
  return {};
}
