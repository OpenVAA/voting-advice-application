import { mapLocalizedValues } from './localizedValues';
import { LOCALIZED_CUSTOM_DATA_KEYS, parseQuestionInterchange } from './parseQuestionInterchange';
import { QUESTION_INTERCHANGE_FORMAT, QUESTION_INTERCHANGE_VERSION } from './questionInterchange.schema';
import { supportedLocaleCodes } from '../../settings/supportedLocaleCodes';
import { isPlainObject } from '../utils/isPlainObject';
import type { QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';
import type { StoredUnservedText, UnservedText } from './unservedText';

/**
 * Stored question categories and questions as a question interchange document, for an export: uuids are replaced by the external ids they name.
 */

/** The stored columns of a question category the mapper reads; a generated `question_categories` row is assignable to it. */
export type StoredQuestionCategoryRow = {
  id: string;
  external_id: string | null;
  name: unknown;
  short_name: unknown;
  info: unknown;
  color: unknown;
  image: unknown;
  sort_order: number | null;
  subtype: string | null;
  custom_data: unknown;
  category_type: string | null;
  draft: boolean | null;
  election_ids: unknown;
  constituency_ids: unknown;
  election_rounds: unknown;
  entity_type: unknown;
};

/** The stored columns of a question the mapper reads; a generated `questions` row is assignable to it. */
export type StoredQuestionRow = Omit<StoredQuestionCategoryRow, 'category_type'> & {
  type: string;
  category_id: string;
  choices: unknown;
  settings: unknown;
  allow_open: boolean | null;
  required: boolean | null;
};

/** The input of `questionInterchangeFromStoredRows`. */
export type QuestionInterchangeFromStoredRowsInput = {
  /** The categories, which must include the category of every question. */
  categories: ReadonlyArray<StoredQuestionCategoryRow>;
  /** The questions. */
  questions: ReadonlyArray<StoredQuestionRow>;
  /** The external id of each election, by its id. */
  electionExternalIds: ReadonlyMap<string, string>;
  /** The external id of each constituency, by its id. */
  constituencyExternalIds: ReadonlyMap<string, string>;
  /** The locales a localized value may name. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
  /**
   * What a stored localized key outside `locales` does: `'refuse'` answers its `invalid_locale` issue, `'drop'` leaves the key out of the document and lists its locale in the result's `unservedLocales`.
   * @defaultValue 'refuse'
   */
  unservedLocales?: 'refuse' | 'drop';
};

/** The answer of `questionInterchangeFromStoredRows`: the document with the notices about what it leaves out, or the issues that prevent it. */
export type QuestionInterchangeFromStoredRowsResult =
  | {
      success: true;
      data: QuestionInterchange;
      notices: Array<InterchangeIssue>;
      /** The locales of the stored keys left out under `unservedLocales: 'drop'`, unique and sorted; empty otherwise. */
      unservedLocales: Array<string>;
      /** The text left out of `name`, `short_name`, `info`, the choice labels and the localized records of a question's `custom_data` under `unservedLocales: 'drop'`, by external id; empty otherwise. */
      unservedText: StoredUnservedText;
    }
  | { success: false; issues: Array<InterchangeIssue> };

/** The columns copied as they are, in the format's key order, for each collection. */
const CATEGORY_COLUMNS = [
  'name',
  'short_name',
  'info',
  'color',
  'sort_order',
  'subtype',
  'custom_data',
  'category_type',
  'draft'
] as const;
const QUESTION_COLUMNS = [
  'name',
  'short_name',
  'info',
  'color',
  'sort_order',
  'subtype',
  'custom_data',
  'choices',
  'settings',
  'allow_open',
  'required',
  'draft'
] as const;

/**
 * Map stored question categories and questions to a question interchange document.
 *
 * A stored null becomes an absent key. A question's `category_id` becomes the external id of the given category with that id, and `election_ids` and `constituency_ids` become `elections` and `constituencies` through the lookups; a stored `[]` stays `[]`. Images are not part of the format in version 1: a stored image is left out and reported as an `image_omitted` notice at its row's path. A row without an external id answers `missing_external_id`, an id with no external id to map to `unresolved_reference` with the id as `params.id`. The mapped document is then run through `parseQuestionInterchange`, so the output is canonical and a stored value the format refuses answers that parse's issues.
 *
 * With `unservedLocales: 'drop'`, every key outside the locales is first removed from each row's `name`, `short_name` and `info`, from each choice's label object and from each localized record of a question's `custom_data` (`infoSections`, `terms`, `arguments`), and the removed locales are reported in `unservedLocales`. The removed text is answered in `unservedText`, so an import can write it back. A localized value left with no key is left out; a choice label left with no key stays an empty object, and a plain-string label is kept as it is. A row refused for any other reason still answers its issue.
 * @param input - The rows, the scope lookups, optionally the locales and what an unserved locale key does.
 * @returns The canonical document with its notices, or the issues that prevent it.
 */
export function questionInterchangeFromStoredRows(
  input: QuestionInterchangeFromStoredRowsInput
): QuestionInterchangeFromStoredRowsResult {
  const issues: Array<InterchangeIssue> = [];
  const notices: Array<InterchangeIssue> = [];
  const categoryExternalIds = new Map(input.categories.map(({ id, external_id }) => [id, external_id]));
  const served = new Set(input.locales ?? supportedLocaleCodes());
  const dropped = new Set<string>();
  const drop = input.unservedLocales === 'drop';
  const unservedText: StoredUnservedText = { categories: new Map(), questions: new Map() };

  /** A localized value without its unserved keys, which go into `unserved` when it is given; `undefined` when none is left. */
  function servedValue(
    value: Record<string, unknown>,
    unserved?: Record<string, unknown>
  ): Record<string, unknown> | undefined {
    const kept: Record<string, unknown> = {};
    for (const [locale, text] of Object.entries(value)) {
      if (served.has(locale)) kept[locale] = text;
      else {
        dropped.add(locale);
        if (unserved) unserved[locale] = text;
      }
    }
    return Object.keys(kept).length ? kept : undefined;
  }

  /** The row without its unserved locale keys, when they are dropped, recording the dropped text in `text`. A choice label left with no key stays an empty object. */
  function servedRow<TRow extends StoredQuestionCategoryRow | StoredQuestionRow>(
    row: TRow,
    isQuestion: boolean,
    text: Map<string, UnservedText>
  ): TRow {
    if (!drop) return row;
    const found: UnservedText = {};
    const copy = mapLocalizedValues(row, (value, path) => {
      const unserved: Record<string, unknown> = {};
      const kept = servedValue(value, unserved);
      const [key, index] = path;
      if (Object.keys(unserved).length) {
        if (key === 'choices') {
          const { id } = (row as { choices?: unknown } as { choices: Array<{ id: unknown }> }).choices[Number(index)];
          found.choiceLabels = { ...found.choiceLabels, [String(id)]: unserved };
        } else found[key as keyof Omit<UnservedText, 'choiceLabels' | 'customData'>] = unserved;
      }
      return kept ?? (key === 'choices' ? {} : undefined);
    });
    if (isQuestion && isPlainObject(copy.custom_data)) {
      const customData: Record<string, unknown> = { ...copy.custom_data };
      for (const key of LOCALIZED_CUSTOM_DATA_KEYS) {
        const value = customData[key];
        if (!isPlainObject(value)) continue;
        const unserved: Record<string, unknown> = {};
        const kept = servedValue(value, unserved);
        if (Object.keys(unserved).length) found.customData = { ...found.customData, [key]: unserved };
        if (kept) customData[key] = kept;
        else delete customData[key];
      }
      copy.custom_data = customData;
    }
    if (row.external_id !== null && Object.keys(found).length) text.set(row.external_id, found);
    return copy;
  }

  /** The keys a category and a question share at their end: the scope lists and filters. */
  function scopeKeys(
    row: StoredQuestionCategoryRow | StoredQuestionRow,
    path: [string, number]
  ): Record<string, unknown> {
    return {
      ...mappedIds(row.election_ids, input.electionExternalIds, [...path, 'elections'], 'elections'),
      ...mappedIds(row.constituency_ids, input.constituencyExternalIds, [...path, 'constituencies'], 'constituencies'),
      ...presentColumns(row, ['election_rounds', 'entity_type'])
    };
  }

  /** A stored id list as a list of external ids, reporting each id that has none. */
  function mappedIds(
    stored: unknown,
    lookup: ReadonlyMap<string, string>,
    path: Array<string | number>,
    key: string
  ): Record<string, unknown> {
    if (stored === null || stored === undefined) return {};
    if (!Array.isArray(stored)) return { [key]: stored };
    return {
      [key]: stored.map((id: unknown, position) => {
        const externalId = typeof id === 'string' ? lookup.get(id) : undefined;
        if (externalId === undefined)
          issues.push({ code: 'unresolved_reference', path: [...path, position], params: { id: String(id) } });
        return externalId;
      })
    };
  }

  /** The row's external id, reporting a row that has none. */
  function externalIdOf(
    row: StoredQuestionCategoryRow | StoredQuestionRow,
    path: [string, number]
  ): Record<string, unknown> {
    if (row.external_id === null) {
      issues.push({ code: 'missing_external_id', path: [...path, 'external_id'] });
      return {};
    }
    return { external_id: row.external_id };
  }

  /** Report a stored image, which the document leaves out. */
  function noteImage(row: StoredQuestionCategoryRow | StoredQuestionRow, path: [string, number]): void {
    if (row.image !== null && row.image !== undefined) notices.push({ code: 'image_omitted', path });
  }

  const question_categories = input.categories
    .map((row) => servedRow(row, false, unservedText.categories))
    .map((row, index) => {
      const path: [string, number] = ['question_categories', index];
      noteImage(row, path);
      return { ...externalIdOf(row, path), ...presentColumns(row, CATEGORY_COLUMNS), ...scopeKeys(row, path) };
    });

  const questions = input.questions
    .map((row) => servedRow(row, true, unservedText.questions))
    .map((row, index) => {
      const path: [string, number] = ['questions', index];
      noteImage(row, path);
      const category = categoryExternalIds.get(row.category_id);
      if (!categoryExternalIds.has(row.category_id))
        issues.push({ code: 'unresolved_reference', path: [...path, 'category'], params: { id: row.category_id } });
      return {
        ...externalIdOf(row, path),
        type: row.type,
        ...(typeof category === 'string' ? { category } : {}),
        ...presentColumns(row, QUESTION_COLUMNS),
        ...scopeKeys(row, path)
      };
    });

  if (issues.length) return { success: false, issues };
  const parsed = parseQuestionInterchange(
    { format: QUESTION_INTERCHANGE_FORMAT, version: QUESTION_INTERCHANGE_VERSION, question_categories, questions },
    { locales: input.locales }
  );
  return parsed.success
    ? { success: true, data: parsed.data, notices, unservedLocales: [...dropped].sort(), unservedText }
    : parsed;
}

/** The given columns of a row whose stored value is not null. */
function presentColumns<TRow extends object>(row: TRow, columns: ReadonlyArray<keyof TRow>): Record<string, unknown> {
  const present: Record<string, unknown> = {};
  for (const column of columns) {
    const value = row[column];
    if (value !== null && value !== undefined) present[String(column)] = value;
  }
  return present;
}
