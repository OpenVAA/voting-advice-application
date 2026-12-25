/** One election: its saves, and its delete with a preview of what goes with it. */

import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionRowRoute(ELECTIONS);

export const load = route.load;
export const actions = route.actions;
