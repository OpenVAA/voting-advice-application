/**
 * The table form of the question interchange format, which CSV and spreadsheet files share: one header row, then one row per item, category rows before question rows, told apart by the `kind` column.
 *
 * Columns: the leading fixed columns, then one column `<field>.<locale>` per localized field and locale, then the trailing fixed columns, each followed by its dotted-path columns (`choices.<id>.label.<locale>`, `choices.<id>.normalizableValue`, `custom_data.<key>…`, `settings.<key>…`, `color.<key>`; see `questionInterchangePaths`). The expansion of a flatten (`default`, `all`, `none`) chooses which values get columns of their own; the reader takes any mix of JSON cells and dotted columns, folds each dotted value into its JSON cell and refuses a value given twice differently. A choice-label cell is text; a `normalizableValue` cell a number; a `custom_data`, `settings` or `color` leaf cell a JSON value, so its type survives. Cells: an empty cell is an absent key; every value that is not a scalar is one JSON cell; a boolean is `true` or `false` in any letter case; a sort order is a finite decimal number, with an optional fraction and exponent (`0.5`, `.5`, `1e-7`), or with a decimal comma (`2,5`) in a `;`-delimited file; the format version is a whole number `-?\d+` only; ids and external ids stay text. Only the non-empty `format_version` cells carry the version, and they must agree. A table read back goes through the same strict parse as a JSON document, each issue carrying its 1-based data row and the header text of its column. The round trip is lossless on canonical documents; JSON stays the only lossless form of input that is not canonical.
 *
 * Text and localized cells are written through `neutraliseCell` and read through `restoreCell`, so a spreadsheet program never runs a stored text as a formula and the round trip stays exact. A cell holding exactly the clear token `#CLEAR`, unescaped, is a clear in patch mode and `clear_not_allowed` in document mode; an escaped `'#CLEAR` is the text `#CLEAR` in both.
 */

export type {
  QuestionTableExpansion,
  QuestionTableFixedColumn,
  QuestionTableKind,
  QuestionTableNotice,
  QuestionTableOptions,
  QuestionTableParseResult,
  QuestionTableRowRead,
  QuestionTableRowsOptions,
  QuestionTableRowsResult
} from './columns';
export {
  QUESTION_TABLE_LEADING_COLUMNS,
  QUESTION_TABLE_LOCALIZED_FIELDS,
  QUESTION_TABLE_TRAILING_COLUMNS
} from './columns';
export { flattenQuestionTable } from './flattenQuestionTable';
export { readQuestionTableRows, unflattenQuestionTable } from './unflattenQuestionTable';
