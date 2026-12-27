import { isClearToken, restoreCell } from './clear';
import { issuesFromZod } from './errors';
import { collectionsOf } from './format';
import { parseImportJson, parseImportTable } from './parseImport';
import { flattenTable, namedColumn } from './table';
import { decodeTextList, encodeTextList, tableLayout } from './table/columns';
import type { InterchangeIssue } from './errors';
import type { AnyInterchangeItem, InterchangeCollections, InterchangeFormat, SheetLink } from './format';
import type { ImportParseResult, ParseImportOptions } from './parseImport';
import type { ImportEntry, ImportPatch, ImportSource } from './patch.schema';
import type { TableOptions } from './table';

/**
 * The workbook form of an interchange format: one sheet per collection, named as the collection, with the columns of the table form but `format_version` and `kind`, which the sheet tells. A link of the format's `sheetLinks` is a column of the rows it names. A workbook is read by putting its sheets back into one table, so every check of a table import applies to it.
 */

/** A sheet: its name, and its rows as text, the header first. */
export type InterchangeSheet = { name: string; rows: ReadonlyArray<ReadonlyArray<string>> };

/** The name of the sheet that is for the reader of the workbook alone, whose `format_version` row names the version. */
export const GUIDE_SHEET = 'guide';

/** The columns a sheet leaves out. */
const TOLD_COLUMNS = ['format_version', 'kind'];

/** The options of {@link flattenSheets}. */
export type FlattenSheetsOptions = Omit<TableOptions, 'delimiter' | 'expansion' | 'questions' | 'records'> & {
  /**
   * The fields that get columns even when no item gives them, by collection, a record's value as `nominations.election`. A collection that is not named keeps every column.
   */
  columns?: Readonly<Record<string, ReadonlyArray<string>>>;
  /** The `questions` of {@link TableOptions}, by collection. */
  questions?: Readonly<Record<string, TableOptions['questions']>>;
  /** The `records` of {@link TableOptions}, by collection. */
  records?: Readonly<Record<string, TableOptions['records']>>;
};

/** Where a row of a workbook is: its collection, its sheet's name and its row there, as the spreadsheet program numbers it. */
export type ImportSheetPlace = NonNullable<ImportSource['place']> & { collection: string };

/** What an import parse of a workbook answers: besides the patch, where each row of the joined table is. */
export type ImportSheetsResult<TPatch> = ImportParseResult<TPatch> & {
  /** The place of the 1-based data row `n` at index `n - 1`. */
  places: ReadonlyArray<ImportSheetPlace>;
};

/**
 * Write an interchange document as sheets, under the `sheet` expansion.
 * @param format - The format.
 * @param doc - A canonical document.
 * @param options - See {@link FlattenSheetsOptions}.
 * @returns One sheet per collection, in document order, the empty ones included.
 */
export function flattenSheets(
  format: InterchangeFormat,
  doc: object,
  { columns: wanted, questions, records, ...options }: FlattenSheetsOptions = {}
): Array<{ name: string; rows: Array<Array<string>> }> {
  const items = doc as Record<string, unknown>;
  const sheets = collectionsOf(format).map(([name, collection]) => {
    const collections = { [name]: collection };
    const { leading, trailing } = format.table;
    function own(columns: ReadonlyArray<string>): Array<string> {
      return columns.filter((column) => TOLD_COLUMNS.includes(column) || Object.hasOwn(collection.fields, column));
    }
    const table = tableLayout(collections, { leading: own(leading), trailing: own(trailing) });
    const [header, ...rows] = flattenTable(
      { ...format, collections, table },
      { version: items.version, [name]: items[name] },
      { ...options, questions: questions?.[name], records: records?.[name], expansion: 'sheet' }
    );
    const kept = header.flatMap((text, index) => {
      if (TOLD_COLUMNS.includes(text)) return [];
      const isKept =
        !wanted?.[name] || wanted[name].includes(columnField(format, text)) || rows.some((row) => row[index] !== '');
      return isKept ? [index] : [];
    });
    return { name, rows: [header, ...rows].map((row) => kept.map((index) => row[index])) };
  });
  for (const link of format.sheetLinks) turnLink(link, sheets, items[link.to] as ReadonlyArray<AnyInterchangeItem>);
  return sheets;
}

