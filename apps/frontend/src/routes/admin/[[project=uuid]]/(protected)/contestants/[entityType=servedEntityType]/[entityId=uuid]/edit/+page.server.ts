/** Every stored field of one candidate or party: the saves, with the image and the answers, and the delete with a preview of what goes with it. */

import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';
import type { ServedEntityType } from '@openvaa/app-shared';

const route = collectionRowRoute(({ entityType }) => CONTESTANTS[entityType as ServedEntityType], 'entityId');

export const load = route.load;
export const actions = route.actions;
