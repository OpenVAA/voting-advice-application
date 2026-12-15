import { crossItemIssues } from './parseQuestionInterchange';
import {
  CategoryPatchSchema,
  PathValueSchema,
  QuestionImportNoticeSchema,
  QuestionPatchSchema
} from './questionImportPatch.schema';
import {
  INTERCHANGE_FORBIDDEN_KEYS,
  QUESTION_INTERCHANGE_FORMAT,
  SUPPORTED_QUESTION_INTERCHANGE_VERSIONS
} from './questionInterchange.schema';
import { issuesFromZod } from './questionInterchangeErrors';
import { readQuestionTableRows } from './questionInterchangeTable';
import { staticSettings } from '../../settings/staticSettings';
import { isPlainObject } from '../utils/isPlainObject';
import type { CsvDelimiter } from '../../utils/csv';
import type {
  CategoryPatch,
  ImportPathValue,
  ImportSource,
  QuestionImportNotice,
  QuestionImportPatch,
  QuestionPatch
} from './questionImportPatch.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';
import type { QuestionTableRowRead } from './questionInterchangeTable';

/**
 * The patch reading of the Admin import: a JSON or table file read into one {@link QuestionImportPatch}, whose items say only what the file gives, each with where it came from. Problems of the document as a whole refuse the file; problems of one item come back beside the accepted items, which the preview shows in its Errors section. The merge with the stored rows and the full schema run of the merged items happen when the import is planned.
 */

/** The answer of an import parse: the patch with the issues of the items it leaves out, or the issues that refuse the file. */
export type QuestionImportParseResult =
  | { success: true; patch: QuestionImportPatch; issues: Array<InterchangeIssue> }
  | { success: false; issues: Array<InterchangeIssue> };

/** The options of an import parse. */
export type ParseQuestionImportOptions = {
  /** The locales the project serves. A value of another supported locale is dropped with an `unservedLocales` notice, of an unknown one refused with `invalid_locale`. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
  /** The delimiter a CSV file was read with, as `readCsv` answers it; a table parse only. */
  delimiter?: CsvDelimiter;
};

/** A document collection, as a file and an issue path name it. */
type Collection = 'question_categories' | 'questions';

/** One accepted item of either collection. */
type Entry = { item: CategoryPatch | QuestionPatch; source: ImportSource; paths: Array<ImportPathValue> };

/** The accepted items of a file by collection, indexed by their position; a refused item leaves a hole. */
type Entries = Record<Collection, Array<Entry | undefined>>;

/** The keys of a JSON import's top level. */
const ENVELOPE_KEYS: ReadonlyArray<string> = ['format', 'version', 'question_categories', 'questions'];

/** The collections, with the patch schema of their items. */
const COLLECTIONS = [
  ['question_categories', CategoryPatchSchema],
  ['questions', QuestionPatchSchema]
] as const;

/** The localized keys of an item. */
const LOCALIZED_KEYS = ['name', 'short_name', 'info'] as const;

/** An external id a spreadsheet has turned into scientific notation, such as `1.23E+15`. */
const SCIENTIFIC_ID_PATTERN = /^\d(\.\d+)?E\+\d+$/i;

/**
 * Read a JSON import file into a patch.
 *
 * The envelope is checked first, each finding refusing the file: a value that is not an object answers `not_an_object`, another `format` `unsupported_format`, a missing `version` `missing_version` and an unsupported one `unsupported_version`, each as the only issue; then a top-level key other than the format's four answers `forbidden_key` or `unknown_key`, and a collection that is present but not a list `invalid_type`. A missing collection is empty. Each item is then read with its patch schema, after its empty-string locale values have moved to `source.empty`; a value of a supported locale outside `options.locales` is dropped with one `unservedLocales` notice, of an unknown locale refused with `invalid_locale`. Duplicate external ids and duplicate references are refused across the accepted items. An external id in scientific notation answers a `scientificId` notice. Every item issue carries its JSON path.
 * @param input - The file's content, e.g. the result of `JSON.parse`.
 * @param options - The locales the project serves.
 * @returns The patch and the issues of the items it leaves out, or the issues that refuse the file.
 */
