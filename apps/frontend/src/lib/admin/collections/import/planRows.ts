import { INTERCHANGE_CLEAR_TOKEN, namedColumn } from '@openvaa/app-shared';
import { isEmptyValue } from './importValues';
import type { ImportPathValue, ImportSource, InterchangeFormat } from '@openvaa/app-shared';
import type { FieldRef, RecordPairs } from './fieldChanges';
import type { ImportIssue, ImportNotice, ImportPlanRow, ImportStoredItem } from './importPlan.type';
import type { ImportItem } from './importValues';

/**
 * The working rows of an import's planner, which the planner and a collection's own rules write into, and what both do with them: locating an issue in the file and adding the notices of a row's cells.
 */

/**
 * A row while it is planned.
 * - `row`: the plan row being built.
 * - `collection`: the name of its collection, which its issue paths name.
 * - `patchItem`, `paths`: what the file gave; empty for a row the import creates by itself.
 * - `stored`: the stored item with its version, absent for a create.
 * - `merged`: the item after the merge, which a collection's own rules may complete.
 * - `cleared`: the values the clear token removed.
 * - `meaningChanged`: set by the rules on a row to confirm whose change the database refuses unless the write says it was confirmed.
 * - `recordPairs`: for each list of records the rules merged, the place of each record among the stored ones.
 */
export type PlanningRow = {
  row: ImportPlanRow;
  collection: string;
  patchItem: ImportItem;
  paths: ReadonlyArray<ImportPathValue>;
  stored?: ImportStoredItem;
  merged: ImportItem;
  cleared: ReadonlyArray<string>;
  meaningChanged?: boolean;
  recordPairs?: RecordPairs;
};

/** An issue with its path relative to the item. */
export type ItemIssue = {
  code: ImportIssue['code'];
  path: ReadonlyArray<string | number>;
  column?: string;
  params?: object;
};

/** An external id of digits only. */
const DIGITS = /^\d+$/;

/**
 * Locate an issue in the file. A value the file gave carries its JSON path and, in a table, its row and column; a value that comes from the stored row carries the item's path and row alone, or the column of `decidingKey` when the file changed it, which is then what made the stored value invalid.
 * @param issue - The issue, its path relative to the item.
 * @param planned - The row it concerns.
 * @param options - `fromFile`: whether the value is known to come from the file; otherwise it is when the row is a create or the file gave its key. `decidingKey`: the key whose change can make a stored value invalid.
 * @returns The located issue.
 */
export function locateIssue(
  issue: ItemIssue,
  planned: PlanningRow,
  { fromFile = false, decidingKey }: { fromFile?: boolean; decidingKey?: string } = {}
): ImportIssue {
  const { source } = planned.row;
  const { patchItem, paths } = planned;
  const base: Array<string | number> = source ? [planned.collection, source.position] : [planned.collection];
  const row = source?.row === undefined ? {} : { row: source.row };
  const params = issue.params ? { params: issue.params } : {};
  const column = issue.column ?? (source ? columnOf(issue.path, source, paths) : undefined);
  const key = issue.path[0];
  const given =
    fromFile ||
    !planned.stored ||
    column !== undefined ||
    (typeof key === 'string' && (Object.hasOwn(patchItem, key) || paths.some(({ root }) => root === key)));
  if (given)
    return {
      code: issue.code,
      path: [...base, ...issue.path],
      ...row,
      ...(column === undefined ? {} : { column }),
      ...params
    } as ImportIssue;
  if (decidingKey !== undefined && Object.hasOwn(patchItem, decidingKey)) {
    const decidingColumn = source?.columns[decidingKey];
    return {
      code: issue.code,
      path: [...base, decidingKey],
      ...row,
      ...(decidingColumn === undefined ? {} : { column: decidingColumn }),
      ...params
    } as ImportIssue;
  }
  return { code: issue.code, path: base, ...row, ...params } as ImportIssue;
}

/**
 * Add the notices of the rows' cells: `emptyOverStored` for each empty cell over a non-empty stored value the clear token could remove, with the token, and `digitsId` for a new external id of digits only that a stored one equals apart from leading zeros.
 * @param format - The import's format.
 * @param rows - The planning rows.
 * @param storedItems - The stored rows by collection.
 * @param defaultLocale - The locale a plain-text choice label is read in.
 */
