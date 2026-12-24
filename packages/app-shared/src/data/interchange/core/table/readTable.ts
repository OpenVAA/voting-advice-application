import { decimalComma, decodeCell, INTEGER_PATTERN, itemColumn, namedColumn, REQUIRED_COLUMNS } from './columns';
import { conflict, foldPaths } from './foldPaths';
import { supportedLocaleCodes } from '../../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../../utils/isPlainObject';
import { INTERCHANGE_CLEAR_TOKEN, isClearToken, isNearClearToken, restoreCell } from '../clear';
import { isSafePathKey } from '../paths';
import type { CsvDelimiter } from '../../../../utils/csv';
import type { InterchangeIssue } from '../errors';
import type { InterchangeCodec } from '../fields';
import type { InterchangeDottedColumn, InterchangePathValue } from '../paths';
import type { Decoded, NamedColumn, TableLayout, TableNotice, TableRowsOptions } from './columns';

/**
 * The header and row reader of the table form: every check that needs no folding, in both modes.
 */

/** A column of a read header; `dropped` is a localized or choice-label column of an unserved locale in patch mode. */
type HeaderColumn = NamedColumn | { kind: 'version' } | { kind: 'kind' } | { kind: 'dropped' };

/** How a table is read: its mode and its file's delimiter. */
export type ReadContext = {
  mode: 'document' | 'patch';
  delimiter: CsvDelimiter | undefined;
  rowIssues?: TableRowsOptions['rowIssues'];
};

/** One data row read: the item from its own cells, the values of its dotted columns apart, and the column of each key path. */
type RowRead = {
  kind: string;
  row: number;
  item: Record<string, unknown>;
  columns: Map<string, string>;
  paths: Array<InterchangePathValue>;
  empty: Array<string>;
};

/** A whole table read, before any folding: the rows, the version and the notices, or the issues that refuse it. */
type TableRead =
  | {
      success: true;
      rows: Array<RowRead>;
      version: number;
      notices: Array<TableNotice>;
      issues: Array<InterchangeIssue>;
    }
  | { success: false; issues: Array<InterchangeIssue> };

