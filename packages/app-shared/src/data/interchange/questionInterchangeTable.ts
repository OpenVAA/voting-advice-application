import { parseQuestionInterchange } from './parseQuestionInterchange';
import { QUESTION_INTERCHANGE_FORMAT } from './questionInterchange.schema';
import {
  isClearToken,
  isNearClearToken,
  neutraliseCell,
  QUESTION_INTERCHANGE_CLEAR_TOKEN,
  restoreCell
} from './questionInterchangeClear';
import {
  expandObjectPaths,
  getPath,
  isEqualJson,
  isSafePathKey,
  parseDottedColumn,
  setPath
} from './questionInterchangePaths';
import { staticSettings } from '../../settings/staticSettings';
import { isPlainObject } from '../utils/isPlainObject';
import type { CsvDelimiter } from '../../utils/csv';
import type { ParseQuestionInterchangeOptions } from './parseQuestionInterchange';
import type { QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';
import type {
  QuestionTableDottedColumn,
  QuestionTablePathRoot,
  QuestionTablePathValue
} from './questionInterchangePaths';

/**
 * The table form of the question interchange format, which CSV and spreadsheet files share: one header row, then one row per item, category rows before question rows, told apart by the `kind` column.
 *
 * Columns: the leading fixed columns, then one column `<field>.<locale>` per localized field and locale, then the trailing fixed columns, each followed by its dotted-path columns (`choices.<id>.label.<locale>`, `choices.<id>.normalizableValue`, `custom_data.<key>…`, `settings.<key>…`, `color.<key>`; see `questionInterchangePaths`). The Columns setting of a flatten (`default`, `all`, `none`) chooses which values get columns of their own; the reader takes any mix of JSON cells and dotted columns, folds each dotted value into its JSON cell and refuses a value given twice differently. A choice-label cell is text; a `normalizableValue` cell a number; a `custom_data`, `settings` or `color` leaf cell a JSON value, so its type survives. Cells: an empty cell is an absent key; every value that is not a scalar is one JSON cell; a boolean is `true` or `false` in any letter case; a sort order is a finite decimal number, with an optional fraction and exponent (`0.5`, `.5`, `1e-7`), or with a decimal comma (`2,5`) in a `;`-delimited file; the format version is a whole number `-?\d+` only; ids and external ids stay text. Only the non-empty `format_version` cells carry the version, and they must agree. A table read back goes through the same strict parse as a JSON document, each issue carrying its 1-based data row and the header text of its column. The round trip is lossless on canonical documents; JSON stays the only lossless form of input that is not canonical.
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

/** The codec of each item column and the kinds of row it applies to. `format_version` and `kind` are read apart. A localized field is also a JSON column, as the None setting writes it. */
const ITEM_COLUMNS: Record<
  Exclude<QuestionTableFixedColumn, 'format_version' | 'kind'> | LocalizedField,
  { codec: Codec; kinds: ReadonlyArray<QuestionTableKind> }
> = {
  external_id: { codec: 'text', kinds: BOTH },
  name: { codec: 'json', kinds: BOTH },
  short_name: { codec: 'json', kinds: BOTH },
  info: { codec: 'json', kinds: BOTH },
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

/**
 * Which values a flatten writes in columns of their own.
 * - `default`: one column per locale for `name`, `short_name` and `info`, and one per choice id and locale for a choice label; the choice ids, their order and `normalizableValue` stay in the `choices` cell.
 * - `all`: as `default`, and also one column per leaf key of `custom_data`, `settings` and `color` and one per choice id for `normalizableValue`.
 * - `none`: each localized field and `choices` as one JSON cell.
 */
export type QuestionTableExpansion = 'default' | 'all' | 'none';

/** The options of the table functions. */
export type QuestionTableOptions = {
  /**
   * The locales of the localized columns, in order. On flatten, the document's other locales, if any, follow them, so nothing is dropped; by default the document's locales in the order of `staticSettings.supportedLocales`, then alphabetically. On unflatten, the locales a column and a value may name, by default the codes of `staticSettings.supportedLocales`.
   */
  locales?: ReadonlyArray<string>;
  /**
   * The delimiter the file was read with, as `readCsv` answers it. A number cell with a decimal comma (`2,5`) is read only when it is `;`, with a `decimalComma` notice. Flatten ignores it.
   */
  delimiter?: CsvDelimiter;
  /**
   * The Columns setting of a flatten, `default` by default; see {@link QuestionTableExpansion}. Every setting reads back to the same document. The reader takes whichever columns the header has. Unflatten ignores it.
   */
  expansion?: QuestionTableExpansion;
};

/** The options of {@link readQuestionTableRows}. */
export type QuestionTableRowsOptions = Omit<QuestionTableOptions, 'expansion'> & {
  /**
   * How the table is read, `patch` by default. `patch` reads an import into stored questions: an empty cell or an absent column means unchanged, a cell holding exactly the clear token is read as the token in an item, localized or choice-label column and refused with `clear_not_allowed` in any other dotted column, a near miss of it is `near_clear_token`, and a column of a supported locale outside `locales` is dropped with an `unservedLocales` notice. `document` applies the rules of {@link unflattenQuestionTable}: the clear token is refused with `clear_not_allowed`, a column of a locale outside `locales` with `invalid_locale`, and a choice column for a choice id the row's `choices` cell lacks with `unknown_choice_id`.
   */
  mode?: 'document' | 'patch';
  /**
   * What an issue of a data row does, `refuse` by default. `refuse` refuses the whole table, as {@link unflattenQuestionTable} does. `report` answers the row reads together with the issues of the rows, each carrying its row, so the rows without issues can still be used; only the header's issues, `missing_version` and `mixed_versions` then refuse the table. A row of another length or kind has no read.
   */
  rowIssues?: 'refuse' | 'report';
};

/** One data row of a table, as {@link readQuestionTableRows} reads it. */
export type QuestionTableRowRead = {
  /** The row's kind. */
  kind: QuestionTableKind;
  /** The 1-based data row. */
  row: number;
  /** The keys the row's item, localized and JSON columns give; a localized value holds the row's non-empty locales only. Dotted values are not folded in. */
  item: Record<string, unknown>;
  /** The header text of the column of each item key and localized key (`name.fi`) the row set. */
  columns: Record<string, string>;
  /** The values of the row's non-empty dotted columns, in header order. */
  paths: Array<QuestionTablePathValue>;
  /**
   * In patch mode, every present column whose cell is empty on this row and that the row's kind admits, in header order: an item key (`color`), a localized cell as `<field>.<locale>` (`info.fi`) or a dotted column by its text (`choices.1.label.fi`, `custom_data.a`). `format_version`, `kind` and `external_id` never appear, nor a choice column for a choice id the row neither holds in its `choices` cell nor names in a filled dotted column. Empty in document mode.
   */
  empty: Array<string>;
};

/** The result of {@link readQuestionTableRows}: the row reads, the table's notices, its version and, under `rowIssues: 'report'`, the issues of its rows; or the issues that refuse the table. */
export type QuestionTableRowsResult =
  | {
      success: true;
      rows: Array<QuestionTableRowRead>;
      notices: Array<QuestionTableNotice>;
      version: number;
      issues: Array<InterchangeIssue>;
    }
  | { success: false; issues: Array<InterchangeIssue> };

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
 *
 * The leading fixed columns come first; then, under `default` and `all`, one column `<field>.<locale>` per localized field and locale, present even where every cell is empty, or under `none` the JSON columns `name`, `short_name` and `info`; then the trailing fixed columns, each followed by its dotted columns. The choice-label columns are the union of every question's choice ids, in first-seen order, one per locale. A choice whose label is plain text, and every choice of a question two of whose ids share a `String()` form, keeps its label and `normalizableValue` in the `choices` cell. Under `all`, an object key the dotted vocabulary cannot name stays in its JSON cell, which is empty when nothing stays there and the object had keys.
 * @param doc - A canonical document, as `parseQuestionInterchange` returns it.
 * @param options - The locales of the localized columns and the Columns setting.
 * @returns The header row, then one row per category, then one per question.
 */
export function flattenQuestionTable(
  doc: QuestionInterchange,
  options: QuestionTableOptions = {}
): Array<Array<string>> {
  const expansion = options.expansion ?? 'default';
  const items: Array<{ kind: QuestionTableKind; item: Record<string, unknown> }> = [
    ...doc.question_categories.map((item) => ({ kind: 'category' as const, item })),
    ...doc.questions.map((item) => ({ kind: 'question' as const, item }))
  ];
  const locales = flattenLocales(
    items.map(({ item }) => item),
    options.locales
  );
  const localizedColumns =
    expansion === 'none'
      ? []
      : QUESTION_TABLE_LOCALIZED_FIELDS.flatMap((field) => locales.map((locale) => ({ field, locale })));
  const layouts = items.map(({ item }) => itemLayout(item, expansion));
  const dotted = dottedHeader(layouts, locales);
  const header = [
    ...QUESTION_TABLE_LEADING_COLUMNS,
    ...(expansion === 'none'
      ? QUESTION_TABLE_LOCALIZED_FIELDS
      : localizedColumns.map(({ field, locale }) => `${field}.${locale}`)),
    ...QUESTION_TABLE_TRAILING_COLUMNS.flatMap((column) => [column, ...(dotted.get(column) ?? [])])
  ];
  const version = String(doc.version);
  const rows = items.map(({ kind, item }, index) => {
    const { cells, dotted: values } = layouts[index];
    return [
      version,
      kind,
      ...LEADING_ITEM_COLUMNS.map((column) => encodeCell(item[column], ITEM_COLUMNS[column].codec)),
      ...(expansion === 'none'
        ? QUESTION_TABLE_LOCALIZED_FIELDS.map((field) => encodeCell(item[field], 'json'))
        : localizedColumns.map(({ field, locale }) => localizedText(item[field], locale))),
      ...QUESTION_TABLE_TRAILING_COLUMNS.flatMap((column) => [
        cells.has(column) ? (cells.get(column) as string) : encodeCell(item[column], ITEM_COLUMNS[column].codec),
        ...(dotted.get(column) ?? []).map((text) => values.get(text) ?? '')
      ])
    ];
  });
  return [header, ...rows];
}

/** The cells of one item that a Columns setting writes apart: the replaced JSON cells and the dotted cells by header text, with the dotted columns it needs in order. */
type ItemLayout = {
  cells: Map<string, string>;
  dotted: Map<string, string>;
  choiceColumns: Array<{ id: string; label: boolean; value: boolean }>;
  objectColumns: Array<{ root: 'custom_data' | 'settings' | 'color'; text: string }>;
};

/** The JSON columns whose object keys `all` expands. */
const EXPANDED_OBJECT_ROOTS = ['custom_data', 'settings', 'color'] as const;

/** How one item is written under a Columns setting. */
function itemLayout(item: Record<string, unknown>, expansion: QuestionTableExpansion): ItemLayout {
  const layout: ItemLayout = { cells: new Map(), dotted: new Map(), choiceColumns: [], objectColumns: [] };
  if (expansion === 'none') return layout;
  const choices = item.choices;
  if (Array.isArray(choices) && !hasCollidingIds(choices)) {
    const cell = choices.map((choice: Record<string, unknown>) => {
      const id = String(choice.id);
      const kept: Record<string, unknown> = { id: choice.id };
      const label = choice.label;
      const labelApart = isPlainObject(label) && Object.keys(label).length > 0;
      if (labelApart)
        for (const [locale, text] of Object.entries(label))
          layout.dotted.set(`choices.${id}.label.${locale}`, neutraliseCell(String(text)));
      else if (label !== undefined) kept.label = label;
      const valueApart = expansion === 'all' && choice.normalizableValue !== undefined;
      if (valueApart) layout.dotted.set(`choices.${id}.normalizableValue`, String(choice.normalizableValue));
      else if (choice.normalizableValue !== undefined) kept.normalizableValue = choice.normalizableValue;
      layout.choiceColumns.push({ id, label: labelApart, value: valueApart });
      return kept;
    });
    layout.cells.set('choices', JSON.stringify(cell));
  }
  if (expansion === 'all')
    for (const root of EXPANDED_OBJECT_ROOTS) {
      const value = item[root];
      if (!isPlainObject(value)) continue;
      const { leaves, residue } = expandObjectPaths(value);
      for (const [path, leaf] of leaves) {
        const text = `${root}.${path.join('.')}`;
        layout.dotted.set(text, JSON.stringify(leaf));
        layout.objectColumns.push({ root, text });
      }
      layout.cells.set(root, Object.keys(residue).length || !leaves.length ? JSON.stringify(residue) : '');
    }
  return layout;
}

/** Whether two choices of a question share the `String()` form of their ids, such as `1` and `"1"`. */
function hasCollidingIds(choices: ReadonlyArray<Record<string, unknown>>): boolean {
  return new Set(choices.map(({ id }) => String(id))).size !== choices.length;
}

/** The dotted columns following each JSON column: the union over items in first-seen order, with one choice-label column per locale. */
function dottedHeader(layouts: ReadonlyArray<ItemLayout>, locales: ReadonlyArray<string>): Map<string, Array<string>> {
  const choiceIds = new Map<string, { label: boolean; value: boolean }>();
  const objects = new Map<string, Set<string>>(EXPANDED_OBJECT_ROOTS.map((root) => [root, new Set()]));
  for (const layout of layouts) {
    for (const { id, label, value } of layout.choiceColumns) {
      const seen = choiceIds.get(id) ?? { label: false, value: false };
      choiceIds.set(id, { label: seen.label || label, value: seen.value || value });
    }
    for (const { root, text } of layout.objectColumns) objects.get(root)?.add(text);
  }
  const header = new Map<string, Array<string>>([
    [
      'choices',
      [...choiceIds].flatMap(([id, { label, value }]) => [
        ...(label ? locales.map((locale) => `choices.${id}.label.${locale}`) : []),
        ...(value ? [`choices.${id}.normalizableValue`] : [])
      ])
    ]
  ]);
  for (const [root, texts] of objects) header.set(root, [...texts]);
  return header;
}

/** The locales of the localized columns of a flatten, choice labels included. */
function flattenLocales(
  items: ReadonlyArray<Record<string, unknown>>,
  given: ReadonlyArray<string> | undefined
): Array<string> {
  const present = new Set<string>();
  function add(value: unknown): void {
    if (isPlainObject(value)) for (const locale of Object.keys(value)) present.add(locale);
  }
  for (const item of items) {
    for (const field of QUESTION_TABLE_LOCALIZED_FIELDS) add(item[field]);
    if (Array.isArray(item.choices)) for (const choice of item.choices) if (isPlainObject(choice)) add(choice.label);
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

/** A column of a read header; `dropped` is a localized or choice-label column of an unserved locale in patch mode. */
type HeaderColumn =
  | { kind: 'version' }
  | { kind: 'kind' }
  | { kind: 'item'; column: ItemColumn }
  | { kind: 'localized'; field: LocalizedField; locale: string }
  | { kind: 'path'; dotted: QuestionTableDottedColumn }
  | { kind: 'dropped' };

/** The kinds of row each dotted root applies to. */
const DOTTED_KINDS: Record<QuestionTablePathRoot, ReadonlyArray<QuestionTableKind>> = {
  choices: QUESTION,
  custom_data: BOTH,
  settings: QUESTION,
  color: BOTH
};

/** How a table is read: its mode and its file's delimiter. */
type ReadContext = {
  mode: 'document' | 'patch';
  delimiter: CsvDelimiter | undefined;
  rowIssues?: QuestionTableRowsOptions['rowIssues'];
};

/** Where an item of the unflattened document came from: its row and the column of each key path it set, as dot-joined document paths. */
type ItemSource = { row: number; columns: ReadonlyMap<string, string> };

/** One data row read: the item from its own cells, the values of its dotted columns apart, and the column of each key path. */
type RowRead = {
  kind: QuestionTableKind;
  row: number;
  item: Record<string, unknown>;
  columns: Map<string, string>;
  paths: Array<QuestionTablePathValue>;
  empty: Array<string>;
};

/** A whole table read, before any folding: the rows, the version and the notices, or the issues that refuse it. */
type TableRead =
  | {
      success: true;
      rows: Array<RowRead>;
      version: number;
      notices: Array<QuestionTableNotice>;
      issues: Array<InterchangeIssue>;
    }
  | { success: false; issues: Array<InterchangeIssue> };

/**
 * Read the table form back into a question interchange document, through the same strict parse as a JSON document.
 *
 * The header is checked first: `missing_column` for a required column it lacks, `unknown_column`, `duplicate_column`, `invalid_value` for a dotted column naming an unsafe key, and `invalid_locale` for a localized or choice-label column of a locale outside `options.locales` (in patch mode, only of a locale outside `staticSettings.supportedLocales`; a supported but unserved one is dropped with an `unservedLocales` notice). Then every row: an all-empty row is skipped, a row of another length answers `ragged_row`, another kind `unknown_kind`, a filled cell of a column that does not apply to the row's kind `cell_not_allowed_for_kind`, a cell its column cannot read `invalid_json_cell`, `invalid_boolean` or `invalid_number`, the clear token `clear_not_allowed` in document mode and a near miss of it `near_clear_token` in patch mode. A dotted cell is folded into its JSON column: a value the row's JSON cell, a localized column or another dotted column already gives differently answers `conflicting_value`, and a choice id the row's `choices` cell lacks `unknown_choice_id`. The version comes from the non-empty `format_version` cells: a cell that is not a whole number answers `invalid_integer`, none answers `missing_version`, several values `mixed_versions`. Every issue of a row carries its 1-based data row and, where a column caused it, the header text of that column.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The locales a column and a value may name and the file's delimiter.
 * @returns The canonical document with the table's notices, or the issues that refuse it.
 */
export function unflattenQuestionTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: QuestionTableOptions = {}
): QuestionTableParseResult {
  const locales = options.locales ?? staticSettings.supportedLocales.map(({ code }) => code);
  const read = readTable(rows, locales, { mode: 'document', delimiter: options.delimiter });
  if (!read.success) return read;

  const issues: Array<InterchangeIssue> = [];
  const categories: Array<Record<string, unknown>> = [];
  const questions: Array<Record<string, unknown>> = [];
  const sources: Record<QuestionTableKind, Array<ItemSource>> = { category: [], question: [] };
  for (const { kind, row, item, columns, paths } of read.rows) {
    const folded = foldPaths(item, paths, row);
    issues.push(...folded.issues);
    for (const [key, column] of folded.columns) columns.set(key, column);
    (kind === 'category' ? categories : questions).push(folded.item);
    sources[kind].push({ row, columns });
  }
  if (issues.length) return { success: false, issues };

  const parseOptions: ParseQuestionInterchangeOptions = { locales };
  const result = parseQuestionInterchange(
    {
      format: QUESTION_INTERCHANGE_FORMAT,
      version: read.version,
      question_categories: categories,
      questions
    },
    parseOptions
  );
  if (result.success) return { ...result, notices: read.notices };
  return { success: false, issues: result.issues.map((issue) => withRowAndColumn(issue, sources)) };
}

/**
 * Read the table form into one read per data row, without building a document: what an import into stored questions consumes. The header and row checks are those of {@link unflattenQuestionTable} in the chosen mode, and so are the `conflicting_value` checks of dotted values against their JSON cells; in patch mode a dotted choice column whose id the row's `choices` cell lacks is no issue, since the import resolves it against the stored choices. No document schema is applied.
 * @param rows - The header row, then the data rows, e.g. the `rows` of `readCsv`.
 * @param options - The mode (`patch` by default), the locales a column may name and the file's delimiter.
 * @returns The row reads with the table's notices and version, or the issues that refuse the table.
 */
export function readQuestionTableRows(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  options: QuestionTableRowsOptions = {}
): QuestionTableRowsResult {
  const locales = options.locales ?? staticSettings.supportedLocales.map(({ code }) => code);
  const read = readTable(rows, locales, {
    mode: options.mode ?? 'patch',
    delimiter: options.delimiter,
    rowIssues: options.rowIssues
  });
  if (!read.success) return read;
  return {
    success: true,
    rows: read.rows.map(({ kind, row, item, columns, paths, empty }) => ({
      kind,
      row,
      item,
      columns: Object.fromEntries(columns),
      paths,
      empty
    })),
    notices: read.notices,
    version: read.version,
    issues: read.issues
  };
}

/** Read the header and every data row, with the checks of both modes that need no folding. */
function readTable(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  locales: ReadonlyArray<string>,
  context: ReadContext
): TableRead {
  const [headerRow = [], ...dataRows] = rows;
  const header = readHeader(headerRow, locales, context.mode);
  if (!header.success) return { success: false, issues: header.issues };

  const notices: Array<QuestionTableNotice> = [];
  if (header.unserved.length) notices.push({ code: 'unservedLocales', params: { languages: header.unserved } });
  const issues: Array<InterchangeIssue> = [];
  const versions = new Map<number, number>();
  const reads: Array<RowRead> = [];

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
    reads.push({
      kind: kindCell,
      row,
      item: decoded.item,
      columns: decoded.columns,
      paths: decoded.paths,
      empty: context.mode === 'patch' ? decoded.empty : []
    });
  });

  const versionIssue: InterchangeIssue | undefined =
    versions.size === 0
      ? { code: 'missing_version', path: ['version'], column: 'format_version' }
      : versions.size > 1
        ? {
            code: 'mixed_versions',
            path: ['version'],
            row: [...versions.values()][1],
            column: 'format_version',
            params: { versions: [...versions.keys()].join(',') }
          }
        : undefined;
  if (versionIssue) issues.push(versionIssue);
  for (const { row, item, paths } of reads) issues.push(...foldPaths(item, paths, row, context.mode).issues);
  if (issues.length && (versionIssue || context.rowIssues !== 'report')) return { success: false, issues };
  return { success: true, rows: reads, version: [...versions.keys()][0], notices, issues };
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
    if (column.kind === 'path' && 'path' in column.dotted && !column.dotted.path.every(isSafePathKey)) {
      issues.push({ code: 'invalid_value', path: [], column: text });
      continue;
    }
    const locale = columnLocale(column);
    if (locale !== undefined && !locales.includes(locale)) {
      if (mode === 'patch' && supported.includes(locale)) {
        if (!unserved.includes(locale)) unserved.push(locale);
        columns.push({ kind: 'dropped' });
        continue;
      }
      issues.push({ code: 'invalid_locale', path: [], column: text, params: { locale } });
    }
    columns.push(column);
  }
  for (const required of REQUIRED_COLUMNS)
    if (!seen.has(required)) issues.push({ code: 'missing_column', path: [], column: required });
  if (issues.length) return { success: false, issues };
  return { success: true, columns, kindIndex: headerRow.indexOf('kind'), unserved };
}

