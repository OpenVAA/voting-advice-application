/**
 * How a seed's rows are split across `bulk_import` and `bulk_delete` calls.
 *
 * PostgREST runs each RPC call as one statement under the role's `statement_timeout`, which a hosted project holds to a few seconds. A small dataset, which is every E2E template and the `default` template, goes in one call, so it commits or rolls back as a whole. A dataset larger than {@link BULK_CALL_MAX_ROWS} goes in several calls of at most that many rows each, every call its own transaction: a failed call leaves the calls before it committed.
 *
 * Pure planning only; the client methods that send the calls are `SupabaseAdminClient.bulkImport` and `runTeardown`.
 */

/**
 * The most rows one `bulk_import` or `bulk_delete` call carries once a dataset is split.
 *
 * A dataset of at most this many rows is not split at all. The `default` template (about 750 rows) and every E2E template stay under it; the `load` template (about 10,000) is split into about ten calls.
 */
export const BULK_CALL_MAX_ROWS = 1000;

/**
 * The collections `bulk_import` accepts, in the order it writes them: its `processing_order`, in `apps/supabase/supabase/schema/501-bulk-operations.sql`. A test reads that array from the SQL and holds this one equal to it.
 */
export const BULK_IMPORT_ORDER = [
  'elections',
  'constituency_groups',
  'constituencies',
  'organizations',
  'alliances',
  'factions',
  'candidates',
  'question_categories',
  'questions',
  'nominations',
  'app_settings'
] as const;

/**
 * The collections that travel whole in the first call of a split import.
 *
 * `bulk_import` writes an election's constituency-group links and a constituency group's constituency links within the call that carries the election or the group, so the groups and constituencies those links name must be written by then. Keeping the three collections in one call guarantees that.
 */
const IMPORT_STRUCTURE_COLLECTIONS: ReadonlySet<string> = new Set([
  'elections',
  'constituency_groups',
  'constituencies'
]);

/**
 * Split a `bulk_import` payload into the payloads of successive calls.
 *
 * A payload of at most `maxRows` rows is returned as the only element, the same object, so it is sent in one call exactly as given. A larger one is split:
 *   - the first call holds every collection `bulk_import` does not accept, so it refuses them before anything is written, and the elections, constituency groups and constituencies whole;
 *   - the remaining rows follow in `bulk_import`'s own collection order and in their array order, filling each call up to `maxRows` rows.
 *
 * Order is what makes a split payload resolve: `bulk_import` resolves an `{ external_id }` reference against the database, so a row may name any row of an earlier call, and within a call any row before it. A nomination's parent nomination therefore stays resolvable as long as the parent precedes it in the array, which a single call already requires.
 *
 * @param payload - the payload, keyed by `bulk_import` collection name.
 * @param maxRows - the most rows of a call; {@link BULK_CALL_MAX_ROWS} when absent.
 * @returns the payloads of the calls, in the order they are to be sent.
 */
export function planImportCalls(
  payload: Record<string, Array<unknown>>,
  maxRows: number = BULK_CALL_MAX_ROWS
): Array<Record<string, Array<unknown>>> {
  const total = Object.values(payload).reduce((sum, rows) => sum + rows.length, 0);
  if (total <= maxRows) return [payload];

  const known: ReadonlySet<string> = new Set(BULK_IMPORT_ORDER);
  const first: Record<string, Array<unknown>> = {};
  for (const [collection, rows] of Object.entries(payload)) {
    if (!known.has(collection) || IMPORT_STRUCTURE_COLLECTIONS.has(collection)) first[collection] = rows;
  }

  const calls: Array<Record<string, Array<unknown>>> = [first];
  let current = first;
  let currentRows = Object.values(first).reduce((sum, rows) => sum + rows.length, 0);
  for (const collection of BULK_IMPORT_ORDER) {
    if (IMPORT_STRUCTURE_COLLECTIONS.has(collection) || !Object.hasOwn(payload, collection)) continue;
    for (const row of payload[collection]) {
      if (currentRows >= maxRows) {
        current = {};
        currentRows = 0;
        calls.push(current);
      }
      (current[collection] ??= []).push(row);
      currentRows++;
    }
  }
  return calls;
}

/**
 * Add up the `{ created, updated }` counts `bulk_import` returns per collection, across the calls of a split import.
 *
 * @param results - the result of every call.
 * @returns one result in the shape of a single call's.
 */
export function sumImportResults(results: Array<Record<string, unknown>>): Record<string, unknown> {
  const sum: Record<string, { created: number; updated: number }> = {};
  for (const result of results) {
    for (const [collection, counts] of Object.entries(result ?? {})) {
      const { created, updated } = (counts ?? {}) as { created?: unknown; updated?: unknown };
      const entry = (sum[collection] ??= { created: 0, updated: 0 });
      if (typeof created === 'number') entry.created += created;
      if (typeof updated === 'number') entry.updated += updated;
    }
  }
  return sum;
}

