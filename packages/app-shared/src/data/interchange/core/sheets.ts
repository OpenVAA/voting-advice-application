import { collectionsOf } from './format';
import { parseImportJson, parseImportTable } from './parseImport';
import { flattenTable, namedColumn } from './table';
import { tableLayout } from './table/columns';
import type { InterchangeIssue } from './errors';
import type { InterchangeCollections, InterchangeFormat } from './format';
import type { ImportParseResult, ParseImportOptions } from './parseImport';
import type { ImportPatch, ImportSource } from './patch.schema';
import type { TableOptions } from './table';

/**
 * The workbook form of an interchange format: one sheet per collection, named as the collection, with the columns of the table form but `format_version` and `kind`, which the sheet tells. A workbook is read by putting its sheets back into one table, so every check of a table import applies to it.
 */

/** A sheet: its name, and its rows as text, the header first. */
export type InterchangeSheet = { name: string; rows: ReadonlyArray<ReadonlyArray<string>> };

/** The name of the sheet that is for the reader of the workbook alone, whose `format_version` row names the version. */
export const GUIDE_SHEET = 'guide';

/** The columns a sheet leaves out. */
const TOLD_COLUMNS = ['format_version', 'kind'];

/** The options of {@link flattenSheets}. */
export type FlattenSheetsOptions = Omit<TableOptions, 'delimiter' | 'expansion'> & {
  /**
   * The fields that get columns even when no item gives them, by collection, a record's value as `nominations.election`. A collection that is not named keeps every column.
   */
  columns?: Readonly<Record<string, ReadonlyArray<string>>>;
};

/** What an import parse of a workbook answers: besides the patch, where each row of the joined table is. */
export type ImportSheetsResult<TPatch> = ImportParseResult<TPatch> & {
  /** The place of the 1-based data row `n` at index `n - 1`. */
  places: ReadonlyArray<NonNullable<ImportSource['place']>>;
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
  { columns: wanted, ...options }: FlattenSheetsOptions = {}
): Array<{ name: string; rows: Array<Array<string>> }> {
  const items = doc as Record<string, unknown>;
  return collectionsOf(format).map(([name, collection]) => {
    const collections = { [name]: collection };
    const { leading, trailing } = format.table;
    function own(columns: ReadonlyArray<string>): Array<string> {
      return columns.filter((column) => TOLD_COLUMNS.includes(column) || Object.hasOwn(collection.fields, column));
    }
    const table = tableLayout(collections, { leading: own(leading), trailing: own(trailing) });
    const [header, ...rows] = flattenTable(
      { ...format, collections, table },
      { version: items.version, [name]: items[name] },
      { ...options, expansion: 'sheet' }
    );
    const kept = header.flatMap((text, index) => {
      if (TOLD_COLUMNS.includes(text)) return [];
      const isKept =
        !wanted?.[name] || wanted[name].includes(columnField(format, text)) || rows.some((row) => row[index] !== '');
      return isKept ? [index] : [];
    });
    return { name, rows: [header, ...rows].map((row) => kept.map((index) => row[index])) };
  });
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
 * A sheet belongs to the collection its name says, in any letter case; the guide sheet is skipped and any other sheet is named in a `skippedSheets` notice. A sheet's first filled row is its header, and a column without a header and without cells is dropped. The sheets are joined into one table and read with `parseImportTable`, so the issues are its own; an issue of a sheet as a whole names the sheet in `params.sheet`. A workbook with no sheet of a collection answers `unsupported_format`.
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
  const places: Array<NonNullable<ImportSource['place']>> = [];
  const header = [...TOLD_COLUMNS];
  const rows: Array<Array<string>> = [];
  const issues: Array<InterchangeIssue> = [];
  const skipped: Array<string> = [];
  const sheetOfColumn = new Map<string, string>();
  const sheetOfCollection = new Set<string>();
  const version = guideVersion(sheets) ?? String(format.version);

  for (const { name: sheet, rows: sheetRows } of sheets) {
    const name = sheet.trim().toLowerCase();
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
    const seen = new Set<string>();
    for (const { text } of columns) {
      if (seen.has(text)) issues.push({ code: 'duplicate_column', path: [], column: text, params: { sheet } });
      seen.add(text);
      if (!sheetOfColumn.has(text)) sheetOfColumn.set(text, sheet);
      if (!header.includes(text)) header.push(text);
    }
    if (!seen.has('external_id') && data.some(isFilled))
      issues.push({ code: 'missing_column', path: [], column: 'external_id', params: { sheet } });
    data.forEach((cells, index) => {
      if (!isFilled(cells)) return;
      const row = [version, kind];
      for (const { text, index: column } of columns) {
        const cell = cells[column] ?? '';
        if (cell !== '' || !TOLD_COLUMNS.includes(text)) row[header.indexOf(text)] = cell;
      }
      rows.push(row);
      places.push({ sheet, row: first + index + 2 });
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
  for (const [name] of collectionsOf(format))
    for (const { source } of result.patch[name] as Array<{ source: ImportSource }>)
      if (source.row !== undefined) source.place = places[source.row - 1];
  if (skipped.length) result.patch.notices.push({ code: 'skippedSheets', params: { sheets: skipped } });
  return { ...result, places };
}

/** Whether a row has a cell with something else than spaces. */
function isFilled(row: ReadonlyArray<string>): boolean {
  return row.some((cell) => cell.trim() !== '');
}

/** The version the guide sheet names, if any. */
function guideVersion(sheets: ReadonlyArray<InterchangeSheet>): string | undefined {
  const guide = sheets.find(({ name }) => name.trim().toLowerCase() === GUIDE_SHEET);
  return guide?.rows.find(([label]) => label === 'format_version')?.[1];
}