/** The locale a localized or choice-label column names, if any. */
function columnLocale(column: HeaderColumn): string | undefined {
  if (column.kind === 'localized') return column.locale;
  if (column.kind === 'path' && column.dotted.root === 'choices' && column.dotted.key === 'label')
    return column.dotted.locale;
  return undefined;
}

/** What a header text names, or `undefined` for a column the table does not know. */
function headerColumn(text: string): HeaderColumn | undefined {
  if (text === 'format_version') return { kind: 'version' };
  if (text === 'kind') return { kind: 'kind' };
  if (isItemColumn(text)) return { kind: 'item', column: text };
  const match = LOCALIZED_COLUMN_PATTERN.exec(text);
  if (match) return { kind: 'localized', field: match[1] as LocalizedField, locale: match[2] };
  const dotted = parseDottedColumn(text);
  if (dotted) return { kind: 'path', dotted };
  return undefined;
}

/**
 * One data row read into an item, with its version, its issues, its notices, the column of each key it set and the values of its dotted columns.
 *
 * A text, localized or choice-label cell is restored first. A cell that is exactly the clear token, unescaped, is the token in patch mode in an item, localized or choice-label column, also in a JSON column, where it is checked before the JSON parse, and `clear_not_allowed` in document mode and in any other dotted column; a near miss of it is `near_clear_token` in patch mode. A localized cell is merged into the item's localized value, which a JSON column of the field may also give.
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
  paths: Array<QuestionTablePathValue>;
  empty: Array<string>;
} {
  const item: Record<string, unknown> = {};
  const emptyCells: Array<{ text: string; choiceId?: string }> = [];
  const keyColumns = new Map<string, string>();
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<QuestionTableNotice> = [];
  const localized: Array<{ field: LocalizedField; locale: string; value: string; column: string }> = [];
  const paths: Array<QuestionTablePathValue> = [];
  let version: number | undefined;

  /** The issue refusing a cell that is the clear token or a near miss of it, or `undefined` when the cell is neither or the token is read. */
  function tokenIssue(cell: string, column: string, clearable: boolean): InterchangeIssue | undefined {
    if (isClearToken(cell))
      return context.mode === 'document' || !clearable
        ? { code: 'clear_not_allowed', path: [], row, column }
        : undefined;
    if (context.mode === 'patch' && isNearClearToken(cell))
      return { code: 'near_clear_token', path: [], row, column, params: { token: QUESTION_INTERCHANGE_CLEAR_TOKEN } };
    return undefined;
  }

  /** A number cell, with the decimal comma of a `;` file noted, or the code refusing it. */
  function numberCell(cell: string, column: string): Decoded {
    const commaNumber = context.delimiter === ';' ? decimalComma(cell) : undefined;
    if (commaNumber === undefined) return decodeCell(cell, 'number');
    notices.push({ code: 'decimalComma', row, column, params: { value: cell, number: commaNumber } });
    return { value: commaNumber };
  }

  columns.forEach((column, index) => {
    const cell = cells[index];
    const text = headerRow[index];
    if (cell === '') {
      const empty = emptyCell(column, text, kind);
      if (empty) emptyCells.push(empty);
      return;
    }
    if (column.kind === 'kind' || column.kind === 'dropped') return;
    if (column.kind === 'version') {
      if (INTEGER_PATTERN.test(cell)) version = parseInt(cell, 10);
      else issues.push({ code: 'invalid_integer', path: ['version'], row, column: text });
      return;
    }
    if (column.kind === 'localized') {
      const refusal = tokenIssue(cell, text, true);
      if (refusal) issues.push(refusal);
      else localized.push({ field: column.field, locale: column.locale, value: restoreCell(cell), column: text });
      return;
    }
    if (column.kind === 'path') {
      const { dotted } = column;
      if (!DOTTED_KINDS[dotted.root].includes(kind)) {
        issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
        return;
      }
      const isLabel = dotted.root === 'choices' && dotted.key === 'label';
      const refusal = tokenIssue(cell, text, isLabel);
      if (refusal) {
        issues.push(refusal);
        return;
      }
      const decoded: Decoded = isLabel
        ? { value: isClearToken(cell) ? QUESTION_INTERCHANGE_CLEAR_TOKEN : restoreCell(cell) }
        : dotted.root === 'choices'
          ? numberCell(cell, text)
          : decodeCell(cell, 'json');
      if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
      else paths.push(pathValue(dotted, decoded.value, text));
      return;
    }
    const { codec, kinds } = ITEM_COLUMNS[column.column];
    if (!kinds.includes(kind)) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
      return;
    }
    const refusal = tokenIssue(cell, text, true);
    if (refusal) {
      issues.push(refusal);
      return;
    }
    const decoded: Decoded = isClearToken(cell)
      ? { value: QUESTION_INTERCHANGE_CLEAR_TOKEN }
      : codec === 'number'
        ? numberCell(cell, text)
        : decodeCell(codec === 'text' ? restoreCell(cell) : cell, codec);
    if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
    else {
      item[column.column] = decoded.value;
      keyColumns.set(column.column, text);
    }
  });

  for (const { field, locale, value, column } of localized) {
    const base = item[field];
    const existing = isPlainObject(base) && Object.hasOwn(base, locale) ? base[locale] : undefined;
    if ((base !== undefined && !isPlainObject(base)) || (existing !== undefined && existing !== value)) {
      issues.push(conflict(row, column, field));
      continue;
    }
    item[field] = { ...(base as Record<string, unknown> | undefined), [locale]: value };
    keyColumns.set(`${field}.${locale}`, column);
  }
  const named = new Set(paths.flatMap(({ choiceId }) => (choiceId === undefined ? [] : [choiceId])));
  if (Array.isArray(item.choices))
    for (const choice of item.choices) if (isPlainObject(choice)) named.add(String(choice.id));
  const empty = emptyCells.flatMap(({ text, choiceId }) =>
    choiceId === undefined || named.has(choiceId) ? [text] : []
  );
  return { item, version, issues, notices, columns: keyColumns, paths, empty };
}

