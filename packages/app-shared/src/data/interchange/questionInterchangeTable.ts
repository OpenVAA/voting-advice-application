import { parseQuestionInterchange } from './parseQuestionInterchange';
import { QUESTION_INTERCHANGE_FORMAT } from './questionInterchange.schema';
import {
  isClearToken,
  isNearClearToken,
  neutraliseCell,
  QUESTION_INTERCHANGE_CLEAR_TOKEN,
  restoreCell
} from './questionInterchangeClear';
import { staticSettings } from '../../settings/staticSettings';
import { isPlainObject } from '../utils/isPlainObject';
import type { CsvDelimiter } from '../../utils/csv';
import type { ParseQuestionInterchangeOptions } from './parseQuestionInterchange';
import type { QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';

/**
 * The table form of the question interchange format, which CSV and spreadsheet files share: one header row, then one row per item, category rows before question rows, told apart by the `kind` column.
 *
 * Columns: the leading fixed columns, then one column `<field>.<locale>` per localized field and locale, then the trailing fixed columns. Cells: an empty cell is an absent key; every value that is not a scalar is one JSON cell; a boolean is `true` or `false` in any letter case; a sort order is a finite decimal number, with an optional fraction and exponent (`0.5`, `.5`, `1e-7`), or with a decimal comma (`2,5`) in a `;`-delimited file; the format version is a whole number `-?\d+` only; ids and external ids stay text. Only the non-empty `format_version` cells carry the version, and they must agree. A table read back goes through the same strict parse as a JSON document, each issue carrying its 1-based data row and the header text of its column. The round trip is lossless on canonical documents; JSON stays the only lossless form of input that is not canonical.
 *
 * Text and localized cells are written through `neutraliseCell` and read through `restoreCell`, so a spreadsheet program never runs a stored text as a formula and the round trip stays exact. A cell holding exactly the clear token `#CLEAR`, unescaped, is a clear in patch mode and `clear_not_allowed` in document mode; an escaped `'#CLEAR` is the text `#CLEAR` in both.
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
  /**
   * How a table is read. `document` (the default) reads a whole document, as dev-seed and a backup load it: the clear token is refused with `clear_not_allowed` and a column of a locale outside `locales` with `invalid_locale`. `patch` reads an import into stored questions: an empty cell or an absent column means unchanged, a cell holding exactly the clear token is read as the token, a near miss of it is `near_clear_token`, and a column of a supported locale outside `locales` is dropped with an `unservedLocales` notice. Flatten ignores it.
   */
  mode?: 'document' | 'patch';
  /**
   * The delimiter the file was read with, as `readCsv` answers it. A number cell with a decimal comma (`2,5`) is read only when it is `;`, with a `decimalComma` notice. Flatten ignores it.
   */
  delimiter?: CsvDelimiter;
};

/**
 * Something a table read notes without refusing it.
 * - `decimalComma`: a number cell written with a decimal comma, read as a number; `params.value` is the cell and `params.number` the number.
 * - `unservedLocales`: localized columns of locales the project does not serve, whose cells were dropped; file-level, `params.languages` lists the locales in header order.
 */
export type QuestionTableNotice = {
  code: 'decimalComma' | 'unservedLocales';
  row?: number;
  column?: string;
  params: Record<string, unknown>;
};

/** The result of {@link unflattenQuestionTable}: the parse result, with the table's notices on success. */
export type QuestionTableParseResult =
  | { success: true; data: QuestionInterchange; notices: Array<QuestionTableNotice> }
  | { success: false; issues: Array<InterchangeIssue> };

const INTEGER_PATTERN = /^-?\d+$/;
const NUMBER_PATTERN = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const BOOLEAN_PATTERN = /^(true|false)$/i;
const DECIMAL_COMMA_PATTERN = /^-?\d+,\d+$/;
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
  return typeof text === 'string' ? neutraliseCell(text) : '';
}

/** The cell of a value. A text is escaped by `neutraliseCell`; a number, a boolean and a JSON cell never start with a formula trigger. */
function encodeCell(value: unknown, codec: Codec): string {
  if (value === undefined) return '';
  if (codec === 'json') return JSON.stringify(value);
  if (codec === 'text') return neutraliseCell(String(value));
  return String(value);
}

