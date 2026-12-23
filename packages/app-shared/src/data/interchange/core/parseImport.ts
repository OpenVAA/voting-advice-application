import { issuesFromZod } from './errors';
import { collectionsOf } from './format';
import { mapCustomDataRecords, mapLocalizedValues } from './localizedValues';
import { crossItemIssues, isSupportedVersion, unsupportedVersion } from './parse';
import { ImportNoticeSchema, importPathValueSchema } from './patch.schema';
import { readTableRows } from './table';
import { columnOfPath } from './table/unflattenTable';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../utils/isPlainObject';
import type { CsvDelimiter } from '../../../utils/csv';
import type { InterchangeIssue } from './errors';
import type { AnyInterchangeItem, InterchangeCollection, InterchangeCollections, InterchangeFormat } from './format';
import type { ImportEntry, ImportNotice, ImportPatch, ImportPathValue } from './patch.schema';
import type { TableRowRead } from './table';

/**
 * The patch reading of an import: a JSON or table file read into one {@link ImportPatch}, whose items say only what the file gives, each with where it came from. Problems of the document as a whole refuse the file; problems of one item come back beside the accepted items, so a caller can still use the accepted items. The merge with the stored rows and the full schema run of the merged items happen when the import is planned.
 */

/** The answer of an import parse: the patch with the issues of the items it leaves out, or the issues that refuse the file. */
export type ImportParseResult<TPatch> =
  | { success: true; patch: TPatch; issues: Array<InterchangeIssue> }
  | { success: false; issues: Array<InterchangeIssue> };

/** The options of an import parse. */
export type ParseImportOptions = {
  /** The locales the project serves. A value of another supported locale is dropped with an `unservedLocales` notice, of an unknown one refused with `invalid_locale`. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
  /** The delimiter a CSV file was read with, as `readCsv` answers it; a table parse only. */
  delimiter?: CsvDelimiter;
};

/** The accepted items of a file by collection, indexed by their position; a refused item leaves a hole. */
type Entries = Record<string, Array<ImportEntry | undefined>>;

/** An external id a spreadsheet has turned into scientific notation, such as `1.23E+15`. */
const SCIENTIFIC_ID_PATTERN = /^\d(\.\d+)?E\+\d+$/i;

/**
 * Read a JSON import file into a patch.
 *
 * The envelope is checked first, each finding refusing the file: a value that is not an object answers `not_an_object`, another `format` `unsupported_format`, a missing `version` `missing_version` and an unsupported one `unsupported_version`, each as the only issue; then a top-level key other than the format's own answers `forbidden_key` or `unknown_key`, and a collection that is present but not a list `invalid_type`. A missing collection is empty. Each item is then read with its patch schema, after its empty-string locale values have moved to `source.empty`; a value of a supported locale outside `options.locales` is dropped with one `unservedLocales` notice, of an unknown locale refused with `invalid_locale`. Duplicate external ids and duplicate references are refused across the accepted items. An external id in scientific notation answers a `scientificId` notice. Every item issue carries its JSON path.
 * @param format - The format.
 * @param input - The file's content, e.g. the result of `JSON.parse`.
 * @param options - The locales the project serves.
 * @returns The patch and the issues of the items it leaves out, or the issues that refuse the file.
 */
