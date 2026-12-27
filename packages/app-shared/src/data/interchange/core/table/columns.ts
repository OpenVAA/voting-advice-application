import { neutraliseCell } from '../clear';
import { parsePathColumn } from '../paths';
import type { CsvDelimiter } from '../../../../utils/csv';
import type { InterchangeIssue } from '../errors';
import type { InterchangeCodec } from '../fields';
import type { InterchangeCollections } from '../format';
import type { InterchangeDottedColumn, InterchangePathValue } from '../paths';

/**
 * The columns of the table form of a format, the codecs of its cells and the public option and result types of its functions.
 */

/** The columns that must be in a header. */
export const REQUIRED_COLUMNS = ['format_version', 'kind', 'external_id'] as const;

/** An item column: how its cell is read and written, and the kinds of row it applies to. A localized field is also a JSON column, as the `none` expansion writes it. */
export type ItemColumn = { codec: InterchangeCodec; kinds: ReadonlyArray<string> };

/** What a header text names besides `format_version` and `kind`. */
export type NamedColumn =
  | { kind: 'item'; column: string }
  | { kind: 'localized'; field: string; locale: string }
  | { kind: 'path'; dotted: InterchangeDottedColumn }
  /** A value of the record at the 0-based `index` of a list. */
  | { kind: 'record'; field: string; index: number; member: string }
  /** The value of an answer, or its comment in one locale. */
  | { kind: 'answer'; field: string; question: string; locale?: string };

/** The column of a record's value: the field, the record's 1-based number and the value's key. */
const RECORD_COLUMN = /^([^.]+)\.([1-9]\d{0,3})\.([^.]+)$/;

/** The part of an answer's column after its field, when it holds a comment. */
const ANSWER_INFO = /^(.+)\.info\.([^.]+)$/;

/** The columns of a format's table. */
export type TableLayout = {
  /** The values of the `kind` cell, in document order. */
  kinds: ReadonlyArray<string>;
  /** The fixed columns before the localized ones, `format_version` and `kind` first. */
  leading: ReadonlyArray<string>;
  /** The localized fields, each with one column per locale. */
  localized: ReadonlyArray<string>;
  /** The fixed columns after the localized ones, each followed by its dotted columns. */
  trailing: ReadonlyArray<string>;
  /** The item columns by header text. */
  columns: ReadonlyMap<string, ItemColumn>;
  /** The fields a dotted column may name. */
  pathRoots: ReadonlyArray<string>;
  /** The columns of a record's values, by the list's field. */
  records: ReadonlyMap<string, ReadonlyMap<string, ItemColumn>>;
  /** The fields that hold answers. */
  answers: ReadonlyArray<string>;
};

/**
 * The table of a format's collections.
 * @param collections - The collections.
 * @param order - The order of the fixed columns.
 * @throws When two collections give one column different codecs, or the order leaves a column out.
 */
export function tableLayout(
  collections: InterchangeCollections,
  order?: { leading: ReadonlyArray<string>; trailing: ReadonlyArray<string> }
): TableLayout {
  const columns = new Map<string, ItemColumn>();
  const localized = new Set<string>();
  const pathRoots = new Set<string>();
  const records = new Map<string, Map<string, ItemColumn>>();
  const answers = new Set<string>();
  for (const { kind, fields, localizedKeys, pathRoots: roots, answerKeys } of Object.values(collections)) {
    for (const [key, { codec, members }] of Object.entries(fields)) {
      addColumn(columns, key, codec, kind);
      if (!members) continue;
      const own = records.get(key) ?? new Map<string, ItemColumn>();
      records.set(key, own);
      for (const [member, field] of Object.entries(members)) addColumn(own, member, field.codec, kind);
    }
    for (const key of localizedKeys) localized.add(key);
    for (const root of roots) pathRoots.add(root);
    for (const key of answerKeys) answers.add(key);
  }
  const fixed = [...columns].filter(([key]) => !localized.has(key));
  const { leading, trailing } = order ?? {
    leading: ['format_version', 'kind', ...fixed.flatMap(([key, { codec }]) => (isAfterTexts(codec) ? [] : [key]))],
    trailing: fixed.flatMap(([key, { codec }]) => (isAfterTexts(codec) ? [key] : []))
  };
  const missing = fixed.find(([key]) => !leading.includes(key) && !trailing.includes(key));
  if (missing) throw new Error(`The table leaves out the column ${missing[0]}`);
  return {
    kinds: Object.values(collections).map(({ kind }) => kind),
    leading,
    localized: [...localized],
    trailing,
    columns,
    pathRoots: [...pathRoots],
    records,
    answers: [...answers]
  };
}

/** Whether the columns of a codec come after the localized ones by default. */
function isAfterTexts(codec: InterchangeCodec): boolean {
  return codec === 'json' || codec === 'list';
}

/** Add a kind of row to a column, which every kind reads in the same way. */
function addColumn(columns: Map<string, ItemColumn>, key: string, codec: InterchangeCodec, kind: string): void {
  const seen = columns.get(key);
  if (seen && seen.codec !== codec) throw new Error(`The collections give the column ${key} different codecs`);
  columns.set(key, { codec, kinds: [...(seen?.kinds ?? []), kind] });
}

