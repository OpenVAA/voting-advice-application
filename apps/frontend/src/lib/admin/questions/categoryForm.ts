import { INTERCHANGE_CATEGORY_TYPES } from '@openvaa/app-shared';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import type { AdminQuestionCategoryRow, LocalizedString } from '@openvaa/app-shared';
import type { QuestionCategoryFields } from '#lib/api/adminWriter.ts';

/**
 * The Admin App's category form, read on the server: the posted inputs parsed into a category's editable fields or into field codes, and the change set a save writes over the stored row.
 *
 * Localized fields are posted as `<field>.<locale>` inputs, the type as `category_type`, and the scope as the checkbox groups `election_ids`, `constituency_ids` and `entity_type`. A scope group with nothing checked means every election, constituency or entity type and is stored as `null`. Errors are codes, never text: the page maps them to its messages.
 */

/** The longest name or short name the form accepts in one locale, the same bound as the contestant page's names. */
export const MAX_NAME_LENGTH = 200;

/** The longest description the form accepts in one locale. */
export const MAX_INFO_LENGTH = 5000;

/** The localized fields of the form, each with the longest text it accepts in one locale. */
const LOCALIZED_FIELDS = { name: MAX_NAME_LENGTH, short_name: MAX_NAME_LENGTH, info: MAX_INFO_LENGTH } as const;

/** A localized field of the form. */
type LocalizedFieldKey = keyof typeof LOCALIZED_FIELDS;

/** The entity types the form offers. */
const FORM_ENTITY_TYPES = ['candidate', 'organization'] as const;

/** The type a category gets when the form names none. */
const DEFAULT_CATEGORY_TYPE: QuestionCategoryFields['category_type'] = 'opinion';

/** The field an error is shown on. */
export type CategoryFormField = LocalizedFieldKey | 'category_type' | 'scope';

/** What is wrong with a field. */
export type CategoryFormCode = 'nameMissing' | 'tooLong' | 'invalidType' | 'unknownScope';

/** One error of the form: at most one per field. */
export type CategoryFormError = { field: CategoryFormField; code: CategoryFormCode };

/** The inputs as they were posted, for the page to fill the form again after a refusal. */
export type CategoryFormValues = {
  name: Record<string, string>;
  short_name: Record<string, string>;
  info: Record<string, string>;
  category_type: string | null;
  election_ids: Array<string>;
  constituency_ids: Array<string>;
  entity_type: Array<string>;
};

/** What a form is read against. */
export interface CategoryFormOptions {
  /** The project's locales: a localized input in any other locale is ignored. */
  locales: ReadonlyArray<string>;
  /** The locale the name is required in. */
  defaultLocale: string;
  /** The ids of the project's elections. */
  electionIds: ReadonlyArray<string>;
  /** The ids of the project's constituencies. */
  constituencyIds: ReadonlyArray<string>;
}

/** The fields of a form that may be saved, or its errors with the posted values. */
export type CategoryFormResult =
  | { type: 'ok'; fields: QuestionCategoryFields }
  | { type: 'invalid'; errors: Array<CategoryFormError>; values: CategoryFormValues };

/**
 * Read a posted category form.
 *
 * The localized fields of the result hold the posted texts by locale, trimmed, with a cleared locale as an empty text and a locale the form did not carry absent, so that {@link changedCategoryFields} can tell the two apart; {@link newCategoryFields} turns them into the stored form for a create.
 * @param form - The posted form.
 * @param options - The project's locales, default locale, elections and constituencies.
 * @returns `ok` with the fields, or `invalid` with one error per failing field (`nameMissing` for a blank or absent default-locale name, `tooLong` for a text over its bound, `invalidType` for a type other than `opinion` or `info`, `unknownScope` for an id outside the project or an entity type the form does not offer) and the posted values. An absent type is `opinion`.
 */
export function parseCategoryForm(form: FormData, options: CategoryFormOptions): CategoryFormResult {
  const errors: Array<CategoryFormError> = [];
  const values: CategoryFormValues = {
    name: localizedInputs(form, 'name', options.locales),
    short_name: localizedInputs(form, 'short_name', options.locales),
    info: localizedInputs(form, 'info', options.locales),
    category_type: textOf(form.get('category_type')),
    election_ids: listInputs(form, 'election_ids'),
    constituency_ids: listInputs(form, 'constituency_ids'),
    entity_type: listInputs(form, 'entity_type')
  };

  if (!values.name[options.defaultLocale]) errors.push({ field: 'name', code: 'nameMissing' });
  for (const [field, max] of Object.entries(LOCALIZED_FIELDS) as Array<[LocalizedFieldKey, number]>) {
    if (errors.some((error) => error.field === field)) continue;
    if (Object.values(values[field]).some((text) => text.length > max)) errors.push({ field, code: 'tooLong' });
  }

  const categoryType = values.category_type === null ? DEFAULT_CATEGORY_TYPE : categoryTypeOf(values.category_type);
  if (!categoryType) errors.push({ field: 'category_type', code: 'invalidType' });

  const electionIds = idsWithin(values.election_ids, options.electionIds);
  const constituencyIds = idsWithin(values.constituency_ids, options.constituencyIds);
  const entityTypes = idsWithin(values.entity_type, FORM_ENTITY_TYPES);
  if (electionIds === undefined || constituencyIds === undefined || entityTypes === undefined)
    errors.push({ field: 'scope', code: 'unknownScope' });

  if (
    errors.length > 0 ||
    !categoryType ||
    electionIds === undefined ||
    constituencyIds === undefined ||
    entityTypes === undefined
  )
    return { type: 'invalid', errors, values };
  return {
    type: 'ok',
    fields: {
      name: values.name,
      short_name: values.short_name,
      info: values.info,
      category_type: categoryType,
      election_ids: electionIds,
      constituency_ids: constituencyIds,
      entity_type: entityTypes
    }
  };
}

