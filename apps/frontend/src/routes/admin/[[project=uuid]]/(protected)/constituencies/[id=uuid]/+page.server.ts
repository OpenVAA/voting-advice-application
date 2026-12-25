/** One constituency: its saves, and its delete with a preview of what goes with it. */

import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionRowRoute(CONSTITUENCIES);

export const load = route.load;
export const actions = route.actions;