/** Read the header and every data row of a format's table, with the checks of both modes that need no folding. */
export function readTable(
  layout: TableLayout,
  rows: ReadonlyArray<ReadonlyArray<string>>,
  locales: ReadonlyArray<string>,
  context: ReadContext
): TableRead {
  const [headerRow = [], ...dataRows] = rows;
  const header = readHeader(layout, headerRow, locales, context.mode);
  if (!header.success) return { success: false, issues: header.issues };

  const notices: Array<TableNotice> = [];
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
    if (!layout.kinds.includes(kindCell)) {
      issues.push({ code: 'unknown_kind', path: [], row, column: 'kind', params: { kind: kindCell } });
      return;
    }
    const decoded = decodeRow(layout, cells, header.columns, headerRow, kindCell, row, context);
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
  layout: TableLayout,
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
    const column = headerColumn(layout, text);
    if (!column) {
      issues.push({ code: 'unknown_column', path: [], column: text });
      continue;
    }
    if (!isSafeColumn(column)) {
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

/** Whether a column names no key that could reach an object's prototype. */
function isSafeColumn(column: HeaderColumn): boolean {
  if (column.kind === 'answer') return isSafePathKey(column.question);
  return column.kind !== 'path' || column.dotted.choiceId !== undefined || column.dotted.path.every(isSafePathKey);
}

/** The locale a localized, choice-label or comment column names, if any. */
function columnLocale(column: HeaderColumn): string | undefined {
  if (column.kind === 'localized' || column.kind === 'answer') return column.locale;
  if (column.kind === 'path' && column.dotted.choiceId !== undefined && column.dotted.key === 'label')
    return column.dotted.locale;
  return undefined;
}

/** What a header text names, or `undefined` for a column the table does not know. */
function headerColumn(layout: TableLayout, text: string): HeaderColumn | undefined {
  if (text === 'format_version') return { kind: 'version' };
  if (text === 'kind') return { kind: 'kind' };
  return namedColumn(layout, text);
}

/**
 * One data row read into an item, with its version, its issues, its notices, the column of each key it set and the values of its dotted columns.
 *
 * A text, localized or choice-label cell is restored first. A cell that is exactly the clear token, unescaped, is the token in patch mode in an item, localized or choice-label column, also in a JSON column, where it is checked before the JSON parse, and `clear_not_allowed` in document mode and in any other dotted column; a near miss of it is `near_clear_token` in patch mode. A localized cell is merged into the item's localized value, which a JSON column of the field may also give. The filled values of a numbered record become an entry of the item's list, whose records keep the order of their numbers; an answer's cell is kept as the text it holds. The clear token is read in both.
 */
function decodeRow(
  layout: TableLayout,
  cells: ReadonlyArray<string>,
  columns: ReadonlyArray<HeaderColumn>,
  headerRow: ReadonlyArray<string>,
  kind: string,
  row: number,
  context: ReadContext
): {
  item: Record<string, unknown>;
  version: number | undefined;
  issues: Array<InterchangeIssue>;
  notices: Array<TableNotice>;
  columns: Map<string, string>;
  paths: Array<InterchangePathValue>;
  empty: Array<string>;
} {
  const item: Record<string, unknown> = {};
  const emptyCells: Array<{ text: string; choiceId?: string }> = [];
  const keyColumns = new Map<string, string>();
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<TableNotice> = [];
  const localized: Array<{ field: string; locale: string; value: string; column: string }> = [];
  const paths: Array<InterchangePathValue> = [];
  const records = new Map<string, Map<number, Array<{ member: string; value: unknown; column: string }>>>();
  const answers: Array<Extract<NamedColumn, { kind: 'answer' }> & { value: string; column: string }> = [];
  let version: number | undefined;

  /** The issue refusing a cell that is the clear token or a near miss of it, or `undefined` when the cell is neither or the token is read. */
  function tokenIssue(cell: string, column: string, clearable: boolean): InterchangeIssue | undefined {
    if (isClearToken(cell))
      return context.mode === 'document' || !clearable
        ? { code: 'clear_not_allowed', path: [], row, column }
        : undefined;
    if (context.mode === 'patch' && isNearClearToken(cell))
      return { code: 'near_clear_token', path: [], row, column, params: { token: INTERCHANGE_CLEAR_TOKEN } };
    return undefined;
  }

  /** A number cell, with the decimal comma of a `;` file noted, or the code refusing it. */
  function numberCell(cell: string, column: string): Decoded {
    const commaNumber = context.delimiter === ';' ? decimalComma(cell) : undefined;
    if (commaNumber === undefined) return decodeCell(cell, 'number');
    notices.push({ code: 'decimalComma', row, column, params: { value: cell, number: commaNumber } });
    return { value: commaNumber };
  }

  /** A cell read by its column's codec, the clear token included. */
  function codecCell(cell: string, codec: InterchangeCodec, column: string): Decoded {
    if (isClearToken(cell)) return { value: INTERCHANGE_CLEAR_TOKEN };
    if (codec === 'number') return numberCell(cell, column);
    return decodeCell(codec === 'text' ? restoreCell(cell) : cell, codec);
  }

  columns.forEach((column, index) => {
    const cell = cells[index];
    const text = headerRow[index];
    if (cell === '') {
      const empty = emptyCell(layout, column, text, kind);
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
      if (!itemColumn(layout, column.field).kinds.includes(kind)) {
        issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
        return;
      }
      const refusal = tokenIssue(cell, text, true);
      if (refusal) issues.push(refusal);
      else localized.push({ field: column.field, locale: column.locale, value: restoreCell(cell), column: text });
      return;
    }
    if (column.kind === 'path') {
      const { dotted } = column;
      if (!itemColumn(layout, dotted.root).kinds.includes(kind)) {
        issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
        return;
      }
      const isChoice = dotted.choiceId !== undefined;
      const isLabel = isChoice && dotted.key === 'label';
      const refusal = tokenIssue(cell, text, isLabel);
      if (refusal) {
        issues.push(refusal);
        return;
      }
      const decoded: Decoded = isLabel
        ? { value: isClearToken(cell) ? INTERCHANGE_CLEAR_TOKEN : restoreCell(cell) }
        : isChoice
          ? numberCell(cell, text)
          : decodeCell(cell, 'json');
      if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
      else paths.push(pathValue(dotted, decoded.value, text));
      return;
    }
    const { codec, kinds } =
      column.kind === 'record'
        ? layout.records.get(column.field)!.get(column.member)!
        : itemColumn(layout, column.kind === 'answer' ? column.field : column.column);
    if (!kinds.includes(kind)) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
      return;
    }
    const refusal = tokenIssue(cell, text, true);
    if (refusal) {
      issues.push(refusal);
      return;
    }
    if (column.kind === 'answer') {
      answers.push({ ...column, value: isClearToken(cell) ? cell : restoreCell(cell), column: text });
      return;
    }
    const decoded = codecCell(cell, codec, text);
    if ('code' in decoded) issues.push({ code: decoded.code, path: [], row, column: text });
    else if (column.kind === 'record') {
      const list = records.get(column.field) ?? new Map();
      records.set(column.field, list);
      list.set(column.index, [
        ...(list.get(column.index) ?? []),
        { member: column.member, value: decoded.value, column: text }
      ]);
    } else {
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
  for (const [field, list] of records) {
    const filled = [...list].sort(([a], [b]) => a - b).map(([, values]) => values);
    if (item[field] !== undefined) {
      issues.push(conflict(row, filled[0][0].column, field));
      continue;
    }
    item[field] = filled.map((values) => Object.fromEntries(values.map(({ member, value }) => [member, value])));
    filled.forEach((values, position) => {
      for (const { member, column } of values) keyColumns.set(`${field}.${position}.${member}`, column);
    });
  }
  for (const { field, question, locale, value, column } of answers) {
    const base = item[field] ?? {};
    const answer = isPlainObject(base) && Object.hasOwn(base, question) ? base[question] : {};
    const info = isPlainObject(answer) ? (answer.info ?? {}) : undefined;
    if (
      !isPlainObject(base) ||
      !isPlainObject(answer) ||
      (locale === undefined ? 'value' in answer : !isPlainObject(info))
    ) {
      issues.push(conflict(row, column, field));
      continue;
    }
    item[field] = {
      ...base,
      [question]:
        locale !== undefined
          ? { ...answer, info: { ...(info as Record<string, unknown>), [locale]: value } }
          : isClearToken(value)
            ? value
            : { ...answer, value }
    };
    keyColumns.set(`${field}.${question}${locale === undefined ? '' : `.info.${locale}`}`, column);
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
  layout: TableLayout,
  column: HeaderColumn,
  text: string,
  kind: string
): { text: string; choiceId?: string } | undefined {
  switch (column.kind) {
    case 'item':
      return column.column !== 'external_id' && itemColumn(layout, column.column).kinds.includes(kind)
        ? { text: column.column }
        : undefined;
    case 'localized':
      return itemColumn(layout, column.field).kinds.includes(kind)
        ? { text: `${column.field}.${column.locale}` }
        : undefined;
    case 'path':
      if (!itemColumn(layout, column.dotted.root).kinds.includes(kind)) return undefined;
      return { text, choiceId: column.dotted.choiceId };
    default:
      return undefined;
  }
}

/** The value of a dotted cell, with what its column names. */
function pathValue(dotted: InterchangeDottedColumn, value: unknown, column: string): InterchangePathValue {
  if (dotted.choiceId === undefined) return { root: dotted.root, path: dotted.path, value, column };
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
