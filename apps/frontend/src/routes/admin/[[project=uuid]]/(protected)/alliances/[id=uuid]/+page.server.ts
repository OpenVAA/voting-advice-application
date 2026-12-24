/** One alliance: its saves, with its image, and its delete with a preview of what goes with it. */

import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionRowRoute(ALLIANCES);

export const load = route.load;
export const actions = route.actions;
