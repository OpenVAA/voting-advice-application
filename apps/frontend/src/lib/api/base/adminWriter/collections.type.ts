import type { AdminRefusal, DeleteOutcome, VersionedWriteOutcome } from './outcomes.type';
import type { RowDeletion } from './rowDeletion';

/**
 * Reading and writing the rows of the collections the Admin App describes, within this writer's project.
 *
 * The collection and the fields are the description's, never anything a browser posted.
 */
export interface CollectionAdminWriter {
  /**
   * Read every row of a collection in its stored order: those without a place in it last.
   * @param collection - The collection.
   * @param fields - The fields to read besides the id, the external id and the version.
   * @returns The rows, or a failure.
   */
  listCollectionRows(collection: CollectionName, fields: ReadonlyArray<string>): Promise<CollectionRowsOutcome>;
  /**
   * Tell whether the project has any row in a collection.
   * @param collection - A collection, or the question categories.
   */
  hasRows(
    collection: CollectionName | 'question_categories'
  ): Promise<{ type: 'success'; any: boolean } | { type: 'failure' }>;
  /**
   * Read one row of a collection.
   * @param collection - The collection.
   * @param id - The row.
   * @param fields - The fields to read besides the id, the external id and the version.
   * @returns The row, `not-found`, or a failure.
   */
  getCollectionRow(
    collection: CollectionName,
    id: string,
    fields: ReadonlyArray<string>
  ): Promise<CollectionRowOutcome>;
  /**
   * Create a row of a collection.
   * @param collection - The collection.
   * @param values - The values by field, the external id included.
   * @returns `created` with the row's id, `duplicate`, `contestant-limit`, `invalid`, `forbidden`, or a failure.
   */
  createCollectionRow(collection: CollectionName, values: Record<string, unknown>): Promise<CreateCollectionRowOutcome>;
  /**
   * Set fields of a row, while the row still holds the version it was read with.
   * @param collection - The collection.
   * @param id - The row.
   * @param changes - The fields to set; one left out keeps its value.
   * @param expectedVersion - The version the row was read with.
   * @param files - The files of an entity. They are stored only when the save lands. Only an entity takes any.
   * @returns `saved` with the new version, `changed` when the row was written since it was read, `duplicate`, `cycle`, `nominations`, `storage-full`, `invalid`, `forbidden`, or a failure.
   */
  saveCollectionRow(
    collection: CollectionName,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string,
    files?: EntityFiles
  ): Promise<SaveCollectionRowOutcome>;
  /**
   * Put constituencies inside another one, each while it still holds the version it was read with. All are moved, or none is.
   * @param rows - The constituencies, each once.
   * @param parent - The larger constituency.
   */
  moveConstituencies(
    rows: ReadonlyArray<{ id: string; expectedVersion: string }>,
    parent: string
  ): Promise<MoveConstituenciesOutcome>;
  /**
   * Ask what deleting a row does, without deleting it.
   * @param collection - The collection.
   * @param id - The row.
   * @returns The counts, `not-found`, `forbidden`, or a failure.
   */
  getRowDeletion(collection: CollectionName, id: string): Promise<RowDeletionOutcome>;
  /**
   * Delete a row, if the delete still does what was shown.
   * @param collection - The collection.
   * @param id - The row.
   * @param expected - What {@link getRowDeletion} answered when it was shown.
   */
  deleteCollectionRow(
    collection: CollectionName,
    id: string,
    expected: RowDeletion
  ): Promise<DeleteCollectionRowOutcome>;
  /**
   * The public address of a stored image.
   * @param stored - The stored value, of the row or of an answer.
   * @returns The address, or null for no image or one out of shape.
   */
  storedImageUrl(stored: unknown): string | null;
  /**
   * Read what decides, besides its confirmation, whether voters see an entity.
   * @param collection - The entity's collection.
   * @param id - The entity; none for one that is being added, which has no nomination.
   */
  getVoterVisibility(collection: EntityCollection, id?: string): Promise<VoterVisibilityOutcome>;
}

/** The collections whose rows the Admin App describes, by the name each has in the application. */
export type CollectionName = StructureCollection | EntityCollection;

/** The collections of the electoral structure. */
export type StructureCollection = 'elections' | 'constituency_groups' | 'constituencies';

/** The outcome of reading the rows of a collection. */
export type CollectionRowsOutcome = { type: 'success'; rows: Array<CollectionRow> } | { type: 'failure' };

/** A row of a collection with the fields read. `updated_at` is the version a save carries, exactly as it was read, never passed through `Date`. */
export interface CollectionRow {
  id: string;
  external_id: string | null;
  updated_at: string;
  [field: string]: unknown;
}

/** The outcome of reading one row. `not-found`: no such row is visible to the caller in this project. */
export type CollectionRowOutcome =
  { type: 'success'; row: CollectionRow } | { type: 'not-found' } | { type: 'failure' };

/** The outcome of creating a row. `duplicate`: a row of the project has its external id; `invalid`: the database does not take a value; `contestant-limit`: the project has all the contestants it may have. */
export type CreateCollectionRowOutcome =
  { type: 'created'; id: string } | { type: 'duplicate' } | { type: 'contestant-limit' } | AdminRefusal;

/** The files of a save: the entity's image, and the answers that are images by question. */
export type EntityFiles = { image?: File; answers?: Readonly<Record<string, File>> };

/** The outcome of saving a row, a {@link VersionedWriteOutcome}, or a refusal as {@link CreateCollectionRowOutcome} tells it. `cycle`: a constituency would be nested in itself. `storage-full`: the project's account has no room for a file of the row. */
export type SaveCollectionRowOutcome =
  | VersionedWriteOutcome
  | { type: 'duplicate' }
  | { type: 'invalid' }
  | { type: 'cycle' }
  | { type: 'storage-full' }
  | NominationsRefusal;

/** The outcome of moving constituencies, a refusal naming what stopped the whole move. `changed`: one was written since it was read; `cycle`: one would be nested in itself. */
export type MoveConstituenciesOutcome = { type: 'success' } | { type: 'changed' } | { type: 'cycle' } | AdminRefusal;

/** A change of the electoral structure that stored nominations contradict: how many, and the ids of the first of them. */
export type NominationsRefusal = { type: 'nominations'; total: number; ids: ReadonlyArray<string> };

/** The outcome of asking what a delete does. */
export type RowDeletionOutcome =
  { type: 'success'; deletion: RowDeletion } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a row. `changed`: the delete would do anything else than was shown. `inUse`: other rows depend on it. */
export type DeleteCollectionRowOutcome = DeleteOutcome | { type: 'changed' } | { type: 'inUse' };

/** The collections of the entities. */
export type EntityCollection = 'organizations' | 'candidates' | 'factions' | 'alliances';

/** The outcome of reading what decides, besides its confirmation, whether voters see an entity. */
export type VoterVisibilityOutcome = { type: 'success'; visibility: VoterVisibility } | { type: 'failure' };

/** What decides, besides its confirmation, whether voters see an entity. */
export type VoterVisibility = {
  /** Whether the project is open to everybody, whatever preview link the request carries. */
  open: boolean;
  /**
   * Whether the entity has a nomination that voters see:
   * - `none`: it has no confirmed one.
   * - `empty`: every confirmed one is a faction's without a candidate, or an alliance's without an organization, that voters see.
   */
  nomination: 'none' | 'empty' | 'shown';
};
