/** A new constituency, after whose creation the list is opened. */

import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionNewRoute(CONSTITUENCIES, 'AdminAppConstituencies');

export const load = route.load;
export const actions = route.actions;
