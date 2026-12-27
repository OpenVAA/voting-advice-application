import { defineKey, isClearToken, isPlainObject, isSafePathKey, setPath } from '@openvaa/app-shared';
import { QUESTION_TYPE } from '@openvaa/data';
import { isEmptyValue } from './importValues';
import type {
  ImportPathValue,
  ImportSource,
  InterchangeChoice,
  InterchangeCollection,
  InterchangeIssue
} from '@openvaa/app-shared';
import type { FieldRef } from './fieldChanges';
import type { ImportItem } from './importValues';

/**
 * The merge of one item of an import with the item as stored, the same in the browser and on the server. It applies the semantics that `importPatchSchema` documents.
 *
 * - An absent key, an empty text, an empty list and an empty object never change a stored value.
 * - The clear token removes a value, or one locale of a localized value or of a choice label.
 * - A localized field merges per locale.
 * - A JSON object merges key by key, so keys the file does not carry, such as the admin app's job keys, survive.
 * - A `choices` cell gives the structure: the ids, their order and the values. Each choice keeps the label of the stored choice with the same id, with the cell's label merged into it per locale.
 * - A dotted value sets one nested value: a choice's label locale or value, matched by its id, or one key path of an object or a colour.
 * - On a sheet of a workbook, which has no `choices` cell unless one is needed, the choice columns alone declare the choices, in the columns' order, and an ordinal question none of whose choices has a value gets 1, 2, 3 and so on.
 * - A list of records and the answers to questions are left to the collection's import rules.
 * - A list of links is joined with the stored one, or replaces it when the admin chose to remove the links the file leaves out. An empty list counts only where the source declares it.
 * - Every other key is replaced, apart from the keys the collection's import rules decide, which are left as stored.
 *
 * The merged item is not validated here; the planner runs it through the collection's schema.
 */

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
 * - `leftOutLinks`: the stored links that a given list of links does not name, by item key.
 */
export type MergeResult = {
  merged: ImportItem;
  cleared: Array<string>;
  issues: Array<InterchangeIssue>;
  noticeCandidates: Array<MergeNoticeCandidate>;
  leftOutLinks: Array<{ key: string; ids: Array<string> }>;
};

/** What a merge reads besides the items. */
export type MergeOptions = {
  /** The locale a plain-text stored choice label is read in. */
  defaultLocale: string;
  /** The keys left as stored, because the collection's import rules decide them. */
  plannerKeys?: ReadonlyArray<string>;
  /** The lists of references that are links between rows. */
  linkKeys?: ReadonlyArray<string>;
  /** Whether the links the file leaves out are removed. @defaultValue false */
  removeLinks?: boolean;
};

/** What a merge reads of the import's entry. */
export type MergeEntry = {
  item: ImportItem;
  /** The item's dotted values. */
  paths: ReadonlyArray<ImportPathValue>;
  source: Pick<ImportSource, 'columns' | 'declared'>;
};

/**
 * Merge an item of an import with the stored item.
 * @param collection - The item's collection.
 * @param stored - The stored item in its interchange form, or `undefined` for a create, which merges onto an empty base.
 * @param entry - The item with its dotted values and the header text of the column of each key and localized key it came from.
 * @param options - The default locale and the keys left as stored.
 * @returns The merged item, what was cleared, the issues, the notice candidates and the links left out.
 */
export function mergeItem(
  collection: InterchangeCollection,
  stored: Readonly<ImportItem> | undefined,
  { item: patch, paths, source: { columns: sourceColumns, declared = [] } }: MergeEntry,
  options: MergeOptions
): MergeResult {
  const { fields, kind, localizedKeys, pathRoots } = collection;
  const merged: ImportItem = stored ? structuredClone(stored) : { external_id: patch.external_id };
  const result: MergeResult = { merged, cleared: [], issues: [], noticeCandidates: [], leftOutLinks: [] };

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

  /** A given list of links, joined with the stored links it leaves out unless they are to be removed. */
  function mergeLinks(key: string, given: ReadonlyArray<string>): Array<string> {
    const storedLinks = Array.isArray(merged[key]) ? (merged[key] as Array<string>) : [];
    const ids = storedLinks.filter((id) => !given.includes(id));
    if (ids.length > 0) result.leftOutLinks.push({ key, ids });
    return options.removeLinks ? [...given] : [...given, ...ids];
  }

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || key === 'external_id' || options.plannerKeys?.includes(key) || key === 'choices')
      continue;
    if (isClearToken(value)) clearValue(merged, key, key, { at: 'field', field: key });
    else if (localizedKeys.includes(key) && isPlainObject(value)) {
      const next = mergeLocales(isPlainObject(merged[key]) ? merged[key] : {}, value, key, (locale) => ({
        at: 'locale',
        field: key,
        locale
      }));
      if (Object.keys(next).length > 0) merged[key] = next;
      else delete merged[key];
    } else if (fields[key]?.type === 'object' && isPlainObject(value)) {
      if (Object.keys(value).length > 0) merged[key] = { ...(isPlainObject(merged[key]) ? merged[key] : {}), ...value };
    } else if (options.linkKeys?.includes(key) && Array.isArray(value) && (value.length > 0 || declared.includes(key)))
      merged[key] = mergeLinks(key, value);
    else if (!isEmptyValue(value)) defineKey(merged, key, structuredClone(value));
  }

  const storedChoices = Array.isArray(merged.choices) ? (merged.choices as Array<InterchangeChoice>) : [];
  const cell = patch.choices;
  const declaresChoices = declared.includes('choices') && cell === undefined;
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
    if (!pathRoots.includes(entry.root)) {
      result.issues.push({
        code: 'cell_not_allowed_for_kind',
        path: issuePath,
        column: entry.column,
        params: { kind }
      });
      continue;
    }
    if (entry.root !== 'choices') {
      const base = isPlainObject(merged[entry.root]) ? (merged[entry.root] as ImportItem) : {};
      merged[entry.root] = setPath(base, entry.path, structuredClone(entry.value));
      continue;
    }
    const choices = Array.isArray(merged.choices) ? [...(merged.choices as Array<InterchangeChoice>)] : [];
    let index = choices.findIndex(({ id }) => id === entry.choiceId);
    if (index < 0 && declaresChoices && entry.choiceId !== undefined && entry.key === 'label')
      index = choices.push({ id: entry.choiceId, label: {} }) - 1;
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

  const choices = merged.choices as Array<InterchangeChoice> | undefined;
  if (
    declaresChoices &&
    merged.type === QUESTION_TYPE.SingleChoiceOrdinal &&
    choices?.every(({ normalizableValue }) => normalizableValue === undefined)
  )
    merged.choices = choices.map((choice, position) => ({ ...choice, normalizableValue: position + 1 }));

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