export function parseQuestionImportJson(
  input: unknown,
  options: ParseQuestionImportOptions = {}
): QuestionImportParseResult {
  const refusal = envelopeIssues(input);
  if (refusal.length || !isPlainObject(input)) return { success: false, issues: refusal };

  const locales = localeSets(options);
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<QuestionImportNotice> = [];
  const unserved: Array<string> = [];
  const entries: Entries = { question_categories: [], questions: [] };
  for (const [collection, schema] of COLLECTIONS) {
    const items = (input[collection] ?? []) as Array<unknown>;
    items.forEach((raw, position) => {
      const externalId = isPlainObject(raw) ? raw.external_id : undefined;
      const notice = scientificIdNotice(externalId);
      if (notice) notices.push(notice);
      const { value, empty } = withoutEmptyLocales(raw);
      const parsed = schema.safeParse(value, { reportInput: true });
      if (!parsed.success) {
        issues.push(...prefixed(issuesFromZod(parsed.error.issues, INTERCHANGE_FORBIDDEN_KEYS), collection, position));
        return;
      }
      const served = servedLocalesOnly(parsed.data, locales, unserved);
      if (served.issues.length) {
        issues.push(...prefixed(served.issues, collection, position));
        return;
      }
      entries[collection][position] = { item: served.item, source: { position, columns: {}, empty }, paths: [] };
    });
  }
  issues.push(...refuseAcrossItems(entries, () => ({})));
  if (unserved.length) notices.unshift({ code: 'unservedLocales', params: { languages: unserved } });
  return { success: true, patch: patchOf(entries, notices), issues };
}

/**
 * Read a table import file, its header row then its data rows, into a patch.
 *
 * The table is read with `readQuestionTableRows` in patch mode. Its header issues, `missing_version`, `mixed_versions` and an unsupported version refuse the file; the issues of a row come back beside the accepted rows. Each row is then read with the patch schema of its kind, and each of its dotted values checked; duplicate external ids and duplicate references are refused across the accepted rows. An item's `source` carries its 1-based row, its position among the file's rows of its kind, the column of each key it set and its present-but-empty cells as the table read lists them. The table's notices are carried, with a `scientificId` notice for an external id in scientific notation. Every item issue carries its row and the header text of the column that caused it.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The locales the project serves and the file's delimiter.
 * @returns The patch and the issues of the rows it leaves out, or the issues that refuse the file.
 */
export function parseQuestionImportTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: ParseQuestionImportOptions = {}
): QuestionImportParseResult {
  const read = readQuestionTableRows(rows, {
    mode: 'patch',
    locales: options.locales,
    delimiter: options.delimiter,
    rowIssues: 'report'
  });
  if (!read.success) return read;
  if (!(SUPPORTED_QUESTION_INTERCHANGE_VERSIONS as ReadonlyArray<number>).includes(read.version))
    return {
      success: false,
      issues: [
        {
          code: 'unsupported_version',
          path: ['version'],
          column: 'format_version',
          params: { version: String(read.version) }
        }
      ]
    };

  const issues = [...read.issues];
  const refusedRows = new Set(read.issues.flatMap(({ row }) => (row === undefined ? [] : [row])));
  const notices: Array<QuestionImportNotice> = read.notices.map((notice) => QuestionImportNoticeSchema.parse(notice));
  const entries: Entries = { question_categories: [], questions: [] };
  const reads: Record<Collection, Array<QuestionTableRowRead>> = { question_categories: [], questions: [] };
  for (const rowRead of read.rows) {
    const collection: Collection = rowRead.kind === 'category' ? 'question_categories' : 'questions';
    const position = reads[collection].push(rowRead) - 1;
    const notice = scientificIdNotice(rowRead.item.external_id, rowRead);
    if (notice) notices.push(notice);
    if (refusedRows.has(rowRead.row)) continue;
    const entry = tableEntry(rowRead, collection, position);
    if ('issues' in entry) issues.push(...entry.issues);
    else entries[collection][position] = entry;
  }
  issues.push(...refuseAcrossItems(entries, (collection, position) => reads[collection][position]));
  return { success: true, patch: patchOf(entries, notices), issues };
}

