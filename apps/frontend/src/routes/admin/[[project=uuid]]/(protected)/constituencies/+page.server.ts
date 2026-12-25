/** The constituencies of the project, and the export and import of the electoral structure. */

import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { structureListRoute } from '#lib/server/admin/structureRoutes.ts';

const route = structureListRoute(CONSTITUENCIES);

export const load = route.load;
export const actions = route.actions;
