/** The constituency groups of the project, and the export and import of the electoral structure. */

import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { structureListRoute } from '#lib/server/admin/structureRoutes.ts';

const route = structureListRoute(CONSTITUENCY_GROUPS);

export const load = route.load;
export const actions = route.actions;
