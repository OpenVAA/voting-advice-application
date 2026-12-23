import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import {
  isInvalidValue,
  reportAnswerFailure,
  reportRpcFailure,
  rpcRefusalOf,
  versionedWriteOutcome
} from './adminRpcOutcome';
import { SupabaseProjectAdminWriter } from './supabaseProjectAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import type { DeleteOutcome, VersionedWriteOutcome } from './adminRpcOutcome';

/** The tables whose rows are read and written as those of a described collection. */
export type CollectionTable =
  'elections' | 'constituency_groups' | 'constituencies' | 'organizations' | 'candidates' | 'factions' | 'alliances';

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

/** The outcome of creating a row. `duplicate`: a row of the project has its external id; `invalid`: the database does not take a value. */
export type CreateCollectionRowOutcome =
  | { type: 'created'; id: string }
  | { type: 'duplicate' }
  | { type: 'invalid' }
  | { type: 'forbidden' }
  | { type: 'failure' };

/** The outcome of saving a row, a {@link VersionedWriteOutcome}, or a refusal as {@link CreateCollectionRowOutcome} tells it. */
export type SaveCollectionRowOutcome = VersionedWriteOutcome | { type: 'duplicate' } | { type: 'invalid' };

/** The outcome of deleting a row. `notEmpty`: other rows still refer to it. */
export type DeleteCollectionRowOutcome = DeleteOutcome | { type: 'notEmpty' };

/**
 * Supabase implementation of reading and writing the rows of the collections the Admin App describes, each on the admin's own session under row-level security and within this adapter's project.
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
            .select(selectOf(columns))
            .order('sort_order', { nullsFirst: false })
            .order('id')
            .range(from, to),
        { pageSize: SUPABASE_PAGE_SIZE, label: 'listCollectionRows' }
      );
    } catch {
      reportRpcFailure(call, 'read');
      return { type: 'failure' };
    }
    const parsed = CollectionRowSchema.array().safeParse(rows);
    return parsed.success ? { type: 'success', rows: parsed.data } : reportAnswerFailure(call, parsed.error);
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
    const { data, error } = await this.scopedFrom(table).select(selectOf(columns)).eq('id', id).maybeSingle();
    if (error) {
      reportRpcFailure(call, error.code);
      return { type: 'failure' };
    }
    if (data == null) return { type: 'not-found' };
    const parsed = CollectionRowSchema.safeParse(data);
    return parsed.success ? { type: 'success', row: parsed.data } : reportAnswerFailure(call, parsed.error);
  }

  /**
   * Create a row of a collection.
   * @param table - The collection's table.
   * @param values - The columns' values, the external id included.
   * @returns `created` with the row's id, `duplicate` (23505), `invalid`, `forbidden` (42501), or a failure.
   */
  async createCollectionRow(
    table: CollectionTable,
    values: Record<string, unknown>
  ): Promise<CreateCollectionRowOutcome> {
    // reason: the values are checked with the collection's field schemas, which the table's generated insert type does not know
    const { data, error } = await this.scopedFrom(table)
      .insert(values as never)
      .select('id')
      .single();
    if (!error) return { type: 'created', id: data.id };
    if (isInvalidValue(error)) return { type: 'invalid' };
    const refusal = rpcRefusalOf(error, ['duplicate', 'forbidden']);
    if (refusal.type !== 'duplicate') reportRpcFailure(`${table}.insert`, error.code);
    return refusal;
  }

  /**
   * Set columns of a row, while the row still holds the version it was read with.
   * @param table - The collection's table.
   * @param id - The row.
   * @param changes - The columns to set; a column left out keeps its value.
   * @param expectedVersion - The `updated_at` the row was read with.
   * @returns `saved` with the new version, `changed` (OV007) when the row was written since it was read, `duplicate`, `invalid`, `forbidden` (42501), or a failure.
   */
  async saveCollectionRow(
    table: CollectionTable,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion: string
  ): Promise<SaveCollectionRowOutcome> {
    // reason: as in `createCollectionRow`
    const { data, error } = await this.scopedFrom(table)
      .update({ ...changes, updated_at: expectedVersion } as never)
      .eq('id', id)
      .select('updated_at')
      .maybeSingle();
    if (error && isInvalidValue(error)) return { type: 'invalid' };
    if (error && rpcRefusalOf(error, ['duplicate']).type === 'duplicate') return { type: 'duplicate' };
    return versionedWriteOutcome(`${table}.update`, error, data);
  }

  /**
   * Delete a row of a collection. What the database deletes with it is the schema's to say.
   * @param table - The collection's table.
   * @param id - The row.
   * @returns `deleted`, `notEmpty` (23503) while other rows refer to it, `not-found`, `forbidden` (42501), or a failure.
   */
  async deleteCollectionRow(table: CollectionTable, id: string): Promise<DeleteCollectionRowOutcome> {
    const { data, error } = await this.scopedFrom(table).delete().eq('id', id).select('id');
    if (error) {
      const refusal = rpcRefusalOf(error, ['referenced', 'forbidden']);
      if (refusal.type !== 'notEmpty') reportRpcFailure(`${table}.delete`, error.code);
      return refusal;
    }
    return data.length > 0 ? { type: 'deleted' } : { type: 'not-found' };
  }
}

/** The select list of a read: the columns every row has, then the given ones. */
function selectOf(columns: ReadonlyArray<string>): string {
  return [...new Set(['id', 'external_id', 'updated_at', ...columns])].join(', ');
}
