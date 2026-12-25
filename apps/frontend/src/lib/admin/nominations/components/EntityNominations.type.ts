import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { EntityNominationsData } from '../nominationDraft';

export type EntityNominationsProps = {
  /** What the page's load read of the nominations. */
  data: EntityNominationsData;
  /** The entity's collection. */
  collection: AdminCollection;
  /** The entity's stored row. */
  row: CollectionRow;
};
