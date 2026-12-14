import { parseQuestionInterchange } from './parseQuestionInterchange';
import { QUESTION_INTERCHANGE_FORMAT } from './questionInterchange.schema';
import { staticSettings } from '../../settings/staticSettings';
import { isPlainObject } from '../utils/isPlainObject';
import type { ParseQuestionInterchangeOptions, QuestionInterchangeParseResult } from './parseQuestionInterchange';
import type { QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';

/**
 * The table form of the question interchange format, which CSV and spreadsheet files share: one header row, then one row per item, category rows before question rows, told apart by the `kind` column.
 *
 * Columns: the leading fixed columns, then one column `<field>.<locale>` per localized field and locale, then the trailing fixed columns. Cells: an empty cell is an absent key; every value that is not a scalar is one JSON cell; a boolean is `true` or `false` in any letter case; a sort order is a finite decimal number, with an optional fraction and exponent (`0.5`, `.5`, `1e-7`); the format version is a whole number `-?\d+` only; ids and external ids stay text. Only the non-empty `format_version` cells carry the version, and they must agree. A table read back goes through the same strict parse as a JSON document, each issue carrying its 1-based data row and the header text of its column. The round trip is lossless on canonical documents; JSON stays the only lossless form of input that is not canonical.
 */

/** The value of the `kind` cell of a row. */
export type QuestionTableKind = 'category' | 'question';

/** The fixed columns before the localized ones. */
export const QUESTION_TABLE_LEADING_COLUMNS = [
  'format_version',
  'kind',
  'external_id',
  'category',
  'type',
  'category_type',
  'draft',
  'sort_order'
] as const;

/** The fixed columns after the localized ones. */
export const QUESTION_TABLE_TRAILING_COLUMNS = [
  'choices',
  'custom_data',
  'settings',
  'color',
  'elections',
  'constituencies',
  'election_rounds',
  'entity_type',
  'allow_open',
  'required',
  'subtype'
] as const;

/** Every fixed column, leading then trailing. */
export const QUESTION_TABLE_FIXED_COLUMNS = /* @__PURE__ */ fixedColumns();

/** The leading then the trailing fixed columns, built in a function so a bundle that does not use them leaves them out. */
function fixedColumns() {
  return [...QUESTION_TABLE_LEADING_COLUMNS, ...QUESTION_TABLE_TRAILING_COLUMNS] as const;
}

/** A fixed column. */
export type QuestionTableFixedColumn = (typeof QUESTION_TABLE_FIXED_COLUMNS)[number];

/** The localized fields, each with one column per locale. */
export const QUESTION_TABLE_LOCALIZED_FIELDS = ['name', 'short_name', 'info'] as const;

/** A localized field. */
type LocalizedField = (typeof QUESTION_TABLE_LOCALIZED_FIELDS)[number];

/** The columns that must be in a header. */
const REQUIRED_COLUMNS = ['format_version', 'kind', 'external_id'] as const;

/** How a cell is read and written. */
type Codec = 'text' | 'boolean' | 'number' | 'json';

const BOTH: ReadonlyArray<QuestionTableKind> = ['category', 'question'];
const CATEGORY: ReadonlyArray<QuestionTableKind> = ['category'];
const QUESTION: ReadonlyArray<QuestionTableKind> = ['question'];

/** The codec of each item column and the kinds of row it applies to. `format_version` and `kind` are read apart. */
const ITEM_COLUMNS: Record<
  Exclude<QuestionTableFixedColumn, 'format_version' | 'kind'>,
  { codec: Codec; kinds: ReadonlyArray<QuestionTableKind> }
> = {
  external_id: { codec: 'text', kinds: BOTH },
  category: { codec: 'text', kinds: QUESTION },
  type: { codec: 'text', kinds: QUESTION },
  category_type: { codec: 'text', kinds: CATEGORY },
  draft: { codec: 'boolean', kinds: BOTH },
  sort_order: { codec: 'number', kinds: BOTH },
  choices: { codec: 'json', kinds: QUESTION },
  custom_data: { codec: 'json', kinds: BOTH },
  settings: { codec: 'json', kinds: QUESTION },
  color: { codec: 'json', kinds: BOTH },
  elections: { codec: 'json', kinds: BOTH },
  constituencies: { codec: 'json', kinds: BOTH },
  election_rounds: { codec: 'json', kinds: BOTH },
  entity_type: { codec: 'json', kinds: BOTH },
  allow_open: { codec: 'boolean', kinds: QUESTION },
  required: { codec: 'boolean', kinds: QUESTION },
  subtype: { codec: 'text', kinds: BOTH }
};

/** An item column. */
type ItemColumn = keyof typeof ITEM_COLUMNS;

/** Whether a header text names an item column. */
function isItemColumn(text: string): text is ItemColumn {
  return Object.hasOwn(ITEM_COLUMNS, text);
}

/** The leading columns that hold item keys. */
const LEADING_ITEM_COLUMNS = /* @__PURE__ */ QUESTION_TABLE_LEADING_COLUMNS.flatMap((column) =>
  isItemColumn(column) ? [column] : []
);

/** The options of the table functions. */
export type QuestionTableOptions = {
  /**
   * The locales of the localized columns, in order. On flatten, the document's other locales, if any, follow them, so nothing is dropped; by default the document's locales in the order of `staticSettings.supportedLocales`, then alphabetically. On unflatten, the locales a column and a value may name, by default the codes of `staticSettings.supportedLocales`.
   */
  locales?: ReadonlyArray<string>;
};

const INTEGER_PATTERN = /^-?\d+$/;
const NUMBER_PATTERN = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const BOOLEAN_PATTERN = /^(true|false)$/i;
const LOCALIZED_COLUMN_PATTERN = /^(name|short_name|info)\.(.+)$/;

/**
 * Flatten a question interchange document into the table form.
 * @param doc - A canonical document, as `parseQuestionInterchange` returns it.
 * @param options - The locales of the localized columns.
 * @returns The header row, then one row per category, then one per question.
 */
export function flattenQuestionTable(
  doc: QuestionInterchange,
  options: QuestionTableOptions = {}
): Array<Array<string>> {
  const items: Array<{ kind: QuestionTableKind; item: Record<string, unknown> }> = [
    ...doc.question_categories.map((item) => ({ kind: 'category' as const, item })),
    ...doc.questions.map((item) => ({ kind: 'question' as const, item }))
  ];
  const locales = flattenLocales(
    items.map(({ item }) => item),
    options.locales
  );
  const localizedColumns = QUESTION_TABLE_LOCALIZED_FIELDS.flatMap((field) =>
    locales.map((locale) => ({ field, locale }))
  );
  const header = [
    ...QUESTION_TABLE_LEADING_COLUMNS,
    ...localizedColumns.map(({ field, locale }) => `${field}.${locale}`),
    ...QUESTION_TABLE_TRAILING_COLUMNS
  ];
  const version = String(doc.version);
  const rows = items.map(({ kind, item }) => [
    version,
    kind,
    ...LEADING_ITEM_COLUMNS.map((column) => encodeCell(item[column], ITEM_COLUMNS[column].codec)),
    ...localizedColumns.map(({ field, locale }) => localizedText(item[field], locale)),
    ...QUESTION_TABLE_TRAILING_COLUMNS.map((column) => encodeCell(item[column], ITEM_COLUMNS[column].codec))
  ]);
  return [header, ...rows];
}

/** The locales of the localized columns of a flatten. */
function flattenLocales(
  items: ReadonlyArray<Record<string, unknown>>,
  given: ReadonlyArray<string> | undefined
): Array<string> {
  const present = new Set<string>();
  for (const item of items)
    for (const field of QUESTION_TABLE_LOCALIZED_FIELDS) {
      const value = item[field];
      if (isPlainObject(value)) for (const locale of Object.keys(value)) present.add(locale);
    }
  const order = given ?? staticSettings.supportedLocales.map(({ code }) => code);
  const rest = [...present].filter((locale) => !order.includes(locale)).sort();
  const leading = given ? [...given] : order.filter((locale) => present.has(locale));
  return [...leading, ...rest];
}

/** The text of one locale of a localized value, or an empty cell. */
function localizedText(value: unknown, locale: string): string {
  if (!isPlainObject(value)) return '';
  const text = value[locale];
  return typeof text === 'string' ? text : '';
}

/** The cell of a value. */
function encodeCell(value: unknown, codec: Codec): string {
  if (value === undefined) return '';
  if (codec === 'json') return JSON.stringify(value);
  return String(value);
}

/** A decoded cell, or the code that refuses it. */
type Decoded = { value: unknown } | { code: 'invalid_json_cell' | 'invalid_boolean' | 'invalid_number' };

/** The value of a non-empty cell. */
function decodeCell(cell: string, codec: Codec): Decoded {
  switch (codec) {
    case 'text':
      return { value: cell };
    case 'boolean':
      return BOOLEAN_PATTERN.test(cell) ? { value: cell.toLowerCase() === 'true' } : { code: 'invalid_boolean' };
    case 'number': {
      const value = Number(cell);
      return NUMBER_PATTERN.test(cell) && Number.isFinite(value) ? { value } : { code: 'invalid_number' };
    }
    case 'json':
      try {
        return { value: JSON.parse(cell) as unknown };
      } catch {
        return { code: 'invalid_json_cell' };
      }
  }
}

/** A column of a read header. */
type HeaderColumn =
  | { kind: 'version' }
  | { kind: 'kind' }
  | { kind: 'item'; column: ItemColumn }
  | { kind: 'localized'; field: LocalizedField; locale: string };

/** Where an item of the unflattened document came from. */
type ItemSource = { row: number; columns: ReadonlyMap<string, string> };

/**
 * Read the table form back into a question interchange document, through the same strict parse as a JSON document.
 *
 * The header is checked first: `missing_column` for a required column it lacks, `unknown_column`, `duplicate_column`, and `invalid_locale` for a localized column of a locale outside `options.locales`. Then every row: an all-empty row is skipped, a row of another length answers `ragged_row`, another kind `unknown_kind`, a filled cell of a column that does not apply to the row's kind `cell_not_allowed_for_kind`, and a cell its column cannot read `invalid_json_cell`, `invalid_boolean` or `invalid_number`. The version comes from the non-empty `format_version` cells: a cell that is not a whole number answers `invalid_integer`, none answers `missing_version`, several values `mixed_versions`. Every issue of a row carries its 1-based data row and, where a column caused it, the header text of that column.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The locales a column and a value may name.
 * @returns The canonical document, or the issues that refuse it.
 */
export function unflattenQuestionTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: QuestionTableOptions = {}
): QuestionInterchangeParseResult {
  const locales = options.locales ?? staticSettings.supportedLocales.map(({ code }) => code);
  const [headerRow = [], ...dataRows] = rows;
  const header = readHeader(headerRow, locales);
  if (!header.success) return { success: false, issues: header.issues };

  const issues: Array<InterchangeIssue> = [];
  const versions = new Map<number, number>();
  const categories: Array<Record<string, unknown>> = [];
  const questions: Array<Record<string, unknown>> = [];
  const sources: Record<QuestionTableKind, Array<ItemSource>> = { category: [], question: [] };

  dataRows.forEach((cells, index) => {
    const row = index + 1;
    if (cells.every((cell) => cell === '')) return;
    if (cells.length !== headerRow.length) {
      issues.push({
        code: 'ragged_row',
        path: [],
        row,
        params: { expected: headerRow.length, actual: cells.length }
      });
      return;
    }
    const kindCell = cells[header.kindIndex];
    if (kindCell !== 'category' && kindCell !== 'question') {
      issues.push({ code: 'unknown_kind', path: [], row, column: 'kind', params: { kind: kindCell } });
      return;
    }
    const decoded = decodeRow(cells, header.columns, headerRow, kindCell, row);
    issues.push(...decoded.issues);
    if (decoded.version !== undefined) versions.set(decoded.version, versions.get(decoded.version) ?? row);
    (kindCell === 'category' ? categories : questions).push(decoded.item);
    sources[kindCell].push({ row, columns: decoded.columns });
  });

  if (versions.size === 0) issues.push({ code: 'missing_version', path: ['version'], column: 'format_version' });
  else if (versions.size > 1)
    issues.push({
      code: 'mixed_versions',
      path: ['version'],
      row: [...versions.values()][1],
      column: 'format_version',
      params: { versions: [...versions.keys()].join(',') }
    });
  if (issues.length) return { success: false, issues };

  const parseOptions: ParseQuestionInterchangeOptions = { locales };
  const result = parseQuestionInterchange(
    {
      format: QUESTION_INTERCHANGE_FORMAT,
      version: [...versions.keys()][0],
      question_categories: categories,
      questions
    },
    parseOptions
  );
  if (result.success) return result;
  return { success: false, issues: result.issues.map((issue) => withRowAndColumn(issue, sources)) };
}