export function parseImportJson<TCollections extends InterchangeCollections>(
  format: InterchangeFormat<TCollections>,
  input: unknown,
  options: ParseImportOptions = {}
): ImportParseResult<ImportPatch<TCollections>> {
  const refusal = envelopeIssues(format, input);
  if (refusal.length || !isPlainObject(input)) return { success: false, issues: refusal };

  const locales = localeSets(options);
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<ImportNotice> = [];
  const unserved: Array<string> = [];
  const entries = emptyByCollection<ImportEntry | undefined>(format);
  for (const [name, collection] of collectionsOf(format)) {
    const items = (input[name] ?? []) as Array<unknown>;
    items.forEach((raw, position) => {
      const externalId = isPlainObject(raw) ? raw.external_id : undefined;
      const notice = scientificIdNotice(externalId);
      if (notice) notices.push(notice);
      const { value, empty } = withoutEmptyLocales(collection, raw);
      const parsed = collection.patchSchema.safeParse(value, { reportInput: true });
      if (!parsed.success) {
        issues.push(...prefixed(issuesFromZod(parsed.error.issues, format.forbiddenKeys), name, position));
        return;
      }
      const served = servedLocalesOnly(collection, parsed.data as AnyInterchangeItem, locales, unserved);
      if (served.issues.length) {
        issues.push(...prefixed(served.issues, name, position));
        return;
      }
      entries[name][position] = { item: served.item, source: { position, columns: {}, empty }, paths: [] };
    });
  }
  issues.push(...refuseAcrossItems(format, entries, () => ({})));
  if (unserved.length) notices.unshift({ code: 'unservedLocales', params: { languages: unserved } });
  return { success: true, patch: patchOf(format, entries, notices), issues };
}

/**
 * Read a table import file, its header row then its data rows, into a patch.
 *
 * The table is read with `readTableRows` in patch mode. Its header issues, `missing_version`, `mixed_versions` and an unsupported version refuse the file; the issues of a row come back beside the accepted rows. Each row is then read with the patch schema of its kind, and each of its dotted values checked; duplicate external ids and duplicate references are refused across the accepted rows. An item's `source` carries its 1-based row, its position among the file's rows of its kind, the column of each key it set and its present-but-empty cells as the table read lists them. The table's notices are carried, with a `scientificId` notice for an external id in scientific notation. Every item issue carries its row and the header text of the column that caused it.
 * @param format - The format.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The locales the project serves and the file's delimiter.
 * @returns The patch and the issues of the rows it leaves out, or the issues that refuse the file.
 */
export function parseImportTable<TCollections extends InterchangeCollections>(
  format: InterchangeFormat<TCollections>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: ParseImportOptions = {}
): ImportParseResult<ImportPatch<TCollections>> {
  const read = readTableRows(format, rows, {
    mode: 'patch',
    locales: options.locales,
    delimiter: options.delimiter,
    rowIssues: 'report'
  });
  if (!read.success) return read;
  if (!isSupportedVersion(format, read.version))
    return { success: false, issues: [{ ...unsupportedVersion(read.version), column: 'format_version' }] };

  const issues = [...read.issues];
  const refusedRows = new Set(read.issues.flatMap(({ row }) => (row === undefined ? [] : [row])));
  const notices: Array<ImportNotice> = read.notices.map((notice) => ImportNoticeSchema.parse(notice));
  const entries = emptyByCollection<ImportEntry | undefined>(format);
  const reads = emptyByCollection<TableRowRead>(format);
  const byKind = new Map(collectionsOf(format).map(([name, collection]) => [collection.kind, { name, collection }]));
  const pathSchema = importPathValueSchema(format.collections);
  for (const rowRead of read.rows) {
    const read = byKind.get(rowRead.kind);
    if (!read) continue;
    const { name, collection } = read;
    const position = reads[name].push(rowRead) - 1;
    const notice = scientificIdNotice(rowRead.item.external_id, rowRead);
    if (notice) notices.push(notice);
    if (refusedRows.has(rowRead.row)) continue;
    const entry = tableEntry({ name, collection, forbiddenKeys: format.forbiddenKeys, pathSchema }, rowRead, position);
    if ('issues' in entry) issues.push(...entry.issues);
    else entries[name][position] = entry;
  }
  issues.push(...refuseAcrossItems(format, entries, (name, position) => reads[name][position]));
  return { success: true, patch: patchOf(format, entries, notices), issues };
}

