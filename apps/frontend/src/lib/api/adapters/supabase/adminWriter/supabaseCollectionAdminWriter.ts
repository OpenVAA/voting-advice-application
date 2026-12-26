import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { isInvalidValue, reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseProjectAdminWriter } from './supabaseProjectAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import type { Json } from '@openvaa/supabase-types';
import type { EntityTable } from '../utils/entityImageUpload';
import type { DeleteOutcome, VersionedWriteOutcome } from './adminRpcOutcome';

/** The tables of the electoral structure, whose rows are written with their links. */
const STRUCTURE_TABLES = ['elections', 'constituency_groups', 'constituencies'] as const;

export type { EntityTable };

/** The tables whose rows are read and written as those of a described collection. */
export type CollectionTable = (typeof STRUCTURE_TABLES)[number] | EntityTable;

/** The columns every row of a collection has. */
const CollectionRowSchema = z.looseObject({
  id: z.string(),
  external_id: z.string().nullable(),
  updated_at: z.string()
});

/** A row of a collection: its id, its external id, its version and the columns read. `updated_at` is the version a save carries, exactly as PostgREST delivered it, never passed through `Date`. */
export type CollectionRow = z.infer<typeof CollectionRowSchema>;

/** The outcome of reading the rows of a collection. */
export type CollectionRowsOutcome = { type: 'success'; rows: Array<CollectionRow> } | { type: 'failure' };

/** The outcome of reading one row. `not-found`: no such row is visible to the caller in this project. */
export type CollectionRowOutcome =
  { type: 'success'; row: CollectionRow } | { type: 'not-found' } | { type: 'failure' };

