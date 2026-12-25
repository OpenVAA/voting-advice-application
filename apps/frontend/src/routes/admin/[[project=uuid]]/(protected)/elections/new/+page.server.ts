/** A new election, after whose creation the list is opened. */

import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { collectionNewRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionNewRoute(ELECTIONS, 'AdminAppElections');

export const load = route.load;
export const actions = route.actions;