/** Move a link from the sheet of the rows that hold it to a column, after the external id, of the rows it names. */
function turnLink(
  { from, column, to, field }: SheetLink,
  sheets: ReadonlyArray<{ name: string; rows: Array<Array<string>> }>,
  holders: ReadonlyArray<AnyInterchangeItem>
): void {
  const named = new Map<string, Array<string>>();
  for (const { external_id: holder, [field]: ids = [] } of holders)
    for (const id of ids as ReadonlyArray<string>) named.set(id, [...(named.get(id) ?? []), holder]);
  for (const { name, rows } of sheets) {
    const [header] = rows;
    if (name === to) {
      const index = header.indexOf(field);
      if (index >= 0) for (const row of rows) row.splice(index, 1);
    }
    if (name === from) {
      const index = header.indexOf('external_id');
      rows.forEach((row, position) => {
        row.splice(index + 1, 0, position === 0 ? column : encodeTextList(named.get(restoreCell(row[index])) ?? []));
      });
    }
  }
}

/**
 * The field a header text is about, a record's value as `nominations.election`.
 * @param format - The format.
 * @param text - A header text.
 */
export function columnField({ table }: Pick<InterchangeFormat, 'table'>, text: string): string {
  const column = namedColumn(table, text);
  switch (column?.kind) {
    case 'item':
      return column.column;
    case 'record':
      return `${column.field}.${column.member}`;
    case 'path':
      return column.dotted.root;
    case 'localized':
    case 'answer':
      return column.field;
    default:
      return text;
  }
}

/**
 * Read the sheets of a workbook into a patch.
 *
 * A sheet belongs to the collection its name says, in any letter case; the guide sheet is skipped and any other sheet is named in a `skippedSheets` notice. A sheet's first filled row is its header, and a column without a header and without cells is dropped. A column of the format's `sheetLinks` is read into the items that hold the link. The sheets are joined into one table and read with `parseImportTable`, so the issues are its own; an issue of a sheet as a whole names the sheet in `params.sheet`. A workbook with no sheet of a collection answers `unsupported_format`.
 * @param format - The format.
 * @param sheets - The sheets, with their blank rows kept.
 * @param options - The locales the project serves.
 * @returns The patch and the issues of the rows it leaves out, or the issues that refuse the workbook, with the place of each row.
 */
export function parseImportSheets<TCollections extends InterchangeCollections>(
  format: InterchangeFormat<TCollections>,
  sheets: ReadonlyArray<InterchangeSheet>,
  options: ParseImportOptions = {}
): ImportSheetsResult<ImportPatch<TCollections>> {
  const collections = new Map(collectionsOf(format).map(([name, { kind }]) => [name as string, kind]));
  const places: Array<ImportSheetPlace> = [];
  const header = [...TOLD_COLUMNS];
  const rows: Array<Array<string>> = [];
  const issues: Array<InterchangeIssue> = [];
  const skipped: Array<string> = [];
  const sheetOfColumn = new Map<string, string>();
  const sheetOfCollection = new Set<string>();
  /** The cells of each turned link's column, by the 1-based row of the joined table. */
  const linkCells = new Map<SheetLink, Map<number, string>>();
  const version = guideVersion(sheets) ?? String(format.version);

  for (const { name: sheet, rows: sheetRows } of sheets) {
    const name = collectionName(sheet);
    const kind = collections.get(name);
    if (kind === undefined || sheetOfCollection.has(name)) {
      if (name !== GUIDE_SHEET && sheetRows.some(isFilled)) skipped.push(sheet);
      continue;
    }
    sheetOfCollection.add(name);
    const first = sheetRows.findIndex(isFilled);
    if (first < 0) continue;
    const data = sheetRows.slice(first + 1);
    const columns = sheetRows[first].flatMap((cell, index) => {
      const text = cell.trim();
      return text === '' && !data.some((row) => (row[index] ?? '') !== '') ? [] : [{ text, index }];
    });
    const links = format.sheetLinks.filter(({ from }) => from === name);
    function isLinkColumn(text: string): boolean {
      return links.some(({ column }) => column === text);
    }
    const seen = new Set<string>();
    for (const { text } of columns) {
      if (seen.has(text)) issues.push({ code: 'duplicate_column', path: [], column: text, params: { sheet } });
      seen.add(text);
      if (!sheetOfColumn.has(text)) sheetOfColumn.set(text, sheet);
      if (!isLinkColumn(text) && !header.includes(text)) header.push(text);
    }
    if (!seen.has('external_id') && data.some(isFilled))
      issues.push({ code: 'missing_column', path: [], column: 'external_id', params: { sheet } });
    for (const link of links) if (seen.has(link.column)) linkCells.set(link, new Map());
    data.forEach((cells, index) => {
      if (!isFilled(cells)) return;
      const row = [version, kind];
      for (const { text, index: column } of columns) {
        const cell = cells[column] ?? '';
        const link = links.find((own) => own.column === text);
        if (link) linkCells.get(link)!.set(rows.length + 1, cell);
        else if (cell !== '' || !TOLD_COLUMNS.includes(text)) row[header.indexOf(text)] = cell;
      }
      rows.push(row);
      places.push({ collection: name, sheet, row: first + index + 2 });
    });
  }

  if (sheetOfCollection.size === 0)
    return { success: false, issues: [{ code: 'unsupported_format', path: [] }], places };
  if (issues.length) return { success: false, issues, places };
  const table = [header, ...rows.map((row) => header.map((_, index) => row[index] ?? ''))];
  const result = rows.length
    ? parseImportTable(format, table, options)
    : parseImportJson(format, { format: format.format, version: format.version }, options);
  if (!result.success)
    return {
      ...result,
      places,
      issues: result.issues.map((issue) => {
        const sheet = issue.row === undefined ? sheetOfColumn.get(issue.column ?? '') : places[issue.row - 1]?.sheet;
        return sheet === undefined ? issue : { ...issue, params: { ...issue.params, sheet } };
      })
    };
  for (const [name, { fields }] of collectionsOf(format))
    for (const { source } of result.patch[name] as Array<{ source: ImportSource }>) {
      if (source.row === undefined) continue;
      const { sheet, row } = places[source.row - 1];
      source.place = { sheet, row };
      if (Object.hasOwn(fields, 'choices')) source.declared = ['choices'];
    }
  for (const [link, cells] of linkCells) result.issues.push(...readLink(format, link, cells, result.patch));
  if (skipped.length) result.patch.notices.push({ code: 'skippedSheets', params: { sheets: skipped } });
  return { ...result, places };
}

