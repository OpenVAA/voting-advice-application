import {
  decimalComma,
  decodeCell,
  DOTTED_KINDS,
  INTEGER_PATTERN,
  isItemColumn,
  ITEM_COLUMNS,
  LOCALIZED_COLUMN_PATTERN,
  REQUIRED_COLUMNS
} from './columns';
import { conflict, foldPaths } from './foldPaths';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../utils/isPlainObject';
import {
  isClearToken,
  isNearClearToken,
  QUESTION_INTERCHANGE_CLEAR_TOKEN,
  restoreCell
} from '../questionInterchangeClear';
import { isSafePathKey, parseDottedColumn } from '../questionInterchangePaths';
import type { CsvDelimiter } from '../../../utils/csv';
import type { InterchangeIssue } from '../questionInterchangeErrors';
import type { QuestionTableDottedColumn, QuestionTablePathValue } from '../questionInterchangePaths';
import type {
  Decoded,
  ItemColumn,
  LocalizedField,
  QuestionTableKind,
  QuestionTableNotice,
  QuestionTableRowsOptions
} from './columns';

/**
 * The header and row reader of the table form: every check that needs no folding, in both modes.
 */

/** A column of a read header; `dropped` is a localized or choice-label column of an unserved locale in patch mode. */
type HeaderColumn =
  | { kind: 'version' }
  | { kind: 'kind' }
  | { kind: 'item'; column: ItemColumn }
  | { kind: 'localized'; field: LocalizedField; locale: string }
  | { kind: 'path'; dotted: QuestionTableDottedColumn }
  | { kind: 'dropped' };

/** How a table is read: its mode and its file's delimiter. */
export type ReadContext = {
  mode: 'document' | 'patch';
  delimiter: CsvDelimiter | undefined;
  rowIssues?: QuestionTableRowsOptions['rowIssues'];
};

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

/** Read the header and every data row, with the checks of both modes that need no folding. */
export function readTable(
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
  const supported = supportedLocaleCodes();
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