/** The outcome of creating a row. `duplicate`: a row of the project has its external id; `invalid`: the database does not take a value; `contestant-limit`: the project has all the contestants it may have. */
export type CreateCollectionRowOutcome =
  | { type: 'created'; id: string }
  | { type: 'duplicate' }
  | { type: 'contestant-limit' }
  | { type: 'invalid' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** A change of the electoral structure that stored nominations contradict: how many, and the ids of the first of them. */
export type NominationsRefusal = { type: 'nominations'; total: number; ids: ReadonlyArray<string> };

/** The outcome of saving a row, a {@link VersionedWriteOutcome}, or a refusal as {@link CreateCollectionRowOutcome} tells it. `cycle`: a constituency would be nested in itself. `storage-full`: the project's account has no room for a file of the row. */
export type SaveCollectionRowOutcome =
  | VersionedWriteOutcome
  | { type: 'duplicate' }
  | { type: 'invalid' }
  | { type: 'cycle' }
  | { type: 'storage-full' }
  | NominationsRefusal;

/** What a saved row is answered with. */
const SavedRowSchema = z.object({ id: z.string(), updated_at: z.string() });

/** The detail of a refusal over stored nominations. */
const NominationsDetailSchema = z.object({ total: z.number(), ids: z.array(z.string()) });

/** What deleting a row of the structure does, as `admin_structure_deletion` in `514-structure-rpcs.sql` counts it: the nominations that go with it, the links and the nested or grouped constituencies that lose it, and the questions and categories that apply to it among others. `stranded_nominations` and `sole_scopes` are what stands in the way of the delete. */
const StructureDeletionSchema = z.strictObject({
  nominations: z.number(),
  links: z.number(),
  constituencies: z.number(),
  scopes: z.number(),
  stranded_nominations: z.number(),
  sole_scopes: z.number()
});

/** What deleting an entity does, as `admin_entity_deletion` in `515-admin-entity-rpcs.sql` counts it: the answers, nominations, factions and invitations that go with it, and the accounts that can no longer edit it. `listed_nominations` is what stands in the way of the delete. */
const EntityDeletionSchema = z.strictObject({
  answers: z.number(),
  nominations: z.number(),
  factions: z.number(),
  accounts: z.number(),
  invitations: z.number(),
  listed_nominations: z.number()
});

/** What deleting a row does. */
export const RowDeletionSchema = z.union([StructureDeletionSchema, EntityDeletionSchema]);

/** What deleting a row does. */
export type RowDeletion = z.infer<typeof RowDeletionSchema>;

/** One of the counts of a {@link RowDeletion}. */
export type DeletionCount = keyof z.infer<typeof StructureDeletionSchema> | keyof z.infer<typeof EntityDeletionSchema>;

/** The outcome of asking what a delete does. */
export type RowDeletionOutcome =
  { type: 'success'; deletion: RowDeletion } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a row. `changed`: the delete would do anything else than was shown. `inUse`: other rows depend on it. */
export type DeleteCollectionRowOutcome = DeleteOutcome | { type: 'changed' } | { type: 'inUse' };

/** The link tables that hold a list of ids of a collection's rows, each read as one more column of the row. */
const LINK_COLUMNS: Readonly<Record<string, Readonly<Record<string, { table: string; column: string }>> | undefined>> =
  {
    elections: {
      constituency_group_ids: { table: 'election_constituency_groups', column: 'constituency_group_id' }
    },
    constituency_groups: {
      constituency_ids: { table: 'constituency_group_constituencies', column: 'constituency_id' }
    }
  } satisfies Partial<Record<CollectionTable, unknown>>;

/**
 * Supabase implementation of reading and writing the rows of the collections the Admin App describes, each on the admin's own session and within this adapter's project. Rows are read under row-level security. They are written, and deleted only as was shown, by a function of the database for the electoral structure and by one for the entities, which take the same arguments.
 *
 * The table and the columns are the description's, never anything a browser posted.
 */
export class SupabaseCollectionAdminWriter extends SupabaseProjectAdminWriter {
  /**
   * Read every row of a collection in its stored order: `sort_order` with unset last, then `id`.
   * @param table - The collection's table.
   * @param columns - The columns to read besides the id, the external id and the version.
   * @returns The rows, or a failure for a read error or a row out of shape.
   */
  async listCollectionRows(table: CollectionTable, columns: ReadonlyArray<string>): Promise<CollectionRowsOutcome> {
    const call = `${table}.select`;
    let rows: Array<unknown>;
    try {
      rows = await fetchAllRows<unknown>(
        (from, to) =>
          this.scopedFrom(table)
            .select(selectOf(table, columns))
            .order('sort_order', { nullsFirst: false })
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'listCollectionRows' }
      );
    } catch {
      reportRpcFailure(call, 'read');
      return { type: 'failure' };
    }
    const parsed = CollectionRowSchema.array().safeParse(rows.map((row) => withLinks(table, row)));
    return parsed.success ? { type: 'success', rows: parsed.data } : reportAnswerFailure(call, parsed.error);
  }

  /**
   * Tell whether the project has any row in a table, without reading more than one.
   * @param table - A collection's table, or that of the question categories.
   */
  async hasRows(
    table: CollectionTable | 'question_categories'
  ): Promise<{ type: 'success'; any: boolean } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom(table).select('id').limit(1);
    if (error) {
      reportRpcFailure(`${table}.select`, error.code);
      return { type: 'failure' };
    }
    return { type: 'success', any: data.length > 0 };
  }

  /**
   * Read one row of a collection.
   * @param table - The collection's table.
   * @param id - The row.
   * @param columns - The columns to read besides the id, the external id and the version.
   * @returns The row, `not-found`, or a failure for a read error or a row out of shape.
   */
  async getCollectionRow(
    table: CollectionTable,
    id: string,
    columns: ReadonlyArray<string>
  ): Promise<CollectionRowOutcome> {
    const call = `${table}.select`;
    const { data, error } = await this.scopedFrom(table).select(selectOf(table, columns)).eq('id', id).maybeSingle();
    if (error) {
      reportRpcFailure(call, error.code);
      return { type: 'failure' };
    }
    if (data == null) return { type: 'not-found' };
    const parsed = CollectionRowSchema.safeParse(withLinks(table, data));
    return parsed.success ? { type: 'success', row: parsed.data } : reportAnswerFailure(call, parsed.error);
  }

  /**
   * Create a row of a collection.
   * @param table - The collection's table.
   * @param values - The columns' values, the external id included.
   * @returns `created` with the row's id, `duplicate` (23505), `contestant-limit`, `invalid`, `forbidden` (42501), or a failure.
   */
  async createCollectionRow(
    table: CollectionTable,
    values: Record<string, unknown>
  ): Promise<CreateCollectionRowOutcome> {
    const { data, error } = await this.#save(table, null, values);
    if (error) {
      const refusal = rpcRefusalOf(error, ['duplicate', 'contestantLimit', 'forbidden']);
      if (refusal.type !== 'failure') return refusal;
      reportRpcFailure(`${table}.create`, error.code);
      return isInvalidValue(error) ? { type: 'invalid' } : refusal;
    }
    const saved = SavedRowSchema.safeParse(data);
    return saved.success ? { type: 'created', id: saved.data.id } : reportAnswerFailure(`${table}.create`, saved.error);
  }

  /**
   * Set columns of a row, while the row still holds the version it was read with.
   * @param table - The collection's table.
   * @param id - The row.
   * @param changes - The columns to set; a column left out keeps its value.
   * @param expectedVersion - The `updated_at` the row was read with.
   * @returns `saved` with the new version, `changed` (OV007) when the row was written since it was read, `duplicate`, `cycle`, `nominations`, `invalid`, `forbidden` (42501), or a failure.
   */
  async saveCollectionRow(
    table: CollectionTable,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string
  ): Promise<SaveCollectionRowOutcome> {
    const { data, error } = await this.#save(table, id, changes, expectedVersion);
    if (error) {
      const refusal = structureRefusalOf(error, ['rowChanged', 'duplicate', 'forbidden', 'parentCycle']);
      if (refusal.type === 'failure' || refusal.type === 'invalid') reportRpcFailure(`${table}.save`, error.code);
      return refusal;
    }
    const saved = SavedRowSchema.safeParse(data);
    return saved.success
      ? { type: 'saved', version: saved.data.updated_at }
      : reportAnswerFailure(`${table}.save`, saved.error);
  }

  /**
   * Ask what deleting a row does, without deleting it.
   * @param table - The collection's table.
   * @param id - The row.
   * @returns The counts, `not-found`, `forbidden` (42501), or a failure.
   */
  async getRowDeletion(table: CollectionTable, id: string): Promise<RowDeletionOutcome> {
    const args = { p_collection: table, p_id: id };
    const { data, error } = await (isStructureTable(table)
      ? this.supabase.rpc('admin_structure_deletion', { p_project_id: this.projectId, ...args })
      : this.supabase.rpc('admin_entity_deletion', { p_project_id: this.projectId, ...args }));
    if (error) {
      const refusal = rpcRefusalOf(error, ['notFound', 'forbidden']);
      if (refusal.type !== 'not-found') reportRpcFailure(`${table}.deletion`, error.code);
      return refusal;
    }
    const parsed = RowDeletionSchema.safeParse(data);
    return parsed.success
      ? { type: 'success', deletion: parsed.data }
      : reportAnswerFailure(`${table}.deletion`, parsed.error);
  }

  /**
   * Delete a row, if the delete still does what was shown.
   * @param table - The collection's table.
   * @param id - The row.
   * @param expected - What {@link getRowDeletion} answered when it was shown.
   */
  async deleteCollectionRow(
    table: CollectionTable,
    id: string,
    expected: RowDeletion
  ): Promise<DeleteCollectionRowOutcome> {
    const args = { p_collection: table, p_id: id, p_expected: expected };
    const { error } = await (isStructureTable(table)
      ? this.supabase.rpc('admin_delete_structure_row', { p_project_id: this.projectId, ...args })
      : this.supabase.rpc('admin_delete_entity', { p_project_id: this.projectId, ...args }));
    if (!error) return { type: 'deleted' };
    const refusal = rpcRefusalOf(error, ['rowChanged', 'referenced', 'notFound', 'forbidden']);
    if (refusal.type === 'failure' || refusal.type === 'forbidden') reportRpcFailure(`${table}.delete`, error.code);
    return refusal;
  }

  /** Create, with a null id, or save a row with the function that writes its table. */
  #save(table: CollectionTable, id: string | null, values: Record<string, unknown>, expectedVersion?: string) {
    const args = { p_collection: table, p_id: id, p_values: values as Json, p_expected_version: expectedVersion };
    return isStructureTable(table)
      ? this.supabase.rpc('admin_save_structure_row', { p_project_id: this.projectId, ...args })
      : this.supabase.rpc('admin_save_entity', { p_project_id: this.projectId, ...args });
  }
}