/**
 * Give each `to` item of a patch the `from` items whose cells name it, beside those it lists itself. One that no cell names gets an empty list, which its `declared` states as its whole list; one without a row of its own is added as `namedOnly`.
 * @returns The issues of the cells that are not a list of external ids.
 */
function readLink(
  format: InterchangeFormat,
  { from, column, to, field }: SheetLink,
  cells: ReadonlyMap<number, string>,
  patch: object
): Array<InterchangeIssue> {
  const entries = patch as Record<string, Array<ImportEntry<AnyInterchangeItem>>>;
  const issues: Array<InterchangeIssue> = [];
  const named = new Map<string, { ids: Array<string>; place: ImportSource['place'] }>();
  for (const { item, source } of entries[from]) {
    const cell = cells.get(source.row!) ?? '';
    const at = { path: [from, source.position, column], row: source.row, column };
    if (isClearToken(cell)) {
      issues.push({ code: 'clear_not_allowed', ...at });
      continue;
    }
    const holders = decodeTextList(cell);
    if (!holders) {
      issues.push({ code: 'invalid_json_cell', ...at });
      continue;
    }
    const checked = format.collections[to].fields[field].patch.safeParse(holders, { reportInput: true });
    if (!checked.success) {
      issues.push(...issuesFromZod(checked.error.issues, []).map((issue) => ({ ...issue, ...at })));
      continue;
    }
    const seen = new Set<string>();
    for (const holder of holders as Array<string>) {
      if (seen.has(holder)) issues.push({ code: 'duplicate_reference', ...at, params: { external_id: holder } });
      seen.add(holder);
    }
    for (const holder of seen) {
      const known = named.get(holder);
      if (known) known.ids.push(item.external_id);
      else named.set(holder, { ids: [item.external_id], place: source.place });
    }
  }
  if (cells.size === 0) return issues;
  for (const { item, source } of entries[to]) {
    const own = item[field];
    const ids = named.get(item.external_id)?.ids ?? [];
    named.delete(item.external_id);
    if (isClearToken(own) && ids.length === 0) continue;
    item[field] = [...new Set([...(Array.isArray(own) ? (own as Array<string>) : []), ...ids])];
    source.declared = [...(source.declared ?? []), field];
  }
  for (const [external_id, { ids, place }] of named)
    entries[to].push({
      item: { external_id, [field]: ids },
      source: {
        place,
        position: entries[to].length,
        columns: { external_id: column, [field]: column },
        empty: [],
        declared: [field],
        namedOnly: true
      },
      paths: []
    });
  return issues;
}

/** Whether a row has a cell with something else than spaces. */
function isFilled(row: ReadonlyArray<string>): boolean {
  return row.some((cell) => cell.trim() !== '');
}

/** The name of the collection a sheet's name stands for, or of the guide sheet, whatever its letter case and the spaces around it. */
function collectionName(sheet: string): string {
  return sheet.trim().toLowerCase();
}

/** The version the guide sheet names, if any. */
function guideVersion(sheets: ReadonlyArray<InterchangeSheet>): string | undefined {
  const guide = sheets.find(({ name }) => collectionName(name) === GUIDE_SHEET);
  return guide?.rows.find(([label]) => label === 'format_version')?.[1];
}
