import { QUESTION_CATEGORY_TYPE } from '@openvaa/data';
import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { listInputs, LOCALIZED_FIELD_LIMITS, localizedInputs, textOf } from '#lib/admin/questions/formInputs.ts';
import { FORM_ENTITY_TYPES, sameIdList, withUnofferedTypes } from '#lib/admin/questions/scopeFields.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { LocalizedFieldKey } from '#lib/admin/questions/formInputs.ts';
import type { EditorScope } from '#lib/admin/questions/scopeFields.ts';
import type { QuestionCategoryFields } from '#lib/api/adminWriter.ts';

/**
 * The Admin App's category form: the inputs read into values in the browser, and on the server the values checked into a category's editable fields or into field codes, and the change set a save writes over the stored row.
 *
 * Localized fields are posted as `<field>.<locale>` inputs, the type as `category_type`, and the scope as the checkbox groups `election_ids`, `constituency_ids` and `entity_type`. A scope group with nothing checked means every election, constituency or entity type and is stored as `null`. Errors are codes, never text: the page maps them to its messages.
 */

/** The type a category gets when the form names none. */
const DEFAULT_CATEGORY_TYPE: QuestionCategoryFields['category_type'] = QUESTION_CATEGORY_TYPE.Opinion;

/** The field an error is shown on. */
export type CategoryFormField = LocalizedFieldKey | 'category_type' | 'scope';

/** What is wrong with a field. */
export type CategoryFormCode = 'nameMissing' | 'tooLong' | 'invalidType' | 'unknownScope';

/** One error of the form: at most one per field. */
export type CategoryFormError = { field: CategoryFormField; code: CategoryFormCode };

/** The form's contents, which the Command that saves it is given and a refusal returns. */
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
  /** The project's locales, the default first, which the name is required in: a localized input in any other locale is ignored. */
  locales: ReadonlyArray<string>;
  /** The project's elections and constituencies. */
  scope: EditorScope;
}

/** The fields of a form that may be saved, or its errors with the posted values. */
export type CategoryFormResult =
  | { type: 'ok'; fields: QuestionCategoryFields }
  | { type: 'invalid'; errors: Array<CategoryFormError>; values: CategoryFormValues };

/**
 * Read a category form's inputs.
 * @param form - The form's fields.
 * @param locales - The project's locales: a localized input in any other is ignored.
 * @returns The values, each text trimmed, with a cleared locale as an empty text and a locale the form does not have absent.
 */
export function readCategoryForm(form: FormData, locales: ReadonlyArray<string>): CategoryFormValues {
  return {
    name: localizedInputs(form, 'name', locales),
    short_name: localizedInputs(form, 'short_name', locales),
    info: localizedInputs(form, 'info', locales),
    category_type: textOf(form.get('category_type')),
    election_ids: listInputs(form, 'election_ids'),
    constituency_ids: listInputs(form, 'constituency_ids'),
    entity_type: listInputs(form, 'entity_type')
  };
}

/**
 * Check a category's values.
 *
 * The localized fields of the result hold the given texts by locale, so that {@link changedCategoryFields} can tell a cleared locale from one that was not given; {@link newCategoryFields} turns them into the stored form for a create.
 * @param values - The values.
 * @param options - The project's locales, elections and constituencies.
 * @returns `ok` with the fields, or `invalid` with one error per failing field (`nameMissing` for a blank or absent default-locale name, `tooLong` for a text over its bound, `invalidType` for a type other than `opinion` or `info`, `unknownScope` for an id outside the project or an entity type the form does not offer) and the values. An absent type is `opinion`.
 */
export function checkCategory(values: CategoryFormValues, options: CategoryFormOptions): CategoryFormResult {
  const errors: Array<CategoryFormError> = [];

  if (!values.name[options.locales[0]]) errors.push({ field: 'name', code: 'nameMissing' });
  for (const [field, max] of Object.entries(LOCALIZED_FIELD_LIMITS) as Array<[LocalizedFieldKey, number]>) {
    if (errors.some((error) => error.field === field)) continue;
    if (Object.values(values[field]).some((text) => text.length > max)) errors.push({ field, code: 'tooLong' });
  }

  const categoryType = values.category_type === null ? DEFAULT_CATEGORY_TYPE : categoryTypeOf(values.category_type);
  if (!categoryType) errors.push({ field: 'category_type', code: 'invalidType' });

  const electionIds = idsWithin(values.election_ids, idsOf(options.scope.elections));
  const constituencyIds = idsWithin(values.constituency_ids, idsOf(options.scope.constituencies));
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
 * @param parsed - The fields {@link checkCategory} accepted.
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
 * @param parsed - The fields {@link checkCategory} accepted.
 * @param locales - The project's locales.
 * @returns The changed columns; empty when the save changes nothing.
 */
export function changedCategoryFields(
  stored: AdminQuestionCategoryRow,
  parsed: QuestionCategoryFields,
  locales: ReadonlyArray<string>
): Partial<QuestionCategoryFields> {
  const changes: Partial<QuestionCategoryFields> = {};
  for (const field of Object.keys(LOCALIZED_FIELD_LIMITS) as Array<LocalizedFieldKey>) {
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

/** The ids of a scope's elections or constituencies. */
function idsOf(items: ReadonlyArray<{ id: string }>): Array<string> {
  return items.map(({ id }) => id);
}

/** The category type a text names exactly, or undefined. */
function categoryTypeOf(value: string): QuestionCategoryFields['category_type'] | undefined {
  return (Object.values(QUESTION_CATEGORY_TYPE) as Array<string>).includes(value)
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