/**
 * The outcome of a refused write of the structure or of a faction's organization: the nominations that stand in its way, an accepted refusal, a value the database does not take, or a failure.
 * @param error - The write's error.
 * @param accepted - The refusals the write answers with an outcome of their own.
 */
export function structureRefusalOf<TKey extends 'rowChanged' | 'duplicate' | 'forbidden' | 'parentCycle'>(
  error: { code?: string; details?: string | null },
  accepted: ReadonlyArray<TKey>
) {
  if (rpcRefusalOf(error, ['nominationsContradict']).type === 'nominations') {
    const detail = NominationsDetailSchema.safeParse(jsonOf(error.details));
    return { type: 'nominations' as const, ...(detail.success ? detail.data : { total: 0, ids: [] }) };
  }
  const refusal = rpcRefusalOf(error, accepted);
  return refusal.type === 'failure' && isInvalidValue(error) ? { type: 'invalid' as const } : refusal;
}

/** Whether a table holds a part of the electoral structure. */
function isStructureTable(table: string): table is (typeof STRUCTURE_TABLES)[number] {
  return (STRUCTURE_TABLES as ReadonlyArray<string>).includes(table);
}

/** The value of a JSON text, or undefined when it is not one. */
function jsonOf(text: string | null | undefined): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return undefined;
  }
}

/** The select list of a read: the columns every row has, then the given ones, a column of links as the rows of its link table. */
function selectOf(table: CollectionTable, columns: ReadonlyArray<string>): string {
  const links = LINK_COLUMNS[table] ?? {};
  return [...new Set(['id', 'external_id', 'updated_at', ...columns])]
    .map((name) => (links[name] ? `${links[name].table}(${links[name].column})` : name))
    .join(', ');
}

/** A row as read, the rows of each link table replaced by a sorted list of ids, or null for none. */
function withLinks(table: CollectionTable, row: unknown): unknown {
  const result = { ...(row as Record<string, unknown>) };
  for (const [name, link] of Object.entries(LINK_COLUMNS[table] ?? {})) {
    const linked = result[link.table] as ReadonlyArray<Record<string, string>> | undefined;
    if (!linked) continue;
    delete result[link.table];
    result[name] = linked.length > 0 ? linked.map((entry) => entry[link.column]).sort() : null;
  }
  return result;
}
