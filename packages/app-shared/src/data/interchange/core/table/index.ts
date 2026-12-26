/**
 * The table form of an interchange format, which CSV and spreadsheet files share: one header row, then one row per item, the rows of one collection before those of the next, told apart by the `kind` column.
 *
 * Columns: the leading fixed columns, then one column `<field>.<locale>` per localized field and locale, then the trailing fixed columns, each followed by its dotted-path columns (`choices.<id>.label.<locale>`, `choices.<id>.normalizableValue`, `<field>.<key>…` of a JSON object field; see `paths`). A list of records has one column `<field>.<n>.<key>` per value, its records numbered from 1; answers have `<field>.<question>` and `<field>.<question>.info.<locale>`, whose cells are read as text. The expansion of a flatten (`default`, `all`, `none`) chooses which values get columns of their own; the reader takes any mix of JSON cells and dotted columns, folds each dotted value into its JSON cell and refuses a value given twice differently. A choice-label cell is text; a `normalizableValue` cell a number; a leaf cell of a JSON object a JSON value, so its type survives. Cells: an empty cell is an absent key; every value that is not a scalar is one JSON cell; a boolean is `true` or `false` in any letter case; a number is a finite decimal number, with an optional fraction and exponent (`0.5`, `.5`, `1e-7`), or with a decimal comma (`2,5`) in a `;`-delimited file; the format version is a whole number `-?\d+` only; ids and external ids stay text. Only the non-empty `format_version` cells carry the version, and they must agree. A table read back goes through the same strict parse as a JSON document, each issue carrying its 1-based data row and the header text of its column. The round trip is lossless on canonical documents; JSON stays the only lossless form of input that is not canonical.
 *
 * Text and localized cells are written through `neutraliseCell` and read through `restoreCell`, so a spreadsheet program never runs a stored text as a formula and the round trip stays exact. A cell holding exactly the clear token `#CLEAR`, unescaped, is a clear in patch mode and `clear_not_allowed` in document mode; an escaped `'#CLEAR` is the text `#CLEAR` in both.
 */

export type {
  TableExpansion,
  TableLayout,
  TableNotice,
  TableOptions,
  TableParseResult,
  TableRowRead,
  TableRowsOptions,
  TableRowsResult
} from './columns';
export { decodeTextList, encodeTextList, namedColumn } from './columns';
export { flattenTable } from './flattenTable';
export { readTableRows, unflattenTable } from './unflattenTable';
