import { STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
import { collectionListRoute } from './collectionRoutes';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';

/**
 * The list page of a collection of the electoral structure: its load, and the export and import of the whole structure.
 * @param collection - The collection.
 */
export function structureListRoute(collection: AdminCollection) {
  return collectionListRoute(collection, STRUCTURE_TRANSFER, (writer, { items, versions }) =>
    writer.importStructure(items, versions)
  );
}
