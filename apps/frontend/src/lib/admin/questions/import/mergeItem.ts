import {
  defineKey,
  isClearToken,
  isPlainObject,
  isSafePathKey,
  QUESTION_TABLE_LOCALIZED_FIELDS,
  setPath
} from '@openvaa/app-shared';
import { isEmptyValue } from '#lib/admin/questions/import/importValues.ts';
import type {
  CategoryPatch,
  InterchangeCategory,
  InterchangeChoice,
  InterchangeIssue,
  InterchangeQuestion,
  QuestionPatch,
  QuestionTablePathValue
} from '@openvaa/app-shared';
import type { FieldRef } from '#lib/admin/questions/import/fieldChanges.ts';
import type { ImportItem } from '#lib/admin/questions/import/importValues.ts';

/**
 * The question import's merge of one patch item with the item as stored, the same in the browser and on the server. It applies the semantics that `QuestionImportPatchSchema` documents.
 *
 * - An absent key, an empty text, an empty list and an empty object never change a stored value.
 * - The clear token removes a value, or one locale of a localized value or of a choice label.
 * - `name`, `short_name` and `info` merge per locale.
 * - `custom_data` and `settings` merge key by key, so keys the file does not carry, such as the admin app's job keys, survive.
 * - A `choices` cell gives the structure: the ids, their order and the values. Each choice keeps the label of the stored choice with the same id, with the cell's label merged into it per locale.
 * - A dotted value sets one nested value: a choice's label locale or value, matched by its id, or one key path of `custom_data`, `settings` or `color`.
 * - Every other key is replaced. `draft` and `sort_order` are left as stored, because the import's planner decides them.
 *
 * The merged item is not validated here; the planner runs it through the document schemas.
 */

/** A merged question. A create may still lack its type or category, which the document schema then refuses. */
export type MergedQuestion = Omit<InterchangeQuestion, 'type' | 'category'> &
  Partial<Pick<InterchangeQuestion, 'type' | 'category'>>;

/** A clear the planner may turn into a notice: the token cleared a value or locale that was already empty. */
export type MergeNoticeCandidate = {
  code: 'clearOnEmptyStored';
  /** The cleared value. */
  ref: FieldRef;
  /** The header text of the column that held the token, when the file is a table. */
  column?: string;
};

/**
 * The result of a merge.
 * - `merged`: the item after the merge.
 * - `cleared`: the values the clear token removed, each as an item key, `<field>.<locale>` or `choices.<id>.label.<locale>`.
 * - `issues`: dotted values that could not be applied.
 * - `noticeCandidates`: clears of values that were already empty.
 */
export type MergeResult<TItem> = {
  merged: TItem;
  cleared: Array<string>;
  issues: Array<InterchangeIssue>;
  noticeCandidates: Array<MergeNoticeCandidate>;
};

/** What a merge reads besides the items. */
export type MergeOptions = {
  /** The locale a plain-text stored choice label is read in. */
  defaultLocale: string;
};

/** The objects merged key by key. */
const MERGED_OBJECT_KEYS: ReadonlyArray<string> = ['custom_data', 'settings'];

/** The keys the planner decides, which the merge leaves as stored. */
const PLANNER_KEYS: ReadonlyArray<string> = ['external_id', 'draft', 'sort_order'];

/** The dotted roots a category has no value for. */
const QUESTION_ONLY_ROOTS: ReadonlyArray<string> = ['choices', 'settings'];

/**
 * Merge a category patch with the stored category.
 * @param stored - The stored category in its interchange form, or `undefined` for a create, which merges onto an empty base.
 * @param patch - The patch item.
 * @param paths - The item's dotted values.
 * @param sourceColumns - The header text of the column of each key and localized key the item came from (`ImportSource.columns`).
 * @param options - The default locale.
 * @returns The merged category, what was cleared, the issues and the notice candidates.
 */
export function mergeCategory(
  stored: InterchangeCategory | undefined,
  patch: CategoryPatch,
  paths: ReadonlyArray<QuestionTablePathValue>,
  sourceColumns: Readonly<Record<string, string>>,
  options: MergeOptions
): MergeResult<InterchangeCategory> {
  return mergeItem(stored, patch, paths, sourceColumns, options, 'category') as MergeResult<InterchangeCategory>;
}

/**
 * Merge a question patch with the stored question.
 * @param stored - The stored question in its interchange form, or `undefined` for a create, which merges onto an empty base.
 * @param patch - The patch item.
 * @param paths - The item's dotted values.
 * @param sourceColumns - The header text of the column of each key and localized key the item came from (`ImportSource.columns`).
 * @param options - The default locale.
 * @returns The merged question, what was cleared, the issues and the notice candidates.
 */
export function mergeQuestion(
  stored: InterchangeQuestion | undefined,
  patch: QuestionPatch,
  paths: ReadonlyArray<QuestionTablePathValue>,
  sourceColumns: Readonly<Record<string, string>>,
  options: MergeOptions
): MergeResult<MergedQuestion> {
  return mergeItem(stored, patch, paths, sourceColumns, options, 'question') as MergeResult<MergedQuestion>;
}