/** The issues of a JSON import's envelope, empty when the file can be read item by item. */
function envelopeIssues(format: InterchangeFormat, input: unknown): Array<InterchangeIssue> {
  if (!isPlainObject(input)) return [{ code: 'not_an_object', path: [] }];
  if (input.format !== format.format) return [{ code: 'unsupported_format', path: ['format'] }];
  if (!Object.hasOwn(input, 'version')) return [{ code: 'missing_version', path: ['version'] }];
  if (!isSupportedVersion(format, input.version)) return [unsupportedVersion(input.version)];
  const names = Object.keys(format.collections);
  const issues: Array<InterchangeIssue> = [];
  for (const key of Object.keys(input))
    if (!['format', 'version', ...names].includes(key))
      issues.push({
        code: format.forbiddenKeys.includes(key) ? 'forbidden_key' : 'unknown_key',
        path: [key],
        params: { key }
      });
  for (const name of names)
    if (input[name] !== undefined && !Array.isArray(input[name]))
      issues.push({ code: 'invalid_type', path: [name], params: { expected: 'array' } });
  return issues;
}

/** The locales the project serves and the locales the format knows. */
function localeSets(options: ParseImportOptions): { served: ReadonlySet<string>; known: ReadonlySet<string> } {
  const supported = supportedLocaleCodes();
  const served = new Set(options.locales ?? supported);
  return { served, known: new Set([...served, ...supported]) };
}

/** A JSON item with its empty-string locale values removed, and those values as `<field>.<locale>` or `choices.<id>.label.<locale>`. A localized value or label left without locales is dropped. */
function withoutEmptyLocales(
  collection: InterchangeCollection,
  raw: unknown
): { value: unknown; empty: Array<string> } {
  if (!isPlainObject(raw)) return { value: raw, empty: [] };
  const empty: Array<string> = [];
  const value = mapLocalizedValues(collection, raw, (localized, path) => {
    const prefix =
      path[0] === 'choices'
        ? `choices.${String((raw.choices as Array<{ id?: unknown }>)[path[1] as number].id)}.label`
        : path[0];
    const kept = withoutEmpty(localized, (locale) => empty.push(`${prefix}.${locale}`));
    return Object.keys(kept).length ? kept : undefined;
  });
  return { value, empty };
}

/** A localized object without its empty-string values, each reported by its locale. */
function withoutEmpty(value: Record<string, unknown>, onEmpty: (locale: string) => void): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([locale, text]) => {
      if (text !== '') return true;
      onEmpty(locale);
      return false;
    })
  );
}

/**
 * A parsed item with only the locales the project serves: a value of another known locale is dropped and its locale added to `unserved`, of an unknown locale answered with `invalid_locale` at its path relative to the item. A localized value, label or record of `custom_data` keyed by locale left without locales is dropped.
 */
function servedLocalesOnly(
  collection: InterchangeCollection,
  item: AnyInterchangeItem,
  { served, known }: { served: ReadonlySet<string>; known: ReadonlySet<string> },
  unserved: Array<string>
): { item: AnyInterchangeItem; issues: Array<InterchangeIssue> } {
  const issues: Array<InterchangeIssue> = [];
  /** The served locales of one localized object at `path`, or `undefined` when none is left. */
  function servedOf(value: Record<string, unknown>, path: Array<string | number>): Record<string, unknown> | undefined {
    const kept: Record<string, unknown> = {};
    for (const [locale, text] of Object.entries(value)) {
      if (served.has(locale)) kept[locale] = text;
      else if (!known.has(locale)) issues.push({ code: 'invalid_locale', path: [...path, locale], params: { locale } });
      else if (!unserved.includes(locale)) unserved.push(locale);
    }
    return Object.keys(kept).length ? kept : undefined;
  }
  const result = mapCustomDataRecords(collection, mapLocalizedValues(collection, item, servedOf), servedOf);
  return { item: result, issues };
}

/** The issues with the path of their item put in front. */
function prefixed(issues: ReadonlyArray<InterchangeIssue>, name: string, position: number): Array<InterchangeIssue> {
  return issues.map((issue) => ({ ...issue, path: [name, position, ...issue.path] }));
}

