import { INTERCHANGE_LOCALIZED_KEYS } from '../localizedValues';
import { neutraliseCell } from '../questionInterchangeClear';
import type { CsvDelimiter } from '../../../utils/csv';
import type { QuestionInterchange } from '../questionInterchange.schema';
import type { InterchangeIssue } from '../questionInterchangeErrors';
import type { QuestionTablePathRoot, QuestionTablePathValue } from '../questionInterchangePaths';

/**
 * The column vocabulary of the table form, the codecs of its cells and the public option and result types of its functions.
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

/** A fixed column. */
export type QuestionTableFixedColumn =
  (typeof QUESTION_TABLE_LEADING_COLUMNS)[number] | (typeof QUESTION_TABLE_TRAILING_COLUMNS)[number];

/** The localized fields, each with one column per locale. */
export const QUESTION_TABLE_LOCALIZED_FIELDS = INTERCHANGE_LOCALIZED_KEYS;

/** A localized field. */
export type LocalizedField = (typeof QUESTION_TABLE_LOCALIZED_FIELDS)[number];

/** The columns that must be in a header. */
export const REQUIRED_COLUMNS = ['format_version', 'kind', 'external_id'] as const;

/** How a cell is read and written. */
export type Codec = 'text' | 'boolean' | 'number' | 'json';

export const BOTH: ReadonlyArray<QuestionTableKind> = ['category', 'question'];
export const CATEGORY: ReadonlyArray<QuestionTableKind> = ['category'];
export const QUESTION: ReadonlyArray<QuestionTableKind> = ['question'];

/** The codec of each item column and the kinds of row it applies to. `format_version` and `kind` are read apart. A localized field is also a JSON column, as the `none` expansion writes it. */
export const ITEM_COLUMNS: Record<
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
export type ItemColumn = keyof typeof ITEM_COLUMNS;

/** Whether a header text names an item column. */
export function isItemColumn(text: string): text is ItemColumn {
  return Object.hasOwn(ITEM_COLUMNS, text);
}

/** The leading columns that hold item keys. */
export const LEADING_ITEM_COLUMNS = /* @__PURE__ */ QUESTION_TABLE_LEADING_COLUMNS.flatMap((column) =>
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
   * The expansion of a flatten, `default` by default; see {@link QuestionTableExpansion}. Every expansion reads back to the same document. The reader takes whichever columns the header has. Unflatten ignores it.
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

export const INTEGER_PATTERN = /^-?\d+$/;
const NUMBER_PATTERN = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const BOOLEAN_PATTERN = /^(true|false)$/i;
const DECIMAL_COMMA_PATTERN = /^-?\d+,\d+$/;
export const LOCALIZED_COLUMN_PATTERN = /* @__PURE__ */ new RegExp(
  `^(${INTERCHANGE_LOCALIZED_KEYS.join('|')})\\.(.+)$`
);

/** The cell of a value. A text is escaped by `neutraliseCell`; a number, a boolean and a JSON cell never start with a formula trigger. */
export function encodeCell(value: unknown, codec: Codec): string {
  if (value === undefined) return '';
  if (codec === 'json') return JSON.stringify(value);
  if (codec === 'text') return neutraliseCell(String(value));
  return String(value);
}

/** A decoded cell, or the code that refuses it. */
export type Decoded = { value: unknown } | { code: 'invalid_json_cell' | 'invalid_boolean' | 'invalid_number' };

/** The value of a non-empty cell, its text already restored. */
export function decodeCell(cell: string, codec: Codec): Decoded {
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
export function decimalComma(cell: string): number | undefined {
  if (!DECIMAL_COMMA_PATTERN.test(cell)) return undefined;
  const value = Number(cell.replace(',', '.'));
  return Number.isFinite(value) ? value : undefined;
}

/** The kinds of row each dotted root applies to. */
export const DOTTED_KINDS: Record<QuestionTablePathRoot, ReadonlyArray<QuestionTableKind>> = {
  choices: QUESTION,
  custom_data: BOTH,
  settings: QUESTION,
  color: BOTH
};