/** The entry of an empty cell in a row's `empty` list, or `undefined` for a column the list never names or the row's kind does not admit. */
function emptyCell(
  column: HeaderColumn,
  text: string,
  kind: QuestionTableKind
): { text: string; choiceId?: string } | undefined {
  switch (column.kind) {
    case 'item':
      return column.column !== 'external_id' && ITEM_COLUMNS[column.column].kinds.includes(kind)
        ? { text: column.column }
        : undefined;
    case 'localized':
      return { text: `${column.field}.${column.locale}` };
    case 'path':
      if (!DOTTED_KINDS[column.dotted.root].includes(kind)) return undefined;
      return column.dotted.root === 'choices' ? { text, choiceId: column.dotted.choiceId } : { text };
    default:
      return undefined;
  }
}

/** The value of a dotted cell, with what its column names. */
function pathValue(dotted: QuestionTableDottedColumn, value: unknown, column: string): QuestionTablePathValue {
  if (dotted.root !== 'choices') return { root: dotted.root, path: dotted.path, value, column };
  if (dotted.key === 'label')
    return {
      root: 'choices',
      choiceId: dotted.choiceId,
      key: 'label',
      locale: dotted.locale,
      path: [dotted.choiceId, 'label', dotted.locale],
      value,
      column
    };
  return {
    root: 'choices',
    choiceId: dotted.choiceId,
    key: 'normalizableValue',
    path: [dotted.choiceId, 'normalizableValue'],
    value,
    column
  };
}

