import { issuesFromZod } from './errors';
import { collectionsOf } from './format';
import { forEachLocalizedValue, mapCustomDataRecords, mapLocalizedValues } from './localizedValues';
import { supportedLocaleCodes } from '../../../settings/supportedLocaleCodes';
import { isPlainObject } from '../../utils/isPlainObject';
import type { InterchangeIssue } from './errors';
import type { AnyInterchangeItem, InterchangeDocument, InterchangeFormat } from './format';

/**
 * The parse of an interchange document: the envelope first, then the strict shape with each collection's own checks, then the checks across items and locales, and last the canonical form.
 */

/** The answer of a parse: the canonical document, or the issues that refuse it. */
export type InterchangeParseResult<TDocument> =
  { success: true; data: TDocument } | { success: false; issues: Array<InterchangeIssue> };

/** The options of a parse. */
export type ParseInterchangeOptions = {
  /** The locales a localized value may name. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
};

/**
 * Parse an interchange document, answering with codes only.
 *
 * The envelope is read first: a value that is not an object answers `not_an_object`, another `format` `unsupported_format` and a `version` that is not a supported number `unsupported_version` with the version as `params.version`, each as the only issue. Then the body is parsed strictly, with each collection's own checks; then every locale key is checked against `options.locales`, and duplicate external ids within a collection and duplicate references within one list are refused. An accepted document is returned in canonical form: empty translations are dropped, and so is a localized key they leave empty (a choice label left empty stays as an empty object, since a choice requires one).
 * @param format - The format.
 * @param input - The document, e.g. the result of `JSON.parse`.
 * @param options - The locales a localized value may name.
 * @returns The canonical document, or the issues that refuse it.
 */
export function parseInterchange<TFormat extends InterchangeFormat>(
  format: TFormat,
  input: unknown,
  options: ParseInterchangeOptions = {}
): InterchangeParseResult<InterchangeDocument<TFormat>> {
  if (!isPlainObject(input)) return { success: false, issues: [{ code: 'not_an_object', path: [] }] };
  if (input.format !== format.format)
    return { success: false, issues: [{ code: 'unsupported_format', path: ['format'] }] };
  if (!isSupportedVersion(format, input.version))
    return { success: false, issues: [unsupportedVersion(input.version)] };

  const parsed = format.documentSchema.safeParse(input, { reportInput: true });
  if (!parsed.success) return { success: false, issues: issuesFromZod(parsed.error.issues, format.forbiddenKeys) };

  const doc = parsed.data as Record<string, Array<AnyInterchangeItem>>;
  const issues = [
    ...localeIssues(format, doc, new Set(options.locales ?? supportedLocaleCodes())),
    ...crossItemIssues(format, doc)
  ];
  if (issues.length) return { success: false, issues };
  const canonical: Record<string, unknown> = { ...doc };
  for (const [name, collection] of collectionsOf(format))
    canonical[name] = doc[name].map((item) => mapLocalizedValues(collection, item, withoutEmpty));
  return { success: true, data: canonical as InterchangeDocument<TFormat> };
}

/**
 * Whether a value is a version a read of the format accepts.
 * @param format - The format.
 * @param version - Any value, e.g. a document's `version`.
 */
export function isSupportedVersion(
  { supportedVersions }: Pick<InterchangeFormat, 'supportedVersions'>,
  version: unknown
): version is number {
  return typeof version === 'number' && supportedVersions.includes(version);
}

/**
 * The issue of a version a read does not accept.
 * @param version - The version as given.
 */
export function unsupportedVersion(version: unknown): InterchangeIssue {
  return { code: 'unsupported_version', path: ['version'], params: { version: String(version) } };
}

/** The items the checks across items and locales read, by collection. An entry left `undefined` is skipped and keeps the index of the entries after it. */
export type InterchangeCheckedCollections = Readonly<Record<string, ReadonlyArray<AnyInterchangeItem | undefined>>>;

/** The `invalid_locale` issues of the collections: one per locale key, of a localized value, a choice label or a record of `custom_data` keyed by locale, outside `locales`. */
function localeIssues(
  format: InterchangeFormat,
  items: InterchangeCheckedCollections,
  locales: ReadonlySet<string>
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
  for (const [name, collection] of collectionsOf(format))
    items[name].forEach((item, index) => {
      if (!item) return;
      /** The issues of one localized object. */
      function check(value: Record<string, unknown>, path: Array<string | number>): undefined {
        for (const locale of Object.keys(value))
          if (!locales.has(locale))
            issues.push({ code: 'invalid_locale', path: [name, index, ...path, locale], params: { locale } });
      }
      forEachLocalizedValue(collection, item, check);
      mapCustomDataRecords(collection, item, check);
    });
  return issues;
}

/**
 * The duplicate external ids per collection (`duplicate_external_id` on every occurrence after the first) and the duplicate references within one list (`duplicate_reference`), each with the external id as `params.external_id`. A list that is not an array, such as the clear token of an import, is not checked.
 * @param format - The format.
 * @param items - The items by collection, e.g. a parsed document.
 */
export function crossItemIssues(
  format: Pick<InterchangeFormat, 'collections'>,
  items: InterchangeCheckedCollections
): Array<InterchangeIssue> {
  const issues: Array<InterchangeIssue> = [];
  for (const [name, { referenceListKeys }] of collectionsOf(format)) {
    const externalIds = new Set<string>();
    items[name].forEach((item, index) => {
      if (!item) return;
      const { external_id } = item;
      if (externalIds.has(external_id))
        issues.push({ code: 'duplicate_external_id', path: [name, index, 'external_id'], params: { external_id } });
      externalIds.add(external_id);
      for (const key of referenceListKeys) {
        const list = item[key];
        if (!Array.isArray(list)) continue;
        const seen = new Set<unknown>();
        list.forEach((reference: unknown, position) => {
          if (typeof reference === 'string' && seen.has(reference))
            issues.push({
              code: 'duplicate_reference',
              path: [name, index, key, position],
              params: { external_id: reference }
            });
          seen.add(reference);
        });
      }
    });
  }
  return issues;
}

/** A localized value without its empty translations, or `undefined` when none is left; a choice label left empty stays an empty object. */
function withoutEmpty(
  value: Record<string, unknown>,
  path: ReadonlyArray<string | number>
): Record<string, unknown> | undefined {
  const kept = Object.fromEntries(Object.entries(value).filter(([, text]) => text !== ''));
  return path[0] === 'choices' || Object.keys(kept).length ? kept : undefined;
}
