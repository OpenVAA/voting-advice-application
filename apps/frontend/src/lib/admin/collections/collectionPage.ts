import { pageCount } from '#lib/admin/utils/urlList.ts';
import { cellText, rowName } from './cellText';
import { columnOf } from './collectionDescription';
import type { CollectionRow } from '#lib/api/adminWriter.ts';
import type { CellContext, ReferenceNames } from './cellText';
import type { AdminCollection, CollectionQuery } from './collectionDescription';

/** How many rows one page of a list shows. */
export const COLLECTION_PAGE_SIZE = 50;

/** One page of a list. */
export type CollectionListPage = {
  rows: Array<CollectionRow>;
  /** How many rows the search finds. */
  total: number;
  /** How many rows the collection has. */
  stored: number;
  pageCount: number;
  /** The names of the rows that the page's rows refer to. */
  names: ReferenceNames;
};

/**
 * One page of a collection's list: the rows that match the search, sorted and cut to the page.
 *
 * The search reads the name in every locale and the external id. A column is sorted by its words in the UI locale, a number or a date by its value, and rows without a value come last in both directions. Rows that sort alike, and an unsorted list, keep the order they are given in.
 * @param collection - The collection.
 * @param rows - Every row, in its stored order.
 * @param query - The search, the sort and the page.
 * @param context - What the values are written with.
 * @returns The page; one past the last is empty.
 */
export function collectionListPage(
  collection: AdminCollection,
  rows: ReadonlyArray<CollectionRow>,
  { q, sort, page }: CollectionQuery,
  context: CellContext
): CollectionListPage {
  const found = q ? rows.filter((row) => matches(collection, row, q, context)) : [...rows];
  const ordered = sort ? sortRows(collection, found, sort, context) : found;
  const shown = ordered.slice((page - 1) * COLLECTION_PAGE_SIZE, page * COLLECTION_PAGE_SIZE);
  return {
    rows: shown,
    total: found.length,
    stored: rows.length,
    pageCount: pageCount(found.length, COLLECTION_PAGE_SIZE),
    names: namesOf(collection, shown, context.names)
  };
}

/** Whether a row's name, in any locale, or its external id holds the search text. */
function matches(collection: AdminCollection, row: CollectionRow, q: string, context: CellContext): boolean {
  const { locale } = context;
  const texts = collection.nameFields.flatMap((key) => {
    const name = row[columnOf(collection.interchange, key)];
    return typeof name === 'object' && name !== null ? Object.values(name) : [name];
  });
  const sought = q.toLocaleLowerCase(locale);
  return [...texts, rowName(collection, row, context), row.external_id].some(
    (text) => typeof text === 'string' && text.toLocaleLowerCase(locale).includes(sought)
  );
}

/** The rows sorted by a column. */
function sortRows(
  collection: AdminCollection,
  rows: ReadonlyArray<CollectionRow>,
  { column, direction }: NonNullable<CollectionQuery['sort']>,
  context: CellContext
): Array<CollectionRow> {
  const { type } = collection.interchange.fields[column];
  const collator = new Intl.Collator(context.locale, { numeric: true });
  const sign = direction === 'descending' ? -1 : 1;

  function keyOf(row: CollectionRow): string | number | null {
    const value = row[columnOf(collection.interchange, column)];
    if (value === null || value === undefined) return null;
    if (type === 'number' || type === 'boolean') return Number(value);
    return (type === 'date' ? String(value) : cellText(collection, row, column, context)) || null;
  }
  return rows
    .map((row) => ({ row, key: keyOf(row) }))
    .sort((a, b) => {
      if (a.key === null || b.key === null) return Number(a.key === null) - Number(b.key === null);
      const order =
        typeof a.key === 'number' && typeof b.key === 'number'
          ? a.key - b.key
          : collator.compare(String(a.key), String(b.key));
      return sign * order;
    })
    .map(({ row }) => row);
}

/** The names of the rows that `rows` refer to in the list's columns. */
function namesOf(
  { columns, interchange }: AdminCollection,
  rows: ReadonlyArray<CollectionRow>,
  names: ReferenceNames
): ReferenceNames {
  const used: Record<string, Record<string, ReferenceNames[string][string]>> = {};
  for (const key of columns) {
    const { reference } = interchange.fields[key];
    if (!reference) continue;
    const own = (used[reference.to] ??= {});
    for (const row of rows)
      for (const id of [row[reference.column]].flat())
        if (typeof id === 'string' && names[reference.to]?.[id]) own[id] = names[reference.to][id];
  }
  return used;
}
