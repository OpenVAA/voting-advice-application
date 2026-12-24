/** A new candidate or party, whose editor opens after the create for its image and answers. */

import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';
import type { ServedEntityType } from '@openvaa/app-shared';

const route = collectionNewRoute(
  ({ entityType }) => CONTESTANTS[entityType as ServedEntityType],
  (entityId, { entityType }) => ({ route: 'AdminAppContestantEdit', entityType, entityId })
);

export const load = route.load;
export const actions = route.actions;