/** A row read as an accepted entry, or the issues that leave it out, each with its row and column. */
function tableEntry(
  {
    name,
    collection,
    forbiddenKeys,
    pathSchema
  }: {
    name: string;
    collection: InterchangeCollection;
    forbiddenKeys: ReadonlyArray<string>;
    pathSchema: ReturnType<typeof importPathValueSchema>;
  },
  rowRead: TableRowRead,
  position: number
): ImportEntry | { issues: Array<InterchangeIssue> } {
  const { row, columns, empty } = rowRead;
  const issues: Array<InterchangeIssue> = [];
  const parsed = collection.patchSchema.safeParse(rowRead.item, { reportInput: true });
  if (!parsed.success)
    issues.push(
      ...prefixed(issuesFromZod(parsed.error.issues, forbiddenKeys), name, position).map((issue) =>
        withRowAndColumn(issue, rowRead)
      )
    );
  const paths: Array<ImportPathValue> = [];
  for (const value of rowRead.paths) {
    const checked = pathSchema.safeParse(value, { reportInput: true });
    if (checked.success) paths.push(checked.data);
    else
      issues.push(
        ...issuesFromZod(checked.error.issues, []).map((issue) => ({
          ...issue,
          path: [name, position],
          row,
          column: value.column
        }))
      );
  }
  if (issues.length || !parsed.success) return { issues };
  return { item: parsed.data as AnyInterchangeItem, source: { row, position, columns, empty }, paths };
}

/** An item issue with the row of its row read and the column of the longest key path a column of that row set. */
function withRowAndColumn(issue: InterchangeIssue, rowRead: Pick<TableRowRead, 'row' | 'columns'>): InterchangeIssue {
  const column = columnOfPath(issue.path.slice(2), (key) => rowRead.columns[key]);
  return column === undefined ? { ...issue, row: rowRead.row } : { ...issue, row: rowRead.row, column };
}

/**
 * The duplicate external ids and duplicate references across the accepted entries, each leaving its entry out. `rowOf` gives the row read of an entry of a table, whose row and columns the issue then carries.
 */
function refuseAcrossItems(
  format: InterchangeFormat,
  entries: Entries,
  rowOf: (name: string, position: number) => Partial<Pick<TableRowRead, 'row' | 'columns'>>
): Array<InterchangeIssue> {
  const issues = crossItemIssues(
    format,
    Object.fromEntries(
      Object.entries(entries).map(([name, list]) => [
        name,
        list.map((entry) => entry?.item as AnyInterchangeItem | undefined)
      ])
    )
  );
  return issues.map((issue) => {
    const [name, position] = issue.path as [string, number];
    entries[name][position] = undefined;
    const { row, columns } = rowOf(name, position);
    return row === undefined || columns === undefined ? issue : withRowAndColumn(issue, { row, columns });
  });
}

/** A `scientificId` notice for an external id in scientific notation, with the row and column of a table row. */
function scientificIdNotice(
  externalId: unknown,
  rowRead?: Pick<TableRowRead, 'row' | 'columns'>
): ImportNotice | undefined {
  if (typeof externalId !== 'string' || !SCIENTIFIC_ID_PATTERN.test(externalId)) return undefined;
  const column = rowRead?.columns.external_id ?? 'external_id';
  return rowRead
    ? { code: 'scientificId', row: rowRead.row, column, params: { external_id: externalId } }
    : { code: 'scientificId', column, params: { external_id: externalId } };
}

/** The patch of the accepted entries, in file order. */
function patchOf<TCollections extends InterchangeCollections>(
  format: InterchangeFormat<TCollections>,
  entries: Entries,
  notices: Array<ImportNotice>
): ImportPatch<TCollections> {
  return {
    format_version: format.version,
    ...Object.fromEntries(
      collectionsOf(format).map(([name, { key }]) => [key, entries[name].filter((entry) => entry !== undefined)])
    ),
    notices
  } as ImportPatch<TCollections>;
}

/** An empty list for each collection of a format. */
function emptyByCollection<TValue>(format: InterchangeFormat): Record<string, Array<TValue>> {
  return Object.fromEntries(Object.keys(format.collections).map((name) => [name, []]));
}
