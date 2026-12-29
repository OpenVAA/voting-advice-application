import { fetchAllRows } from '@openvaa/app-shared';
import { z } from 'zod';
import { RowDeletionSchema } from '#lib/api/base/adminWriter/rowDeletion.ts';
import { isInvalidValue, reportAnswerFailure, reportRpcFailure, rpcRefusalOf } from './adminRpcOutcome';
import { SupabaseProjectAdminWriter } from './supabaseProjectAdminWriter';
import { SUPABASE_PAGE_SIZE } from '../pageSize';
import { jsonOf } from '../utils/jsonOf';
import type { Json } from '@openvaa/supabase-types';
import type {
  CollectionName,
  CollectionRowOutcome,
  CollectionRowsOutcome,
  CreateCollectionRowOutcome,
  DeleteCollectionRowOutcome,
  RowDeletionOutcome,
  SaveCollectionRowOutcome
} from '#lib/api/base/adminWriter/collections.type.ts';
import type { RowDeletion } from '#lib/api/base/adminWriter/rowDeletion.ts';

/** The tables of the electoral structure, whose rows are written with their links. */
const STRUCTURE_TABLES = ['elections', 'constituency_groups', 'constituencies'] as const;

/** The columns every row of a collection has. */
const CollectionRowSchema = z.looseObject({
  id: z.string(),
  external_id: z.string().nullable(),
  updated_at: z.string()
});

/** What a saved row is answered with. */
const SavedRowSchema = z.object({ id: z.string(), updated_at: z.string() });

/** The detail of a refusal over stored nominations. */
const NominationsDetailSchema = z.object({ total: z.number(), ids: z.array(z.string()) });

/** The link tables that hold a list of ids of a collection's rows, each read as one more column of the row. */
const LINK_COLUMNS: Readonly<Record<string, Readonly<Record<string, { table: string; column: string }>> | undefined>> =
  {
    elections: {
      constituency_group_ids: { table: 'election_constituency_groups', column: 'constituency_group_id' }
    },
    constituency_groups: {
      constituency_ids: { table: 'constituency_group_constituencies', column: 'constituency_id' }
    }
  } satisfies Partial<Record<CollectionName, unknown>>;

/**
 * Supabase implementation of reading and writing the rows of the collections the Admin App describes, each on the admin's own session and within this adapter's project. Rows are read under row-level security. They are written, and deleted only as was shown, by a function of the database for the electoral structure and by one for the entities, which take the same arguments.
 *
 * The table and the columns are the description's, never anything a browser posted.
 */
export class SupabaseCollectionAdminWriter extends SupabaseProjectAdminWriter {
  async listCollectionRows(table: CollectionName, columns: ReadonlyArray<string>): Promise<CollectionRowsOutcome> {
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

  async hasRows(
    table: CollectionName | 'question_categories'
  ): Promise<{ type: 'success'; any: boolean } | { type: 'failure' }> {
    const { data, error } = await this.scopedFrom(table).select('id').limit(1);
    if (error) {
      reportRpcFailure(`${table}.select`, error.code);
      return { type: 'failure' };
    }
    return { type: 'success', any: data.length > 0 };
  }

  async getCollectionRow(
    table: CollectionName,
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

  async createCollectionRow(
    table: CollectionName,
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

  async saveCollectionRow(
    table: CollectionName,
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

  async getRowDeletion(table: CollectionName, id: string): Promise<RowDeletionOutcome> {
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

  async deleteCollectionRow(
    table: CollectionName,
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
  #save(table: CollectionName, id: string | null, values: Record<string, unknown>, expectedVersion?: string) {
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

/** The select list of a read: the columns every row has, then the given ones, a column of links as the rows of its link table. */
function selectOf(table: CollectionName, columns: ReadonlyArray<string>): string {
  const links = LINK_COLUMNS[table] ?? {};
  return [...new Set(['id', 'external_id', 'updated_at', ...columns])]
    .map((name) => (links[name] ? `${links[name].table}(${links[name].column})` : name))
    .join(', ');
}

/** A row as read, the rows of each link table replaced by a sorted list of ids, or null for none. */
function withLinks(table: CollectionName, row: unknown): unknown {
  const result = { ...(row as Record<string, unknown>) };
  for (const [name, link] of Object.entries(LINK_COLUMNS[table] ?? {})) {
    const linked = result[link.table] as ReadonlyArray<Record<string, string>> | undefined;
    if (!linked) continue;
    delete result[link.table];
    result[name] = linked.length > 0 ? linked.map((entry) => entry[link.column]).sort() : null;
  }
  return result;
}
