/** The elections of the project, and the export and import of the electoral structure. */

import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { structureListRoute } from '#lib/server/admin/structureRoutes.ts';

const route = structureListRoute(ELECTIONS);

export const load = route.load;
export const actions = route.actions;