/** The checked header: what each column holds and where `kind` is, or the issues that refuse it. */
function readHeader(
  headerRow: ReadonlyArray<string>,
  locales: ReadonlyArray<string>
):
  | { success: true; columns: Array<HeaderColumn>; kindIndex: number }
  | { success: false; issues: Array<InterchangeIssue> } {
  const issues: Array<InterchangeIssue> = [];
  const seen = new Set<string>();
  const columns: Array<HeaderColumn> = [];
  for (const text of headerRow) {
    if (seen.has(text)) issues.push({ code: 'duplicate_column', path: [], column: text });
    seen.add(text);
    const column = headerColumn(text);
    if (!column) {
      issues.push({ code: 'unknown_column', path: [], column: text });
      continue;
    }
    if (column.kind === 'localized' && !locales.includes(column.locale))
      issues.push({ code: 'invalid_locale', path: [], column: text, params: { locale: column.locale } });
    columns.push(column);
  }
  for (const required of REQUIRED_COLUMNS)
    if (!seen.has(required)) issues.push({ code: 'missing_column', path: [], column: required });
  if (issues.length) return { success: false, issues };
  return { success: true, columns, kindIndex: headerRow.indexOf('kind') };
}

/** What a header text names, or `undefined` for a column the table does not know. */
function headerColumn(text: string): HeaderColumn | undefined {
  if (text === 'format_version') return { kind: 'version' };
  if (text === 'kind') return { kind: 'kind' };
  if (isItemColumn(text)) return { kind: 'item', column: text };
  const match = LOCALIZED_COLUMN_PATTERN.exec(text);
  if (match) return { kind: 'localized', field: match[1] as LocalizedField, locale: match[2] };
  return undefined;
}