/**
 * The item column of a header text or a field.
 * @throws When the table has no such column.
 */
export function itemColumn({ columns }: TableLayout, key: string): ItemColumn {
  const column = columns.get(key);
  if (!column) throw new Error(`The table has no column ${key}`);
  return column;
}

/**
 * What a header text names: an item's key, one locale of a localized field (`name.fi`), a value of a numbered record (`nominations.1.election`), an answer or its comment (`answers.q1`, `answers.q1.info.fi`) or a value inside a JSON column (`custom_data.a`). An answer's column is parsed from the right, because a question's external id may contain `.` while a locale never does.
 * @param layout - The table's columns.
 * @param text - A header text.
 * @returns The column, or `undefined` for one the table does not know.
 */
export function namedColumn(
  { columns, localized, pathRoots, records, answers }: TableLayout,
  text: string
): NamedColumn | undefined {
  if (columns.has(text)) return { kind: 'item', column: text };
  const separator = text.indexOf('.');
  const field = text.slice(0, separator);
  if (separator > 0 && separator < text.length - 1 && localized.includes(field))
    return { kind: 'localized', field, locale: text.slice(separator + 1) };
  const record = RECORD_COLUMN.exec(text);
  if (record && records.get(record[1])?.has(record[3]))
    return { kind: 'record', field: record[1], index: parseInt(record[2], 10) - 1, member: record[3] };
  if (separator > 0 && separator < text.length - 1 && answers.includes(field)) {
    const [, question, locale] = ANSWER_INFO.exec(text.slice(separator + 1)) ?? [];
    return question === undefined
      ? { kind: 'answer', field, question: text.slice(separator + 1) }
      : { kind: 'answer', field, question, locale };
  }
  const dotted = parsePathColumn(text, pathRoots);
  return dotted && { kind: 'path', dotted };
}

/**
 * Which values a flatten writes in columns of their own.
 * - `default`: one column per locale for each localized field, and one per choice id and locale for a choice label; the choice ids, their order and `normalizableValue` stay in the `choices` cell.
 * - `all`: as `default`, and also one column per leaf key of each JSON object and one per choice id for `normalizableValue`.
 * - `none`: each localized field, `choices`, each list of records and the answers as one JSON cell.
 *
 * - `sheet`: as `default`, for a table that people fill in: `normalizableValue` has columns too, a list of texts is written as `a, b`, and the `choices` cell is left empty where the choice columns tell everything. Only an import that lets choice columns declare choices reads such a question back into a project without it.
 *
 * `default`, `all` and `sheet` write one column per value of each record, and one per answer and per locale of its comments.
 */
export type TableExpansion = 'default' | 'all' | 'none' | 'sheet';

/** The options of the table functions. */
export type TableOptions = {
  /**
   * The locales of the localized columns, in order. On flatten, the document's other locales, if any, follow them, so nothing is dropped; by default the document's locales in the order of `staticSettings.supportedLocales`, then alphabetically. On unflatten, the locales a column and a value may name, by default the codes of `staticSettings.supportedLocales`.
   */
  locales?: ReadonlyArray<string>;
  /**
   * The delimiter the file was read with, as `readCsv` answers it. A number cell with a decimal comma (`2,5`) is read only when it is `;`, with a `decimalComma` notice. Flatten ignores it.
   */
  delimiter?: CsvDelimiter;
  /**
   * The expansion of a flatten, `default` by default; see {@link TableExpansion}. Every expansion reads back to the same document. The reader takes whichever columns the header has. Unflatten ignores it.
   */
  expansion?: TableExpansion;
  /**
   * The external ids of the questions that get a column in a flatten even when no item answers them, first and in this order.
   */
  questions?: ReadonlyArray<string>;
  /**
   * The least number of numbered records that get columns in a flatten, by the list's field. A longer list gets a column for each of its records. @defaultValue 1
   */
  records?: Readonly<Record<string, number>>;
  /**
   * The choice ids that get label and value columns in a flatten under `sheet` even when no question has them, first and in this order.
   */
  choiceIds?: ReadonlyArray<string>;
};

/** The options of {@link readTableRows}. */
export type TableRowsOptions = Omit<TableOptions, 'expansion'> & {
  /**
   * How the table is read, `patch` by default. `patch` reads an import into stored rows: an empty cell or an absent column means unchanged, a cell holding exactly the clear token is read as the token in an item, localized or choice-label column and refused with `clear_not_allowed` in any other dotted column, a near miss of it is `near_clear_token`, and a column of a supported locale outside `locales` is dropped with an `unservedLocales` notice. `document` applies the rules of {@link unflattenTable}: the clear token is refused with `clear_not_allowed`, a column of a locale outside `locales` with `invalid_locale`, and a choice column for a choice id the row's `choices` cell lacks with `unknown_choice_id`.
   */
  mode?: 'document' | 'patch';
  /**
   * What an issue of a data row does, `refuse` by default. `refuse` refuses the whole table, as {@link unflattenTable} does. `report` answers the row reads together with the issues of the rows, each carrying its row, so the rows without issues can still be used; only the header's issues, `missing_version` and `mixed_versions` then refuse the table. A row of another length or kind has no read.
   */
  rowIssues?: 'refuse' | 'report';
};

