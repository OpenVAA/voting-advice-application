import { isPlainObject } from '../../utils/isPlainObject';
import { getPath, isEqualJson, setPath } from '../questionInterchangePaths';
import type { InterchangeIssue } from '../questionInterchangeErrors';
import type { QuestionTablePathValue } from '../questionInterchangePaths';
import type { ReadContext } from './readTable';

/** The `conflicting_value` issue of a column giving a value its JSON cell, or an earlier column, gives differently. */
export function conflict(row: number, column: string, cell: string): InterchangeIssue {
  return { code: 'conflicting_value', path: [], row, column, params: { column, cell, path: column } };
}

/**
 * Fold the dotted values of a row into a copy of its item, in header order.
 *
 * A choice value goes into the choice of the row's `choices` cell whose `String(id)` is the column's id: there is none, `unknown_choice_id` in document mode and nothing in patch mode, where the import resolves the id against the stored choices; two choices share it, `conflicting_value`. An object value is written at its path into the row's JSON cell. A value the item already holds differently, or a path through a value that is not an object, is `conflicting_value`.
 * @returns The folded item, its issues and the column of each document path it set.
 */
export function foldPaths(
  item: Record<string, unknown>,
  paths: ReadonlyArray<QuestionTablePathValue>,
  row: number,
  mode: ReadContext['mode'] = 'document'
): { item: Record<string, unknown>; issues: Array<InterchangeIssue>; columns: Map<string, string> } {
  const folded: Record<string, unknown> = { ...item };
  const issues: Array<InterchangeIssue> = [];
  const columns = new Map<string, string>();
  const choices = Array.isArray(item.choices)
    ? item.choices.map((choice: unknown) => (isPlainObject(choice) ? { ...choice } : choice))
    : undefined;
  for (const value of paths) {
    if (value.root === 'choices') {
      const indices = (choices ?? []).flatMap((choice, index) =>
        isPlainObject(choice) && String(choice.id) === value.choiceId ? [index] : []
      );
      if (!indices.length) {
        if (mode === 'document')
          issues.push({
            code: 'unknown_choice_id',
            path: [],
            row,
            column: value.column,
            params: { id: String(value.choiceId) }
          });
        continue;
      }
      const choice = choices?.[indices[0]] as Record<string, unknown>;
      if (indices.length > 1 || !foldChoice(choice, value)) {
        issues.push(conflict(row, value.column, 'choices'));
        continue;
      }
      columns.set(['choices', indices[0], ...value.path.slice(1)].join('.'), value.column);
      continue;
    }
    const base = folded[value.root];
    if ((base !== undefined && !isPlainObject(base)) || pathConflicts(base ?? {}, value.path, value.value)) {
      issues.push(conflict(row, value.column, value.root));
      continue;
    }
    folded[value.root] = setPath((base ?? {}) as Record<string, unknown>, value.path, value.value);
    columns.set([value.root, ...value.path].join('.'), value.column);
  }
  if (choices) folded.choices = choices;
  return { item: folded, issues, columns };
}

/** Write a choice value into a choice, answering `false` when the choice already holds it differently. */
function foldChoice(choice: Record<string, unknown>, value: QuestionTablePathValue): boolean {
  if (value.key === 'normalizableValue') {
    if (choice.normalizableValue !== undefined && choice.normalizableValue !== value.value) return false;
    choice.normalizableValue = value.value;
    return true;
  }
  const label = choice.label;
  const locale = value.locale as string;
  if (label !== undefined && !isPlainObject(label)) return false;
  const existing = label && Object.hasOwn(label, locale) ? label[locale] : undefined;
  if (existing !== undefined && existing !== value.value) return false;
  choice.label = { ...label, [locale]: value.value };
  return true;
}

/** Whether a path value disagrees with an object: the object holds another value there, or a step on the way is not an object. */
function pathConflicts(object: unknown, path: ReadonlyArray<string>, value: unknown): boolean {
  let current = object;
  for (const key of path.slice(0, -1)) {
    if (!isPlainObject(current)) return true;
    if (!Object.hasOwn(current, key)) return false;
    current = current[key];
  }
  if (!isPlainObject(current)) return true;
  const existing = getPath(current, path.slice(-1));
  return existing !== undefined && !isEqualJson(existing, value);
}