/**
 * The fields a new category is created with: each localized field holding only its locales with text, or `null` when none has any.
 * @param parsed - The fields {@link parseCategoryForm} read.
 * @param locales - The project's locales.
 * @returns Every editable column of the category.
 */
export function newCategoryFields(
  parsed: QuestionCategoryFields,
  locales: ReadonlyArray<string>
): QuestionCategoryFields {
  return {
    ...parsed,
    name: mergeLocalizedField(null, parsed.name ?? {}, locales),
    short_name: mergeLocalizedField(null, parsed.short_name ?? {}, locales),
    info: mergeLocalizedField(null, parsed.info ?? {}, locales)
  };
}

/**
 * The columns a save changes, each merged over the stored category so that nothing the form does not carry is lost.
 *
 * - A localized field keeps every stored locale the form did not carry, and a locale cleared in the form is removed.
 * - A scope is compared as a set, and an empty list is the same as `null`: both mean all.
 * - Stored entity types the form does not offer are kept when the checked ones change.
 * - Only the columns of {@link QuestionCategoryFields} are ever named, and only those whose value differs.
 * @param stored - The category as stored.
 * @param parsed - The fields {@link parseCategoryForm} read.
 * @param locales - The project's locales.
 * @returns The changed columns; empty when the save changes nothing.
 */
export function changedCategoryFields(
  stored: AdminQuestionCategoryRow,
  parsed: QuestionCategoryFields,
  locales: ReadonlyArray<string>
): Partial<QuestionCategoryFields> {
  const changes: Partial<QuestionCategoryFields> = {};
  for (const field of Object.keys(LOCALIZED_FIELDS) as Array<LocalizedFieldKey>) {
    const merged = mergeLocalizedField(stored[field], parsed[field] ?? {}, locales);
    if (!sameLocalizedName(merged, stored[field])) changes[field] = merged;
  }
  if (parsed.category_type !== stored.category_type) changes.category_type = parsed.category_type;
  if (!sameIdList(parsed.election_ids, stored.election_ids)) changes.election_ids = parsed.election_ids;
  if (!sameIdList(parsed.constituency_ids, stored.constituency_ids)) changes.constituency_ids = parsed.constituency_ids;
  const entityTypes = withUnofferedTypes(parsed.entity_type, stored.entity_type);
  if (!sameIdList(entityTypes, stored.entity_type)) changes.entity_type = entityTypes;
  return changes;
}

/** The posted texts of one localized field in the project's locales, trimmed; a non-text input counts as an empty text. */
function localizedInputs(form: FormData, field: LocalizedFieldKey, locales: ReadonlyArray<string>): LocalizedString {
  const texts: LocalizedString = {};
  for (const locale of locales) {
    const value = form.get(`${field}.${locale}`);
    if (value === null) continue;
    texts[locale] = typeof value === 'string' ? value.trim() : '';
  }
  return texts;
}

/** Every text posted under one name, in order; non-text entries are kept as empty texts so they are refused. */
function listInputs(form: FormData, name: string): Array<string> {
  return form.getAll(name).map((value) => (typeof value === 'string' ? value : ''));
}

/** A posted text, or null when absent or not a text. */
function textOf(value: FormDataEntryValue | null): string | null {
  return typeof value === 'string' ? value : null;
}

/** The category type a text names exactly, or undefined. */
function categoryTypeOf(value: string): QuestionCategoryFields['category_type'] | undefined {
  return (INTERCHANGE_CATEGORY_TYPES as ReadonlyArray<string>).includes(value)
    ? (value as QuestionCategoryFields['category_type'])
    : undefined;
}

/**
 * The posted ids, each once and in posted order, when every one is allowed.
 * @returns The ids, `null` when none was posted, or undefined when one is not allowed.
 */
function idsWithin<TId extends string>(
  posted: Array<string>,
  allowed: ReadonlyArray<TId>
): Array<TId> | null | undefined {
  if (posted.length === 0) return null;
  if (!posted.every((id) => (allowed as ReadonlyArray<string>).includes(id))) return undefined;
  return [...new Set(posted)] as Array<TId>;
}

/** The checked entity types with the stored ones the form does not offer, unless the check means all. */
function withUnofferedTypes(
  checked: QuestionCategoryFields['entity_type'],
  stored: AdminQuestionCategoryRow['entity_type']
): QuestionCategoryFields['entity_type'] {
  if (checked === null) return null;
  const unoffered = (stored ?? []).filter((type) => !(FORM_ENTITY_TYPES as ReadonlyArray<string>).includes(type));
  return [...checked, ...unoffered];
}

/** Whether two scope lists mean the same: the same ids in any order, or both all (`null` or empty). */
function sameIdList(a: ReadonlyArray<string> | null, b: ReadonlyArray<string> | null): boolean {
  const first = new Set(a ?? []);
  const second = new Set(b ?? []);
  return first.size === second.size && [...first].every((id) => second.has(id));
}