/** A decoded cell, or the code that refuses it. */
type Decoded = { value: unknown } | { code: 'invalid_json_cell' | 'invalid_boolean' | 'invalid_number' };

/** The value of a non-empty cell, its text already restored. */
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

/** A decimal-comma number cell read as a number, or `undefined` when the cell is not one. */
function decimalComma(cell: string): number | undefined {
  if (!DECIMAL_COMMA_PATTERN.test(cell)) return undefined;
  const value = Number(cell.replace(',', '.'));
  return Number.isFinite(value) ? value : undefined;
}

/** A column of a read header; `dropped` is a localized column of an unserved locale in patch mode. */
type HeaderColumn =
  | { kind: 'version' }
  | { kind: 'kind' }
  | { kind: 'item'; column: ItemColumn }
  | { kind: 'localized'; field: LocalizedField; locale: string }
  | { kind: 'dropped' };

/** How a table is read: its mode and its file's delimiter. */
type ReadContext = { mode: 'document' | 'patch'; delimiter: CsvDelimiter | undefined };

/** Where an item of the unflattened document came from. */
type ItemSource = { row: number; columns: ReadonlyMap<string, string> };

/**
 * Read the table form back into a question interchange document, through the same strict parse as a JSON document.
 *
 * The header is checked first: `missing_column` for a required column it lacks, `unknown_column`, `duplicate_column`, and `invalid_locale` for a localized column of a locale outside `options.locales` (in patch mode, only of a locale outside `staticSettings.supportedLocales`; a supported but unserved one is dropped with an `unservedLocales` notice). Then every row: an all-empty row is skipped, a row of another length answers `ragged_row`, another kind `unknown_kind`, a filled cell of a column that does not apply to the row's kind `cell_not_allowed_for_kind`, a cell its column cannot read `invalid_json_cell`, `invalid_boolean` or `invalid_number`, the clear token `clear_not_allowed` in document mode and a near miss of it `near_clear_token` in patch mode. The version comes from the non-empty `format_version` cells: a cell that is not a whole number answers `invalid_integer`, none answers `missing_version`, several values `mixed_versions`. Every issue of a row carries its 1-based data row and, where a column caused it, the header text of that column.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The locales a column and a value may name, the mode and the file's delimiter.
 * @returns The canonical document with the table's notices, or the issues that refuse it.
 */
export function unflattenQuestionTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: QuestionTableOptions = {}
): QuestionTableParseResult {
  const locales = options.locales ?? staticSettings.supportedLocales.map(({ code }) => code);
  const context: ReadContext = { mode: options.mode ?? 'document', delimiter: options.delimiter };
  const [headerRow = [], ...dataRows] = rows;
  const header = readHeader(headerRow, locales, context.mode);
  if (!header.success) return { success: false, issues: header.issues };

  const notices: Array<QuestionTableNotice> = [];
  if (header.unserved.length) notices.push({ code: 'unservedLocales', params: { languages: header.unserved } });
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
    const decoded = decodeRow(cells, header.columns, headerRow, kindCell, row, context);
    issues.push(...decoded.issues);
    notices.push(...decoded.notices);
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
  if (result.success) return { ...result, notices };
  return { success: false, issues: result.issues.map((issue) => withRowAndColumn(issue, sources)) };
}

