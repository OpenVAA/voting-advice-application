/** The stored rows of a transfer as an export writes them and an import is planned against them. */

import { collectionsOf, interchangeFromStoredRows } from '@openvaa/app-shared';
import { columnOf } from '#lib/admin/collections/collectionDescription.ts';
import { externalIdLookup, idToExternalId, refusedRowsOf } from './collectionImport';
import type {
  AnyImportPatch,
  InterchangeCollection,
  InterchangeFormat,
  StoredInterchangeRow,
  StoredUnservedText
} from '@openvaa/app-shared';
import type { ImportStoredRows, RefusedRow, StoredRecords } from '#lib/admin/collections/import/importPlan.type.ts';
import type { CollectionName, CollectionRow, createAdminWriter } from '#lib/api/adminWriter.ts';

/**
 * The stored rows, or why they could not be read.
 * - `document`: the canonical interchange document.
 * - `stored`: the rows an import is planned against.
 * - `unservedText`: the stored text in locales the project does not serve, which the document leaves out.
 * - `imageCount`: how many rows carry an image, which the document leaves out.
 * - `pendingParents`: how many nominations the document leaves out because they ask for a parent the project does not have.
 * - `answersOmitted`: how many answers the document leaves out because their question is a draft or has no external id.
 */
export type StoredRead =
  | {
      type: 'success';
      document: Record<string, unknown>;
      stored: ImportStoredRows;
      unservedText: StoredUnservedText;
      imageCount: number;
      pendingParents?: number;
      answersOmitted?: number;
    }
  | StoredReadRefusal;

/** Why stored rows could not be read: rows the format cannot carry, or a failed read. */
export type StoredReadRefusal = { type: 'refusedRows'; items: Array<RefusedRow> } | { type: 'failure' };

/** What the rows are read for: an import, with its patch, or an export, with the options the admin chose. */
export type StoredRequest = { patch: AnyImportPatch } | { options: ReadonlyArray<string> };

/** Reads the stored rows of a transfer. */
export type StoredReader = (request: StoredRequest) => Promise<StoredRead>;

/**
 * What a collection's own reader adds to the rows of a format.
 * - `virtual`: the item keys that no column of a row's table holds, or that `complete` reads itself.
 * - `omitTest`: leaves out the test candidates and parties, whose mark no document carries.
 * - `complete`: gives the rows, by collection, their virtual keys as an interchange item holds them, and answers for each row the rows its records are stored as.
 */
export type RowCompletion = {
  virtual: ReadonlyArray<string>;
  omitTest?: boolean;
  complete: (
    rows: Readonly<Record<string, Array<CollectionRow>>>
  ) =>
    | { type: 'success'; records?: Readonly<Record<string, ReadonlyArray<StoredRecords | undefined>>> }
    | StoredReadRefusal;
};

/**
 * Read every row of a format's collections, and the external ids of the rows they refer to elsewhere.
 * @param format - The format.
 * @param writer - The admin's writer.
 * @param locales - The project's locales: stored text in any other is left out and its locales reported.
 * @param completion - See {@link RowCompletion}.
 */
export async function readStoredRows(
  format: InterchangeFormat,
  writer: Pick<ReturnType<typeof createAdminWriter>, 'listCollectionRows'>,
  locales: ReadonlyArray<string>,
  completion?: RowCompletion
): Promise<StoredRead> {
  const collections = collectionsOf(format);
  const own = new Set<string>(collections.map(([name]) => name));
  const outside = new Set(
    collections.flatMap(([, { fields }]) =>
      Object.values(fields).flatMap(({ reference, members = {} }) =>
        [reference, ...Object.values(members).map((member) => member.reference)].flatMap((each) => each?.to ?? [])
      )
    )
  ).difference(own);
  const reads = await Promise.all([
    ...collections.map(async ([name, collection]) => {
      const keys = Object.keys(collection.fields).filter((key) => !completion?.virtual.includes(key));
      const marked = completion?.omitTest && TEST_MARKED.includes(name);
      const columns = [...keys.map((key) => columnOf(collection, key)), 'image', ...(marked ? [TEST_MARK] : [])];
      return [name, await writer.listCollectionRows(name as CollectionName, columns)] as const;
    }),
    ...[...outside].map(async (name) => [name, await writer.listCollectionRows(name as CollectionName, [])] as const)
  ]);
  const rows: Record<string, Array<CollectionRow>> = {};
  for (const [name, outcome] of reads) {
    if (outcome.type !== 'success') return { type: 'failure' };
    rows[name] = (completion?.omitTest ? withoutTestRows(outcome.rows) : outcome.rows).toSorted(byOrder);
  }
  orderLinks(collections, rows);
  const completed = completion?.complete(rows);
  if (completed && completed.type !== 'success') return completed;

  const read = interchangeFromStoredRows(format, {
    rows: rows as Record<string, Array<StoredInterchangeRow>>,
    externalIds: Object.fromEntries([...outside].map((name) => [name, idToExternalId(rows[name])])),
    locales,
    unservedLocales: 'drop'
  });
  if (!read.success) return { type: 'refusedRows', items: refusedRowsOf(format, read.issues, rows) };
  const document = read.data as unknown as Record<string, Array<Record<string, unknown>>>;
  return {
    type: 'success',
    document,
    stored: {
      items: Object.fromEntries(
        collections.map(([name]) => [
          name,
          document[name].map((item, index) => {
            const records = completed?.records?.[name]?.[index];
            return { item, updated_at: rows[name][index].updated_at, ...(records ? { records } : {}) };
          })
        ])
      ),
      references: Object.fromEntries([...outside].map((name) => [name, externalIdLookup(rows[name])])),
      unservedLocales: read.unservedLocales
    },
    unservedText: read.unservedText,
    imageCount: read.notices.filter(({ code }) => code === 'image_omitted').length
  };
}

/** The collections whose rows can be test ones, and the column that says so. */
const TEST_MARKED: ReadonlyArray<string> = ['candidates', 'organizations'];
const TEST_MARK = 'is_test';

/** The rows that are not test ones, without the column that says so. */
function withoutTestRows(rows: ReadonlyArray<CollectionRow>): Array<CollectionRow> {
  return rows.flatMap(({ [TEST_MARK]: isTest, ...row }) => (isTest === true ? [] : [row]));
}

/** In the stored order, and rows without an order of their own by external id, so that the same content always makes the same file. */
function byOrder(a: CollectionRow, b: CollectionRow): number {
  function orderOf({ sort_order }: CollectionRow): number {
    return typeof sort_order === 'number' ? sort_order : Infinity;
  }
  const [first, second] = [orderOf(a), orderOf(b)];
  if (first !== second) return first - second;
  return (a.external_id ?? '').localeCompare(b.external_id ?? '', 'en', { numeric: true });
}

/** Put the ids of every list of references in the order of the rows they name, since links are stored in none. */
function orderLinks(
  collections: ReadonlyArray<readonly [string, InterchangeCollection]>,
  rows: Readonly<Record<string, Array<CollectionRow>>>
): void {
  for (const [name, collection] of collections)
    for (const [key, { type, reference }] of Object.entries(collection.fields)) {
      if (type !== 'referenceList' || !reference) continue;
      const position = new Map(rows[reference.to].map(({ id }, index) => [id, index]));
      const column = columnOf(collection, key);
      for (const row of rows[name]) {
        const ids = row[column];
        if (Array.isArray(ids)) row[column] = ids.toSorted((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0));
      }
    }
}
