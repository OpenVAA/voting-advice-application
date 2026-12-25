import { decimalComma, decodeCell, INTEGER_PATTERN, itemColumn } from './columns';
import { conflict } from './foldPaths';
import { isPlainObject } from '../../../utils/isPlainObject';
import { INTERCHANGE_CLEAR_TOKEN, isClearToken, isNearClearToken, restoreCell } from '../clear';
import type { InterchangeIssue } from '../errors';
import type { InterchangeCodec } from '../fields';
import type { InterchangeDottedColumn, InterchangePathValue } from '../paths';
import type { Decoded, ItemColumn, NamedColumn, TableLayout, TableNotice } from './columns';
import type { HeaderColumn, ReadContext } from './readTable';

/**
 * The reader of one data row of the table form.
 */

/** A filled cell of a localized field, with its header text as `column`. */
type LocalizedCell = { field: string; locale: string; value: string; column: string };

/** The filled cells of the numbered records, by the list's field and the record's index. */
type RecordCells = Map<string, Map<number, Array<{ member: string; value: unknown; column: string }>>>;

/** A filled cell of an answer or its comment, with its header text as `column`. */
type AnswerCell = Extract<NamedColumn, { kind: 'answer' }> & { value: string; column: string };

/**
 * One data row read into an item, with its version, its issues, its notices, the column of each key it set and the values of its dotted columns.
 *
 * A text, localized or choice-label cell is restored first. A cell that is exactly the clear token, unescaped, is the token in patch mode in an item, localized or choice-label column, also in a JSON column, where it is checked before the JSON parse, and `clear_not_allowed` in document mode and in any other dotted column; a near miss of it is `near_clear_token` in patch mode. A localized cell is merged into the item's localized value, which a JSON column of the field may also give. The filled values of a numbered record become an entry of the item's list, whose records keep the order of their numbers; an answer's cell is kept as the text it holds. The clear token is read in both.
 */
export function decodeRow(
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
  const localized: Array<LocalizedCell> = [];
  const paths: Array<InterchangePathValue> = [];
  const records: RecordCells = new Map();
  const answers: Array<AnswerCell> = [];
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
    if (column.kind === 'kind' || column.kind === 'dropped') return;
    if (column.kind === 'version') {
      if (cell === '') return;
      if (INTEGER_PATTERN.test(cell)) version = parseInt(cell, 10);
      else issues.push({ code: 'invalid_integer', path: ['version'], row, column: text });
      return;
    }
    const { codec, kinds } = cellColumn(layout, column);
    const admitted = kinds.includes(kind);
    if (cell === '') {
      const empty = admitted ? emptyCell(column, text) : undefined;
      if (empty) emptyCells.push(empty);
      return;
    }
    if (!admitted) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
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

  issues.push(
    ...mergeLocalized(item, localized, keyColumns, row),
    ...mergeRecords(item, records, keyColumns, row),
    ...mergeAnswers(item, answers, keyColumns, row)
  );
  const named = new Set(paths.flatMap(({ choiceId }) => (choiceId === undefined ? [] : [choiceId])));
  if (Array.isArray(item.choices))
    for (const choice of item.choices) if (isPlainObject(choice)) named.add(String(choice.id));
  const empty = emptyCells.flatMap(({ text, choiceId }) =>
    choiceId === undefined || named.has(choiceId) ? [text] : []
  );
  return { item, version, issues, notices, columns: keyColumns, paths, empty };
}

/** Merge the localized cells of a row into its item and note the column of each. A value the item's JSON cell gives differently is a conflict. */
function mergeLocalized(
  item: Record<string, unknown>,
  localized: ReadonlyArray<LocalizedCell>,
  keyColumns: Map<string, string>,
  row: number
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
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
  return issues;
}

/** Give a row's item its lists of records, in the order of their numbers, and note the column of each value. A list the item's JSON cell also gives is a conflict. */
function mergeRecords(
  item: Record<string, unknown>,
  records: RecordCells,
  keyColumns: Map<string, string>,
  row: number
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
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
  return issues;
}

/** Merge the answer cells of a row into its item and note the column of each. An answer the item's JSON cell also gives is a conflict. */
function mergeAnswers(
  item: Record<string, unknown>,
  answers: ReadonlyArray<AnswerCell>,
  keyColumns: Map<string, string>,
  row: number
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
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
  return issues;
}

/** The item column that tells how a column's cells are read and which kinds of row have them. */
function cellColumn(layout: TableLayout, column: NamedColumn): ItemColumn {
  switch (column.kind) {
    case 'item':
      return itemColumn(layout, column.column);
    case 'path':
      return itemColumn(layout, column.dotted.root);
    case 'record':
      return layout.records.get(column.field)!.get(column.member)!;
    default:
      return itemColumn(layout, column.field);
  }
}

/** The entry of an empty cell in a row's `empty` list, or `undefined` for a column the list never names. */
function emptyCell(column: NamedColumn, text: string): { text: string; choiceId?: string } | undefined {
  switch (column.kind) {
    case 'item':
      return column.column === 'external_id' ? undefined : { text: column.column };
    case 'localized':
      return { text: `${column.field}.${column.locale}` };
    case 'path':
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