/** The issues of a JSON import's envelope, empty when the file can be read item by item. */
function envelopeIssues(input: unknown): Array<InterchangeIssue> {
  if (!isPlainObject(input)) return [{ code: 'not_an_object', path: [] }];
  if (input.format !== QUESTION_INTERCHANGE_FORMAT) return [{ code: 'unsupported_format', path: ['format'] }];
  if (!Object.hasOwn(input, 'version')) return [{ code: 'missing_version', path: ['version'] }];
  const { version } = input;
  if (
    typeof version !== 'number' ||
    !(SUPPORTED_QUESTION_INTERCHANGE_VERSIONS as ReadonlyArray<number>).includes(version)
  )
    return [{ code: 'unsupported_version', path: ['version'], params: { version: String(version) } }];
  const issues: Array<InterchangeIssue> = [];
  for (const key of Object.keys(input))
    if (!ENVELOPE_KEYS.includes(key))
      issues.push({
        code: (INTERCHANGE_FORBIDDEN_KEYS as ReadonlyArray<string>).includes(key) ? 'forbidden_key' : 'unknown_key',
        path: [key],
        params: { key }
      });
  for (const [collection] of COLLECTIONS)
    if (input[collection] !== undefined && !Array.isArray(input[collection]))
      issues.push({ code: 'invalid_type', path: [collection], params: { expected: 'array' } });
  return issues;
}

/** The locales the project serves and the locales the format knows. */
function localeSets(options: ParseQuestionImportOptions): { served: ReadonlySet<string>; known: ReadonlySet<string> } {
  const supported = staticSettings.supportedLocales.map(({ code }) => code);
  const served = new Set(options.locales ?? supported);
  return { served, known: new Set([...served, ...supported]) };
}

