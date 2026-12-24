import { foldPaths } from './foldPaths';
import { readTable } from './readTable';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import { parseQuestionInterchange } from '../parseQuestionInterchange';
import { QUESTION_INTERCHANGE_FORMAT } from '../questionInterchange.schema';
import type { ParseQuestionInterchangeOptions } from '../parseQuestionInterchange';
import type { InterchangeIssue } from '../questionInterchangeErrors';
import type {
  QuestionTableKind,
  QuestionTableOptions,
  QuestionTableParseResult,
  QuestionTableRowsOptions,
  QuestionTableRowsResult
} from './columns';

/** Where an item of the unflattened document came from: its row and the column of each key path it set, as dot-joined document paths. */
type ItemSource = { row: number; columns: ReadonlyMap<string, string> };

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
  const locales = options.locales ?? supportedLocaleCodes();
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
  const locales = options.locales ?? supportedLocaleCodes();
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
  const column = columnOfPath(rest, (key) => source.columns.get(key));
  return column ? { ...issue, row: source.row, column } : { ...issue, row: source.row };
}

/**
 * The column of an issue path relative to its item: the column of its longest prefix that `columnOf` knows, as a dot-joined key, or else its first segment when that is a key.
 * @param path - The issue path relative to its item.
 * @param columnOf - The column that set a dot-joined key path, if any.
 */
export function columnOfPath(
  path: ReadonlyArray<string | number>,
  columnOf: (key: string) => string | undefined
): string | undefined {
  let column: string | undefined;
  for (let length = path.length; length > 0 && column === undefined; length--)
    column = columnOf(path.slice(0, length).join('.'));
  if (column === undefined && typeof path[0] === 'string') column = path[0];
  return column;
}