/**
 * The order a split teardown deletes its tables in.
 *
 * `bulk_delete` deletes questions before candidates and organizations, and deleting a question rewrites the `answers` of every entity that answered it: at election scale that is one update per question per candidate, which alone outlasts a hosted `statement_timeout`. A split teardown therefore deletes the answering entities first. The order respects every foreign key between the tables: nominations before the entities and the election structure they name, factions before their organizations, questions before their categories.
 */
export const SPLIT_DELETE_ORDER = [
  'nominations',
  'candidates',
  'factions',
  'alliances',
  'organizations',
  'questions',
  'question_categories',
  'constituencies',
  'constituency_groups',
  'elections'
] as const;

/** A row a teardown is to delete: its id, and for a nomination the nomination it stands under. */
export interface TeardownRow {
  id: string;
  parent_nomination_id?: string | null;
}

/** The argument of one `bulk_delete` call. */
export type BulkDeleteCollections = Record<
  string,
  { prefix?: string; ids?: Array<string>; external_ids?: Array<string> }
>;

/**
 * Plan the `bulk_delete` calls that remove a prefix's rows.
 *
 * At most `maxRows` rows in all: one call naming every table by the prefix, the call a teardown has always made. More: calls of at most `maxRows` ids each, one table at a time in {@link SPLIT_DELETE_ORDER}, a table's nominations ordered by {@link orderNominationsForDelete}.
 *
 * @param tables - the tables to clear, each named in the single call.
 * @param rowsByTable - the rows of each table that match the prefix.
 * @param prefix - the external id prefix.
 * @param maxRows - the most rows of a call; {@link BULK_CALL_MAX_ROWS} when absent.
 * @returns the arguments of the calls, in the order they are to be sent.
 */
export function planTeardownDeletes(
  tables: ReadonlyArray<string>,
  rowsByTable: Readonly<Record<string, ReadonlyArray<TeardownRow>>>,
  prefix: string,
  maxRows: number = BULK_CALL_MAX_ROWS
): Array<BulkDeleteCollections> {
  const total = tables.reduce((sum, table) => sum + (rowsByTable[table]?.length ?? 0), 0);
  if (total <= maxRows) {
    const collections: BulkDeleteCollections = {};
    for (const table of tables) collections[table] = { prefix };
    return [collections];
  }

  const ordered = [
    ...SPLIT_DELETE_ORDER.filter((table) => tables.includes(table)),
    ...tables.filter((table) => !(SPLIT_DELETE_ORDER as ReadonlyArray<string>).includes(table))
  ];
  const calls: Array<BulkDeleteCollections> = [];
  for (const table of ordered) {
    const rows = rowsByTable[table] ?? [];
    const ids = table === 'nominations' ? orderNominationsForDelete(rows) : rows.map((row) => row.id);
    for (let i = 0; i < ids.length; i += maxRows) {
      calls.push({ [table]: { ids: ids.slice(i, i + maxRows) } });
    }
  }
  return calls;
}

/**
 * Order nominations so that none is deleted before a nomination standing under it.
 *
 * `parent_nomination_id` refuses the delete of a nomination while another still stands under it, so a split delete must remove the children first. Each nomination is placed by its depth below the topmost nomination of the set it belongs to, deepest first; a parent outside the set counts as no parent.
 *
 * @param rows - the nominations, with their parents.
 * @returns their ids, every child before its parent.
 * @throws Error when the nominations stand under one another in a circle.
 */
export function orderNominationsForDelete(rows: ReadonlyArray<TeardownRow>): Array<string> {
  const parentOf = new Map(rows.map((row) => [row.id, row.parent_nomination_id ?? null]));
  const depthOf = new Map<string, number>();
  function depth(id: string): number {
    const known = depthOf.get(id);
    if (known !== undefined) return known;
    const chain: Array<string> = [];
    let cursor: string | null = id;
    while (cursor !== null && parentOf.has(cursor) && !depthOf.has(cursor)) {
      if (chain.includes(cursor)) throw new Error('The nominations to delete stand under one another in a circle.');
      chain.push(cursor);
      cursor = parentOf.get(cursor) ?? null;
    }
    let base = cursor !== null && depthOf.has(cursor) ? depthOf.get(cursor)! + 1 : 0;
    for (let i = chain.length - 1; i >= 0; i--) depthOf.set(chain[i], base++);
    return depthOf.get(id)!;
  }
  return rows
    .map((row, index) => ({ id: row.id, depth: depth(row.id), index }))
    .sort((a, b) => b.depth - a.depth || a.index - b.index)
    .map((row) => row.id);
}
