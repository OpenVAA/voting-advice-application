/** A new alliance, whose own page opens after the create for its image. */

import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionNewRoute(ALLIANCES, (id) => ({ route: 'AdminAppAlliance', id }));

export const load = route.load;
export const actions = route.actions;
