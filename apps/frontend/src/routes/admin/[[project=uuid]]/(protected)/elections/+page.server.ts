/** The elections of the project, and the export and import of the electoral structure. */

import { ELECTIONS, STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
import { collectionListRoute } from '#lib/server/admin/collectionRoutes.ts';

const route = collectionListRoute(ELECTIONS, STRUCTURE_TRANSFER, (writer, { items, versions }) =>
  writer.importStructure(items, versions)
);

export const load = route.load;
export const actions = route.actions;