/** The `conflicting_value` issue of a column giving a value its JSON cell, or an earlier column, gives differently. */
function conflict(row: number, column: string, cell: string): InterchangeIssue {
  return { code: 'conflicting_value', path: [], row, column, params: { column, cell, path: column } };
}

/**
 * Fold the dotted values of a row into a copy of its item, in header order.
 *
 * A choice value goes into the choice of the row's `choices` cell whose `String(id)` is the column's id: there is none, `unknown_choice_id` in document mode and nothing in patch mode, where the import resolves the id against the stored choices; two choices share it, `conflicting_value`. An object value is written at its path into the row's JSON cell. A value the item already holds differently, or a path through a value that is not an object, is `conflicting_value`.
 * @returns The folded item, its issues and the column of each document path it set.
 */
function foldPaths(
  item: Record<string, unknown>,
  paths: ReadonlyArray<QuestionTablePathValue>,
  row: number,
  mode: ReadContext['mode'] = 'document'
): { item: Record<string, unknown>; issues: Array<InterchangeIssue>; columns: Map<string, string> } {
  const folded: Record<string, unknown> = { ...item };
  const issues: Array<InterchangeIssue> = [];
  const columns = new Map<string, string>();
  const choices = Array.isArray(item.choices)
    ? item.choices.map((choice: unknown) => (isPlainObject(choice) ? { ...choice } : choice))
    : undefined;
  for (const value of paths) {
    if (value.root === 'choices') {
      const indices = (choices ?? []).flatMap((choice, index) =>
        isPlainObject(choice) && String(choice.id) === value.choiceId ? [index] : []
      );
      if (!indices.length) {
        if (mode === 'document')
          issues.push({
            code: 'unknown_choice_id',
            path: [],
            row,
            column: value.column,
            params: { id: String(value.choiceId) }
          });
        continue;
      }
      const choice = choices?.[indices[0]] as Record<string, unknown>;
      if (indices.length > 1 || !foldChoice(choice, value)) {
        issues.push(conflict(row, value.column, 'choices'));
        continue;
      }
      columns.set(['choices', indices[0], ...value.path.slice(1)].join('.'), value.column);
      continue;
    }
    const base = folded[value.root];
    if ((base !== undefined && !isPlainObject(base)) || pathConflicts(base ?? {}, value.path, value.value)) {
      issues.push(conflict(row, value.column, value.root));
      continue;
    }
    folded[value.root] = setPath((base ?? {}) as Record<string, unknown>, value.path, value.value);
    columns.set([value.root, ...value.path].join('.'), value.column);
  }
  if (choices) folded.choices = choices;
  return { item: folded, issues, columns };
}

