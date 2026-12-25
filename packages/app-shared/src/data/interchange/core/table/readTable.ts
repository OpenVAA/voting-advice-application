import { namedColumn, REQUIRED_COLUMNS } from './columns';
import { decodeRow } from './decodeRow';
import { foldPaths } from './foldPaths';
import { supportedLocaleCodes } from '../../../../settings/supportedLocaleCodes';
import { isSafePathKey } from '../paths';
import type { CsvDelimiter } from '../../../../utils/csv';
import type { InterchangeIssue } from '../errors';
import type { InterchangePathValue } from '../paths';
import type { NamedColumn, TableLayout, TableNotice, TableRowsOptions } from './columns';

/**
 * The header and row reader of the table form: every check that needs no folding, in both modes.
 */

/** A column of a read header; `dropped` is a localized or choice-label column of an unserved locale in patch mode. */
export type HeaderColumn = NamedColumn | { kind: 'version' } | { kind: 'kind' } | { kind: 'dropped' };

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
