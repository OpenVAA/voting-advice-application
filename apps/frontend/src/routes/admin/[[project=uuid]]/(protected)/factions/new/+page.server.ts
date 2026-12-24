/** A new faction, whose own page opens after the create for its image. */

import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionNewRoute(FACTIONS, (id) => ({ route: 'AdminAppFaction', id }));

export const load = route.load;
export const actions = route.actions;