/** Write a choice value into a choice, answering `false` when the choice already holds it differently. */
function foldChoice(choice: Record<string, unknown>, value: QuestionTablePathValue): boolean {
  if (value.key === 'normalizableValue') {
    if (choice.normalizableValue !== undefined && choice.normalizableValue !== value.value) return false;
    choice.normalizableValue = value.value;
    return true;
  }
  const label = choice.label;
  const locale = value.locale as string;
  if (label !== undefined && !isPlainObject(label)) return false;
  const existing = label && Object.hasOwn(label, locale) ? label[locale] : undefined;
  if (existing !== undefined && existing !== value.value) return false;
  choice.label = { ...label, [locale]: value.value };
  return true;
}

/** Whether a path value disagrees with an object: the object holds another value there, or a step on the way is not an object. */
function pathConflicts(object: unknown, path: ReadonlyArray<string>, value: unknown): boolean {
  let current = object;
  for (const key of path.slice(0, -1)) {
    if (!isPlainObject(current)) return true;
    if (!Object.hasOwn(current, key)) return false;
    current = current[key];
  }
  if (!isPlainObject(current)) return true;
  const existing = getPath(current, path.slice(-1));
  return existing !== undefined && !isEqualJson(existing, value);
}

/** A parse issue with the data row of its item and the column of the longest key path a column set. */
function withRowAndColumn(
  issue: InterchangeIssue,
  sources: Record<QuestionTableKind, ReadonlyArray<ItemSource>>
): InterchangeIssue {
  const [collection, index, ...rest] = issue.path;
  if (collection === 'version') return { ...issue, column: 'format_version' };
  const kind = collection === 'question_categories' ? 'category' : collection === 'questions' ? 'question' : undefined;
  const source = kind && typeof index === 'number' ? sources[kind][index] : undefined;
  if (!source) return issue;
  let column: string | undefined;
  for (let length = rest.length; length > 0 && column === undefined; length--)
    column = source.columns.get(rest.slice(0, length).join('.'));
  if (column === undefined && typeof rest[0] === 'string') column = rest[0];
  return column ? { ...issue, row: source.row, column } : { ...issue, row: source.row };
}