/** One data row read into an item, with its version, its issues and the column of each key it set. */
function decodeRow(
  cells: ReadonlyArray<string>,
  columns: ReadonlyArray<HeaderColumn>,
  headerRow: ReadonlyArray<string>,
  kind: QuestionTableKind,
  row: number
): {
  item: Record<string, unknown>;
  version: number | undefined;
  issues: Array<InterchangeIssue>;
  columns: Map<string, string>;
} {
  const item: Record<string, unknown> = {};
  const keyColumns = new Map<string, string>();
  const issues: Array<InterchangeIssue> = [];
  let version: number | undefined;
  columns.forEach((column, index) => {
    const cell = cells[index];
    const text = headerRow[index];
    if (cell === '' || column.kind === 'kind') return;
    if (column.kind === 'version') {
      if (INTEGER_PATTERN.test(cell)) version = parseInt(cell, 10);
      else issues.push({ code: 'invalid_integer', path: ['version'], row, column: text });
      return;
    }
    if (column.kind === 'localized') {
      const value = (item[column.field] ??= {}) as Record<string, string>;
      value[column.locale] = cell;
      keyColumns.set(`${column.field}.${column.locale}`, text);
      return;
    }
    const { codec, kinds } = ITEM_COLUMNS[column.column];
    if (!kinds.includes(kind)) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
      return;
    }
    const decoded = decodeCell(cell, codec);
    if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
    else {
      item[column.column] = decoded.value;
      keyColumns.set(column.column, text);
    }
  });
  return { item, version, issues, columns: keyColumns };
}

/** A parse issue with the data row of its item and the column of its key. */
function withRowAndColumn(
  issue: InterchangeIssue,
  sources: Record<QuestionTableKind, ReadonlyArray<ItemSource>>
): InterchangeIssue {
  const [collection, index, key, next] = issue.path;
  if (collection === 'version') return { ...issue, column: 'format_version' };
  const kind = collection === 'question_categories' ? 'category' : collection === 'questions' ? 'question' : undefined;
  const source = kind && typeof index === 'number' ? sources[kind][index] : undefined;
  if (!source) return issue;
  const column =
    typeof key === 'string'
      ? (source.columns.get(typeof next === 'string' ? `${key}.${next}` : key) ?? source.columns.get(key) ?? key)
      : undefined;
  return column ? { ...issue, row: source.row, column } : { ...issue, row: source.row };
}
