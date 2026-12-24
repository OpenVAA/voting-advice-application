/** One faction: its saves, with its image, and its delete with a preview of what goes with it. */

import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionRowRoute(FACTIONS);

export const load = route.load;
export const actions = route.actions;