/** A JSON item with its empty-string locale values removed, and those values as `<field>.<locale>` or `choices.<id>.label.<locale>`. */
function withoutEmptyLocales(raw: unknown): { value: unknown; empty: Array<string> } {
  if (!isPlainObject(raw)) return { value: raw, empty: [] };
  const value: Record<string, unknown> = { ...raw };
  const empty: Array<string> = [];
  for (const key of LOCALIZED_KEYS) {
    const localized = value[key];
    if (!isPlainObject(localized)) continue;
    const kept = withoutEmpty(localized, (locale) => empty.push(`${key}.${locale}`));
    if (Object.keys(kept).length) value[key] = kept;
    else delete value[key];
  }
  if (Array.isArray(value.choices))
    value.choices = value.choices.map((choice: unknown) => {
      if (!isPlainObject(choice) || !isPlainObject(choice.label)) return choice;
      const copy: Record<string, unknown> = { ...choice };
      const kept = withoutEmpty(choice.label, (locale) => empty.push(`choices.${String(choice.id)}.label.${locale}`));
      if (Object.keys(kept).length) copy.label = kept;
      else delete copy.label;
      return copy;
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
 * A parsed item with only the locales the project serves: a value of another known locale is dropped and its locale added to `unserved`, of an unknown locale answered with `invalid_locale` at its path relative to the item. A localized value or label left without locales is dropped.
 */
function servedLocalesOnly<TItem extends CategoryPatch | QuestionPatch>(
  item: TItem,
  { served, known }: { served: ReadonlySet<string>; known: ReadonlySet<string> },
  unserved: Array<string>
): { item: TItem; issues: Array<InterchangeIssue> } {
  const issues: Array<InterchangeIssue> = [];
  /** The served locales of one localized object at `path`. */
  function servedOf(value: Record<string, string>, path: Array<string | number>): Record<string, string> {
    const kept: Record<string, string> = {};
    for (const [locale, text] of Object.entries(value)) {
      if (served.has(locale)) kept[locale] = text;
      else if (!known.has(locale)) issues.push({ code: 'invalid_locale', path: [...path, locale], params: { locale } });
      else if (!unserved.includes(locale)) unserved.push(locale);
    }
    return kept;
  }
  const result: Record<string, unknown> = { ...item };
  for (const key of LOCALIZED_KEYS) {
    const value = item[key];
    if (!isPlainObject(value)) continue;
    const kept = servedOf(value as Record<string, string>, [key]);
    if (Object.keys(kept).length) result[key] = kept;
    else delete result[key];
  }
  if ('choices' in item && Array.isArray(item.choices))
    result.choices = item.choices.map((choice, index) => {
      if (!isPlainObject(choice.label)) return choice;
      const kept = servedOf(choice.label, ['choices', index, 'label']);
      if (Object.keys(kept).length) return { ...choice, label: kept };
      const copy = { ...choice };
      delete copy.label;
      return copy;
    });
  return { item: result as TItem, issues };
}

/** The issues with the path of their item put in front. */
function prefixed(
  issues: ReadonlyArray<InterchangeIssue>,
  collection: Collection,
  position: number
): Array<InterchangeIssue> {
  return issues.map((issue) => ({ ...issue, path: [collection, position, ...issue.path] }));
}

/** A row read as an accepted entry, or the issues that leave it out, each with its row and column. */
function tableEntry(
  rowRead: QuestionTableRowRead,
  collection: Collection,
  position: number
): Entry | { issues: Array<InterchangeIssue> } {
  const { row, columns, empty } = rowRead;
  const schema = collection === 'question_categories' ? CategoryPatchSchema : QuestionPatchSchema;
  const issues: Array<InterchangeIssue> = [];
  const parsed = schema.safeParse(rowRead.item, { reportInput: true });
  if (!parsed.success)
    issues.push(
      ...prefixed(issuesFromZod(parsed.error.issues, INTERCHANGE_FORBIDDEN_KEYS), collection, position).map((issue) =>
        withRowAndColumn(issue, rowRead)
      )
    );
  const paths: Array<ImportPathValue> = [];
  for (const value of rowRead.paths) {
    const checked = PathValueSchema.safeParse(value, { reportInput: true });
    if (checked.success) paths.push(checked.data);
    else
      issues.push(
        ...issuesFromZod(checked.error.issues, []).map((issue) => ({
          ...issue,
          path: [collection, position],
          row,
          column: value.column
        }))
      );
  }
  if (issues.length || !parsed.success) return { issues };
  return { item: parsed.data, source: { row, position, columns, empty }, paths };
}

/** An item issue with the row of its row read and the column of the longest key path a column of that row set. */
function withRowAndColumn(
  issue: InterchangeIssue,
  rowRead: Pick<QuestionTableRowRead, 'row' | 'columns'>
): InterchangeIssue {
  const rest = issue.path.slice(2);
  let column: string | undefined;
  for (let length = rest.length; length > 0 && column === undefined; length--)
    column = rowRead.columns[rest.slice(0, length).join('.')];
  if (column === undefined && typeof rest[0] === 'string') column = rest[0];
  return column === undefined ? { ...issue, row: rowRead.row } : { ...issue, row: rowRead.row, column };
}

/**
 * The duplicate external ids and duplicate references across the accepted entries, each leaving its entry out. `rowOf` gives the row read of an entry of a table, whose row and columns the issue then carries.
 */
function refuseAcrossItems(
  entries: Entries,
  rowOf: (collection: Collection, position: number) => Partial<Pick<QuestionTableRowRead, 'row' | 'columns'>>
): Array<InterchangeIssue> {
  const issues = crossItemIssues({
    question_categories: entries.question_categories.map((entry) => entry?.item as { external_id: string } | undefined),
    questions: entries.questions.map((entry) => entry?.item as { external_id: string } | undefined)
  });
  return issues.map((issue) => {
    const [collection, position] = issue.path as [Collection, number];
    entries[collection][position] = undefined;
    const { row, columns } = rowOf(collection, position);
    return row === undefined || columns === undefined ? issue : withRowAndColumn(issue, { row, columns });
  });
}

/** A `scientificId` notice for an external id in scientific notation, with the row and column of a table row. */
function scientificIdNotice(
  externalId: unknown,
  rowRead?: Pick<QuestionTableRowRead, 'row' | 'columns'>
): QuestionImportNotice | undefined {
  if (typeof externalId !== 'string' || !SCIENTIFIC_ID_PATTERN.test(externalId)) return undefined;
  const column = rowRead?.columns.external_id ?? 'external_id';
  return rowRead
    ? { code: 'scientificId', row: rowRead.row, column, params: { external_id: externalId } }
    : { code: 'scientificId', column, params: { external_id: externalId } };
}

/** The patch of the accepted entries, in file order. */
function patchOf(entries: Entries, notices: Array<QuestionImportNotice>): QuestionImportPatch {
  return {
    version: 1,
    categories: accepted<CategoryPatch>(entries.question_categories),
    questions: accepted<QuestionPatch>(entries.questions),
    notices
  };
}

/** The entries of a collection that were accepted, as the items of one kind. */
function accepted<TItem>(list: ReadonlyArray<Entry | undefined>): Array<Entry & { item: TItem }> {
  return list.filter((entry): entry is Entry => entry !== undefined) as Array<Entry & { item: TItem }>;
}