/** The checked header: what each column holds, where `kind` is and the unserved locales it drops, or the issues that refuse it. */
function readHeader(
  headerRow: ReadonlyArray<string>,
  locales: ReadonlyArray<string>,
  mode: ReadContext['mode']
):
  | { success: true; columns: Array<HeaderColumn>; kindIndex: number; unserved: Array<string> }
  | { success: false; issues: Array<InterchangeIssue> } {
  const issues: Array<InterchangeIssue> = [];
  const seen = new Set<string>();
  const columns: Array<HeaderColumn> = [];
  const unserved: Array<string> = [];
  const supported = staticSettings.supportedLocales.map(({ code }) => code);
  for (const text of headerRow) {
    if (seen.has(text)) issues.push({ code: 'duplicate_column', path: [], column: text });
    seen.add(text);
    const column = headerColumn(text);
    if (!column) {
      issues.push({ code: 'unknown_column', path: [], column: text });
      continue;
    }
    if (column.kind === 'localized' && !locales.includes(column.locale)) {
      if (mode === 'patch' && supported.includes(column.locale)) {
        if (!unserved.includes(column.locale)) unserved.push(column.locale);
        columns.push({ kind: 'dropped' });
        continue;
      }
      issues.push({ code: 'invalid_locale', path: [], column: text, params: { locale: column.locale } });
    }
    columns.push(column);
  }
  for (const required of REQUIRED_COLUMNS)
    if (!seen.has(required)) issues.push({ code: 'missing_column', path: [], column: required });
  if (issues.length) return { success: false, issues };
  return { success: true, columns, kindIndex: headerRow.indexOf('kind'), unserved };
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

/**
 * One data row read into an item, with its version, its issues, its notices and the column of each key it set.
 *
 * A text or localized cell is restored first. A cell that is exactly the clear token, unescaped, is the token in patch mode, also in a JSON column, where it is checked before the JSON parse, and `clear_not_allowed` in document mode; a near miss of it is `near_clear_token` in patch mode.
 */
function decodeRow(
  cells: ReadonlyArray<string>,
  columns: ReadonlyArray<HeaderColumn>,
  headerRow: ReadonlyArray<string>,
  kind: QuestionTableKind,
  row: number,
  context: ReadContext
): {
  item: Record<string, unknown>;
  version: number | undefined;
  issues: Array<InterchangeIssue>;
  notices: Array<QuestionTableNotice>;
  columns: Map<string, string>;
} {
  const item: Record<string, unknown> = {};
  const keyColumns = new Map<string, string>();
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<QuestionTableNotice> = [];
  let version: number | undefined;

  /** The issue refusing a cell that is the clear token or a near miss of it, or `undefined` when the cell is neither or the token is read. */
  function tokenIssue(cell: string, column: string): InterchangeIssue | undefined {
    if (isClearToken(cell))
      return context.mode === 'document' ? { code: 'clear_not_allowed', path: [], row, column } : undefined;
    if (context.mode === 'patch' && isNearClearToken(cell))
      return { code: 'near_clear_token', path: [], row, column, params: { token: QUESTION_INTERCHANGE_CLEAR_TOKEN } };
    return undefined;
  }

  columns.forEach((column, index) => {
    const cell = cells[index];
    const text = headerRow[index];
    if (cell === '' || column.kind === 'kind' || column.kind === 'dropped') return;
    if (column.kind === 'version') {
      if (INTEGER_PATTERN.test(cell)) version = parseInt(cell, 10);
      else issues.push({ code: 'invalid_integer', path: ['version'], row, column: text });
      return;
    }
    if (column.kind === 'localized') {
      const refusal = tokenIssue(cell, text);
      if (refusal) {
        issues.push(refusal);
        return;
      }
      const value = (item[column.field] ??= {}) as Record<string, string>;
      value[column.locale] = restoreCell(cell);
      keyColumns.set(`${column.field}.${column.locale}`, text);
      return;
    }
    const { codec, kinds } = ITEM_COLUMNS[column.column];
    if (!kinds.includes(kind)) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
      return;
    }
    const refusal = tokenIssue(cell, text);
    if (refusal) {
      issues.push(refusal);
      return;
    }
    if (isClearToken(cell)) {
      item[column.column] = QUESTION_INTERCHANGE_CLEAR_TOKEN;
      keyColumns.set(column.column, text);
      return;
    }
    const commaNumber = codec === 'number' && context.delimiter === ';' ? decimalComma(cell) : undefined;
    if (commaNumber !== undefined) {
      notices.push({ code: 'decimalComma', row, column: text, params: { value: cell, number: commaNumber } });
      item[column.column] = commaNumber;
      keyColumns.set(column.column, text);
      return;
    }
    const decoded = decodeCell(codec === 'text' ? restoreCell(cell) : cell, codec);
    if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
    else {
      item[column.column] = decoded.value;
      keyColumns.set(column.column, text);
    }
  });
  return { item, version, issues, notices, columns: keyColumns };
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
