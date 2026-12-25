/** One constituency group: its saves, and its delete with a preview of what goes with it. */

import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { collectionRowRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionRowRoute(CONSTITUENCY_GROUPS);

export const load = route.load;
export const actions = route.actions;
