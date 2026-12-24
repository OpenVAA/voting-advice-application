/** The alliances of the project, and the export and import of all its entities. */

import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { collectionListRoute } from '#lib/server/admin/collectionRoutes.ts';
import { entityReader } from '#lib/server/admin/entityTransfer.ts';

export const { load, actions } = collectionListRoute(
  ALLIANCES,
  ENTITY_TRANSFER,
  (writer, commit) => writer.importEntities(commit),
  entityReader
);
