/** A new constituency group, after whose creation the list is opened. */

import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionNewRoute(CONSTITUENCY_GROUPS, 'AdminAppConstituencyGroups');

export const load = route.load;
export const actions = route.actions;
