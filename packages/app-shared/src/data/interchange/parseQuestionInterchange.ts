import { forEachLocalizedValue, mapLocalizedValues } from './localizedValues';
import {
  INTERCHANGE_FORBIDDEN_KEYS,
  isSupportedQuestionInterchangeVersion,
  QUESTION_INTERCHANGE_FORMAT,
  QuestionInterchangeSchema
} from './questionInterchange.schema';
import { issuesFromZod } from './questionInterchangeErrors';
import { supportedLocaleCodes } from '../../settings/supportedLocaleCodes';
import { isPlainObject } from '../utils/isPlainObject';
import type { InterchangeCategory, InterchangeQuestion, QuestionInterchange } from './questionInterchange.schema';
import type { InterchangeIssue } from './questionInterchangeErrors';

/**
 * The parse of a question interchange document: the envelope first, then the strict shape with the per-type preflight, then the checks across items and locales, and last the canonical form.
 */

/** The answer of `parseQuestionInterchange`: the canonical document, or the issues that refuse it. */
export type QuestionInterchangeParseResult =
  { success: true; data: QuestionInterchange } | { success: false; issues: Array<InterchangeIssue> };

/** The options of `parseQuestionInterchange`. */
export type ParseQuestionInterchangeOptions = {
  /** The locales a localized value may name. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
};

/** The keys of a question's `custom_data` whose values are records keyed by locale. */
export const LOCALIZED_CUSTOM_DATA_KEYS = ['infoSections', 'terms', 'arguments'] as const;

/** The reference lists of a category or a question. */
const REFERENCE_LIST_KEYS = ['elections', 'constituencies'] as const;

/**
 * Parse a question interchange document, answering with codes only.
 *
 * The envelope is read first: a value that is not an object answers `not_an_object`, another `format` `unsupported_format` and a `version` that is not a supported number `unsupported_version` with the version as `params.version`, each as the only issue. Then the body is parsed strictly, with the per-type preflight; then every locale key is checked against `options.locales`, and duplicate external ids within a collection and duplicate references within one list are refused. An accepted document is returned in canonical form: empty translations are dropped, and so is a localized key they leave empty (a choice label left empty stays as an empty object, since a choice requires one).
 * @param input - The document, e.g. the result of `JSON.parse`.
 * @param options - The locales a localized value may name.
 * @returns The canonical document, or the issues that refuse it.
 */
export function parseQuestionInterchange(
  input: unknown,
  options: ParseQuestionInterchangeOptions = {}
): QuestionInterchangeParseResult {
  if (!isPlainObject(input)) return { success: false, issues: [{ code: 'not_an_object', path: [] }] };
  if (input.format !== QUESTION_INTERCHANGE_FORMAT)
    return { success: false, issues: [{ code: 'unsupported_format', path: ['format'] }] };
  const { version } = input;
  if (!isSupportedQuestionInterchangeVersion(version))
    return {
      success: false,
      issues: [{ code: 'unsupported_version', path: ['version'], params: { version: String(version) } }]
    };

  const parsed = QuestionInterchangeSchema.safeParse(input, { reportInput: true });
  if (!parsed.success)
    return { success: false, issues: issuesFromZod(parsed.error.issues, INTERCHANGE_FORBIDDEN_KEYS) };

  const locales = new Set(options.locales ?? supportedLocaleCodes());
  const issues = [...localeIssues(parsed.data, locales), ...crossItemIssues(parsed.data)];
  if (issues.length) return { success: false, issues };
  return { success: true, data: canonicalise(parsed.data) };
}

/**
 * An item as the checks across items and locales read it: its external id and the keys they look at, whatever else it holds. A localized value or a choice label that is not an object, such as the clear token of an import, is not checked.
 */
export type InterchangeCheckedItem = {
  external_id: string;
  name?: unknown;
  short_name?: unknown;
  info?: unknown;
  choices?: unknown;
  custom_data?: unknown;
  elections?: unknown;
  constituencies?: unknown;
};

/** The two collections the checks read. An entry left `undefined` is skipped and keeps the index of the entries after it. */
export type InterchangeCheckedCollections = {
  question_categories: ReadonlyArray<InterchangeCheckedItem | undefined>;
  questions: ReadonlyArray<InterchangeCheckedItem | undefined>;
};

/**
 * The `invalid_locale` issues of the collections: one per locale key, of a localized value, a choice label or a localized record of a question's `custom_data`, outside `locales`.
 * @param collections - The categories and questions, e.g. a parsed document.
 * @param locales - The locales a value may name.
 */
function localeIssues(
  collections: InterchangeCheckedCollections,
  locales: ReadonlySet<string>
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
  for (const [collection, items] of collectionsOf(collections))
    items.forEach((item, index) => {
      if (!item) return;
      for (const { path, value } of localizedValues(item, collection === 'questions'))
        for (const locale of Object.keys(value))
          if (!locales.has(locale))
            issues.push({ code: 'invalid_locale', path: [collection, index, ...path, locale], params: { locale } });
    });
  return issues;
}

/**
 * Every localized value of an item that is an object, with its path relative to the item; of a question, also each localized record of its `custom_data`.
 * @param item - A category or a question.
 * @param isQuestion - Whether the item is a question.
 */
function localizedValues(
  item: InterchangeCheckedItem,
  isQuestion: boolean
): Array<{ path: Array<string | number>; value: Record<string, unknown> }> {
  const values: Array<{ path: Array<string | number>; value: Record<string, unknown> }> = [];
  forEachLocalizedValue(item, (value, path) => values.push({ path, value }));
  if (isQuestion && isPlainObject(item.custom_data))
    for (const key of LOCALIZED_CUSTOM_DATA_KEYS) {
      const value = item.custom_data[key];
      if (isPlainObject(value)) values.push({ path: ['custom_data', key], value });
    }
  return values;
}

/**
 * The duplicate external ids per collection (`duplicate_external_id` on every occurrence after the first) and the duplicate references within one `elections` or `constituencies` list (`duplicate_reference`), each with the external id as `params.external_id`.
 * @param collections - The categories and questions, e.g. a parsed document.
 */
export function crossItemIssues(collections: InterchangeCheckedCollections): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
  for (const [collection, items] of collectionsOf(collections)) {
    const externalIds = new Set<string>();
    items.forEach((item, index) => {
      if (!item) return;
      if (externalIds.has(item.external_id))
        issues.push({
          code: 'duplicate_external_id',
          path: [collection, index, 'external_id'],
          params: { external_id: item.external_id }
        });
      externalIds.add(item.external_id);
      for (const key of REFERENCE_LIST_KEYS) {
        const list = item[key];
        if (!Array.isArray(list)) continue;
        const seen = new Set<unknown>();
        list.forEach((reference: unknown, position) => {
          if (typeof reference === 'string' && seen.has(reference))
            issues.push({
              code: 'duplicate_reference',
              path: [collection, index, key, position],
              params: { external_id: reference }
            });
          seen.add(reference);
        });
      }
    });
  }
  return issues;
}

/** The collections with their names, categories first. */
function collectionsOf(
  collections: InterchangeCheckedCollections
): Array<readonly ['question_categories' | 'questions', ReadonlyArray<InterchangeCheckedItem | undefined>]> {
  return [
    ['question_categories', collections.question_categories],
    ['questions', collections.questions]
  ];
}

/** The canonical form of a parsed document. */
function canonicalise(doc: QuestionInterchange): QuestionInterchange {
  return {
    ...doc,
    question_categories: doc.question_categories.map(canonicalItem),
    questions: doc.questions.map(canonicalItem)
  };
}

/** An item with its empty translations dropped, and the localized keys they leave empty. A choice label left empty stays an empty object. */
function canonicalItem<TItem extends InterchangeCategory | InterchangeQuestion>(item: TItem): TItem {
  return mapLocalizedValues(item, (value, path) => {
    const kept = withoutEmpty(value);
    return path[0] === 'choices' || Object.keys(kept).length ? kept : undefined;
  });
}

/** A localized value without its empty translations. */
function withoutEmpty(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([, text]) => text !== ''));
}