/** One data row of a table, as {@link readTableRows} reads it. */
export type TableRowRead = {
  /** The row's kind. */
  kind: string;
  /** The 1-based data row. */
  row: number;
  /** The keys the row's item, localized and JSON columns give; a localized value holds the row's non-empty locales only. Dotted values are not folded in. */
  item: Record<string, unknown>;
  /** The header text of the column of each item key and localized key (`name.fi`) the row set. */
  columns: Record<string, string>;
  /** The values of the row's non-empty dotted columns, in header order. */
  paths: Array<InterchangePathValue>;
  /**
   * In patch mode, every present column whose cell is empty on this row and that the row's kind admits, in header order: an item key (`color`), a localized cell as `<field>.<locale>` (`info.fi`) or a dotted column by its text (`choices.1.label.fi`, `custom_data.a`). `format_version`, `kind` and `external_id` never appear, nor a choice column for a choice id the row neither holds in its `choices` cell nor names in a filled dotted column. Empty in document mode.
   */
  empty: Array<string>;
};

/** The result of {@link readTableRows}: the row reads, the table's notices, its version and, under `rowIssues: 'report'`, the issues of its rows; or the issues that refuse the table. */
export type TableRowsResult =
  | {
      success: true;
      rows: Array<TableRowRead>;
      notices: Array<TableNotice>;
      version: number;
      issues: Array<InterchangeIssue>;
    }
  | { success: false; issues: Array<InterchangeIssue> };

/**
 * Something a table read notes without refusing it.
 * - `decimalComma`: a number cell written with a decimal comma, read as a number; `params.value` is the cell and `params.number` the number.
 * - `unservedLocales`: localized columns of locales the project does not serve, whose cells were dropped; file-level, `params.languages` lists the locales in header order.
 */
export type TableNotice = {
  code: 'decimalComma' | 'unservedLocales';
  row?: number;
  column?: string;
  params: Record<string, unknown>;
};

/** The result of {@link unflattenTable}: the parse result, with the table's notices on success. */
export type TableParseResult<TDocument> =
  { success: true; data: TDocument; notices: Array<TableNotice> } | { success: false; issues: Array<InterchangeIssue> };

export const INTEGER_PATTERN = /^-?\d+$/;
const NUMBER_PATTERN = /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const BOOLEAN_PATTERN = /^(true|false)$/i;
const DECIMAL_COMMA_PATTERN = /^-?\d+,\d+$/;

/** The cell of a value. A text is escaped by `neutraliseCell`; a number, a boolean and a JSON cell never start with a formula trigger. */
export function encodeCell(value: unknown, codec: InterchangeCodec): string {
  if (value === undefined) return '';
  if (codec === 'json' || codec === 'list') return JSON.stringify(value);
  if (codec === 'text') return neutraliseCell(String(value));
  return String(value);
}

/** What separates the texts of a list cell that is not JSON. */
const LIST_SEPARATOR = /[,;\n]/;

/**
 * The cell of a list of texts as `a, b`, or as JSON when a text would not read back from that.
 * @param values - The texts.
 */
export function encodeTextList(values: ReadonlyArray<string>): string {
  const isPlain = values.every((value) => value !== '' && value === value.trim() && !LIST_SEPARATOR.test(value));
  const text = values.join(', ');
  return isPlain && !text.startsWith('[') && neutraliseCell(text) === text ? text : JSON.stringify(values);
}

/**
 * The texts of a list cell: a JSON list, or texts with a comma, a semicolon or a line break between them.
 * @param cell - The cell.
 * @returns The list, or `undefined` for a cell that starts as JSON and is not a JSON list.
 */
export function decodeTextList(cell: string): Array<unknown> | undefined {
  if (!/^\s*[[{"]/.test(cell))
    return cell
      .split(LIST_SEPARATOR)
      .map((text) => text.trim())
      .filter((text) => text !== '');
  try {
    const value: unknown = JSON.parse(cell);
    return Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** A decoded cell, or the code that refuses it. */
export type Decoded = { value: unknown } | { code: 'invalid_json_cell' | 'invalid_boolean' | 'invalid_number' };

/** The value of a non-empty cell, its text already restored. */
export function decodeCell(cell: string, codec: InterchangeCodec): Decoded {
  switch (codec) {
    case 'text':
      return { value: cell };
    case 'boolean':
      return BOOLEAN_PATTERN.test(cell) ? { value: cell.toLowerCase() === 'true' } : { code: 'invalid_boolean' };
    case 'number': {
      const value = Number(cell);
      return NUMBER_PATTERN.test(cell) && Number.isFinite(value) ? { value } : { code: 'invalid_number' };
    }
    case 'list': {
      const value = decodeTextList(cell);
      return value ? { value } : { code: 'invalid_json_cell' };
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