export function addCellNotices(
  format: InterchangeFormat,
  rows: ReadonlyArray<PlanningRow>,
  storedItems: Readonly<Record<string, ReadonlyArray<ImportStoredItem>>>,
  defaultLocale: string
): void {
  /** The stored external ids of digits only, by collection and without their leading zeros. */
  const digitIds = new Map(
    Object.entries(storedItems).map(([name, items]) => {
      const ids = items.map(({ item }) => String(item.external_id)).filter((id) => DIGITS.test(id));
      return [name, new Map(ids.reverse().map((id) => [withoutZeros(id), id]))];
    })
  );
  for (const planned of rows) {
    const { source, externalId } = planned.row;
    if (planned.stored && source)
      for (const entry of source.empty) {
        const notice = emptyOverStored(format, entry, planned, defaultLocale);
        if (notice) planned.row.notices.push(source.row === undefined ? notice : { ...notice, column: entry });
      }
    if (!planned.stored && DIGITS.test(externalId)) {
      const stored = digitIds.get(planned.collection)?.get(withoutZeros(externalId));
      if (stored !== undefined) planned.row.notices.push({ code: 'digitsId', params: { id: externalId, stored } });
    }
  }
}

/** The `emptyOverStored` notice of one empty cell, or `undefined` when the stored value is empty or the token cannot clear it. */
function emptyOverStored(
  { collections, table }: InterchangeFormat,
  entry: string,
  { collection, paths, stored }: PlanningRow,
  defaultLocale: string
): ImportNotice | undefined {
  const item = stored?.item;
  if (!item || paths.some(({ root }) => root === entry)) return undefined;
  function noticeOf(ref: FieldRef): ImportNotice {
    return { code: 'emptyOverStored', params: { ref, token: INTERCHANGE_CLEAR_TOKEN } };
  }
  const column = namedColumn(table, entry);
  if (column?.kind === 'localized') {
    const { field, locale } = column;
    return hasText((item[field] as ImportItem | undefined)?.[locale])
      ? noticeOf({ at: 'locale', field, locale })
      : undefined;
  }
  if (column?.kind === 'path') {
    const { dotted } = column;
    if (dotted.choiceId === undefined || dotted.key !== 'label') return undefined;
    const { choiceId, locale } = dotted;
    const choices = Array.isArray(item.choices) ? (item.choices as Array<ImportItem>) : [];
    const text = choices.find((choice) => choice.id === choiceId)?.label;
    const value =
      typeof text === 'string' ? (locale === defaultLocale ? text : undefined) : (text as ImportItem)?.[locale];
    return hasText(value) ? noticeOf({ at: 'choiceLabel', choiceId, locale }) : undefined;
  }
  return collections[collection].clearableKeys.includes(entry) && !isEmptyValue(item[entry])
    ? noticeOf({ at: 'field', field: entry })
    : undefined;
}

/** The table column a value at an item path came from: the column of the longest part of its path, its dotted column or its key's column. */
function columnOf(
  path: ReadonlyArray<string | number>,
  source: ImportSource,
  paths: ReadonlyArray<ImportPathValue>
): string | undefined {
  const text = path.map(String);
  const [key] = text;
  if (key === undefined) return undefined;
  for (let length = text.length; length > 1; length--) {
    const part = text.slice(0, length).join('.');
    if (Object.hasOwn(source.columns, part)) return source.columns[part];
  }
  const dotted = paths.find((entry) => {
    const full = [entry.root, ...entry.path];
    const length = Math.min(full.length, text.length);
    return full.slice(0, length).every((segment, index) => segment === text[index]);
  });
  if (dotted) return dotted.column;
  return Object.hasOwn(source.columns, key) ? source.columns[key] : undefined;
}

/** Digits without their leading zeros. */
function withoutZeros(digits: string): string {
  return digits.replace(/^0+/, '');
}

/** Whether a value is a non-blank text. */
function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim() !== '';
}