/** The merge of either kind. */
function mergeItem(
  stored: ImportItem | undefined,
  patch: ImportItem,
  paths: ReadonlyArray<QuestionTablePathValue>,
  sourceColumns: Readonly<Record<string, string>>,
  options: MergeOptions,
  kind: 'category' | 'question'
): MergeResult<ImportItem> {
  const merged: ImportItem = stored ? structuredClone(stored) : { external_id: patch.external_id };
  const result: MergeResult<ImportItem> = { merged, cleared: [], issues: [], noticeCandidates: [] };

  function clearValue(
    target: ImportItem,
    key: string,
    field: string,
    ref: FieldRef,
    column = columnOf(sourceColumns, field)
  ): void {
    if (Object.hasOwn(target, key) && !isEmptyValue(target[key])) {
      delete target[key];
      result.cleared.push(field);
    } else result.noticeCandidates.push({ code: 'clearOnEmptyStored', ref, ...(column ? { column } : {}) });
  }

  /** The locale texts of `given` merged over `base`, each token clearing its locale; `field` is the value's dotted name and `refOf` its reference by locale. */
  function mergeLocales(
    base: ImportItem,
    given: ImportItem,
    field: string,
    refOf: (locale: string) => FieldRef,
    column?: string
  ): ImportItem {
    const next = { ...base };
    for (const [locale, text] of Object.entries(given)) {
      if (isClearToken(text)) clearValue(next, locale, `${field}.${locale}`, refOf(locale), column);
      else if (typeof text === 'string' && text !== '') defineKey(next, locale, text);
    }
    return next;
  }

  /** A stored choice label with a given label merged in; a plain-text stored label is kept when the merge says the same. */
  function mergeLabel(
    previous: InterchangeChoice['label'] | undefined,
    given: unknown,
    choiceId: string,
    column?: string
  ) {
    if (typeof given === 'string') return given === '' || isClearToken(given) ? (previous ?? {}) : given;
    if (!isPlainObject(given)) return previous ?? {};
    const base = typeof previous === 'string' ? { [options.defaultLocale]: previous } : { ...previous };
    const next = mergeLocales(
      base,
      given,
      `choices.${choiceId}.label`,
      (locale) => ({ at: 'choiceLabel', choiceId, locale }),
      column
    ) as Record<string, string>;
    const keys = Object.keys(next);
    if (typeof previous === 'string' && keys.length === 1 && next[options.defaultLocale] === previous) return previous;
    return next;
  }

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || PLANNER_KEYS.includes(key) || key === 'choices') continue;
    if (isClearToken(value)) clearValue(merged, key, key, { at: 'field', field: key });
    else if ((QUESTION_TABLE_LOCALIZED_FIELDS as ReadonlyArray<string>).includes(key) && isPlainObject(value)) {
      const next = mergeLocales(isPlainObject(merged[key]) ? merged[key] : {}, value, key, (locale) => ({
        at: 'locale',
        field: key,
        locale
      }));
      if (Object.keys(next).length > 0) merged[key] = next;
      else delete merged[key];
    } else if (MERGED_OBJECT_KEYS.includes(key) && isPlainObject(value)) {
      if (Object.keys(value).length > 0) merged[key] = { ...(isPlainObject(merged[key]) ? merged[key] : {}), ...value };
    } else if (!isEmptyValue(value)) defineKey(merged, key, structuredClone(value));
  }

  const storedChoices = Array.isArray(merged.choices) ? (merged.choices as Array<InterchangeChoice>) : [];
  const cell = patch.choices;
  if (Array.isArray(cell) && cell.length > 0)
    merged.choices = (cell as Array<Partial<InterchangeChoice> & Pick<InterchangeChoice, 'id'>>).map((choice) => {
      const previous = storedChoices.find(({ id }) => id === choice.id);
      const value = choice.normalizableValue ?? previous?.normalizableValue;
      return {
        ...previous,
        id: choice.id,
        label: mergeLabel(
          previous?.label,
          choice.label,
          choice.id,
          columnOf(sourceColumns, `choices.${choice.id}.label`)
        ),
        ...(value === undefined ? {} : { normalizableValue: value })
      };
    });

  for (const entry of paths) {
    const issuePath = [entry.root, ...entry.path];
    if (!entry.path.every(isSafePathKey)) {
      result.issues.push({ code: 'invalid_value', path: issuePath, column: entry.column });
      continue;
    }
    if (kind === 'category' && QUESTION_ONLY_ROOTS.includes(entry.root)) {
      result.issues.push({
        code: 'cell_not_allowed_for_kind',
        path: issuePath,
        column: entry.column,
        params: { kind: 'category' }
      });
      continue;
    }
    if (entry.root !== 'choices') {
      const base = isPlainObject(merged[entry.root]) ? (merged[entry.root] as ImportItem) : {};
      merged[entry.root] = setPath(base, entry.path, structuredClone(entry.value));
      continue;
    }
    const choices = Array.isArray(merged.choices) ? (merged.choices as Array<InterchangeChoice>) : [];
    const index = choices.findIndex(({ id }) => id === entry.choiceId);
    if (index < 0 || entry.choiceId === undefined) {
      result.issues.push({
        code: 'unknown_choice_id',
        path: issuePath,
        column: entry.column,
        params: { id: entry.choiceId ?? '' }
      });
      continue;
    }
    const choice = { ...choices[index] };
    if (entry.key === 'label' && entry.locale !== undefined)
      choice.label = mergeLabel(choice.label, { [entry.locale]: entry.value }, entry.choiceId, entry.column);
    else if (entry.key === 'normalizableValue' && typeof entry.value === 'number')
      choice.normalizableValue = entry.value;
    merged.choices = choices.map((other, position) => (position === index ? choice : other));
  }

  return result;
}

/** The column a value came from: the column of its own key, else of its item key. */
function columnOf(sourceColumns: Readonly<Record<string, string>>, field: string): string | undefined {
  return Object.hasOwn(sourceColumns, field)
    ? sourceColumns[field]
    : Object.hasOwn(sourceColumns, field.split('.')[0])
      ? sourceColumns[field.split('.')[0]]
      : undefined;
}
