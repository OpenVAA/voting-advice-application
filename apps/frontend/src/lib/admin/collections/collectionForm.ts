import { mergeLocalizedField } from '#lib/admin/contestants/localizedField.ts';
import { randomId } from '#lib/admin/questions/externalId.ts';
import { listInputs, textOf } from '#lib/admin/questions/formInputs.ts';
import { sameIdList } from '#lib/admin/questions/scopeFields.ts';
import { HEX_COLOR } from '#lib/utils/color/toHexColor.ts';
import { sameLocalizedName } from '#lib/utils/localizedText.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import { columnOf, isRequired } from './collectionDescription';
import type { InterchangeField, LocalizedString } from '@openvaa/app-shared';
import type { CollectionRow, NominationName } from '#lib/api/adminWriter.ts';
import type { AdminCollection } from './collectionDescription';

/**
 * The editor of a described collection, read on the server: the posted inputs parsed into column values or into codes, and the columns a save changes.
 *
 * A localized field is posted as `<field>.<locale>` inputs, a colour as `<field>.normal` and `<field>.dark`, a list as one input per value, a true or false as a checkbox and any other field as one input, each under the field's key. Errors are codes, never text: the page maps them to its messages.
 */

/** What is wrong with a field. */
export type CollectionFormCode =
  | 'missing'
  | 'missingLanguage'
  | 'tooLong'
  | 'invalid'
  | 'misfit'
  | 'cycle'
  | 'invalidDark'
  | 'invalidImage'
  | 'unknownReference'
  | 'duplicateExternalId';

/** One error of the form: at most one per field. An image that answers a question is the field `answer.<question id>`. */
export type CollectionFormError = { field: string; code: CollectionFormCode };

/** The stored nominations that contradict a save: how many, and who the first of them nominate and where. */
export type ContradictingNominations = { total: number; items: ReadonlyArray<NominationName> };

/** One field as it was posted. */
type PostedValue = string | boolean | Array<string> | Record<string, string>;

/** The inputs as they were posted, by field, for the page to fill the form again after a refusal. */
export type CollectionFormValues = Record<string, PostedValue>;

/** What a form is read against. */
export type CollectionFormOptions = {
  /** The project's locales, the default first: an input in any other locale is ignored. */
  locales: ReadonlyArray<string>;
  /** The ids of the project's rows that a field can refer to, by collection. */
  references: Readonly<Record<string, ReadonlySet<string>>>;
};

/** The values of a form by column, or its errors, each with the posted values. A localized value holds the posted texts, a cleared one as an empty text; the external id is null when none was given. */
export type CollectionFormResult =
  | { type: 'ok'; columns: Record<string, unknown>; externalId: string | null; values: CollectionFormValues }
  | { type: 'invalid'; errors: Array<CollectionFormError>; values: CollectionFormValues };

/** A form without errors. */
export type ParsedCollectionForm = Extract<CollectionFormResult, { type: 'ok' }>;

/** The colours a colour field holds, the first of them required for the other. */
export const COLOR_PARTS = ['normal', 'dark'] as const;

/** The number of random characters in a generated external id. */
const EXTERNAL_ID_LENGTH = 10;

/**
 * Read a posted editor form.
 * @param collection - The collection.
 * @param form - The posted form.
 * @param options - See {@link CollectionFormOptions}.
 * @returns `ok` with the values, or `invalid` with one error per failing field.
 */
export function parseCollectionForm(
  collection: AdminCollection,
  form: FormData,
  options: CollectionFormOptions
): CollectionFormResult {
  const errors: Array<CollectionFormError> = [];
  const values: CollectionFormValues = {};
  const columns: Record<string, unknown> = {};
  for (const key of collection.editor) {
    const field = collection.interchange.fields[key];
    const posted = postedValue(form, key, field, options.locales);
    values[key] = posted;
    const read = readValue(field, posted, options, collection.fields[key].maxLength);
    if ('code' in read) errors.push({ field: key, code: read.code });
    else columns[columnOf(collection.interchange, key)] = read.value;
  }
  if (errors.length === 0) errors.push(...misfits(collection, columns));

  const externalId = textOf(form.get('external_id'))?.trim() || null;
  values.external_id = externalId ?? '';
  // A uuid names a row of one project only, so the interchange format refuses it as a reference.
  if (externalId && isCanonicalUuid(externalId.toLowerCase())) errors.push({ field: 'external_id', code: 'invalid' });
  return errors.length > 0 ? { type: 'invalid', errors, values } : { type: 'ok', columns, externalId, values };
}

/**
 * The columns a new row is created with: every value the form gives, and an external id, generated when the form gives none.
 * @param collection - The collection.
 * @param parsed - What {@link parseCollectionForm} read.
 * @param locales - The project's locales.
 */
export function newRowColumns(
  collection: AdminCollection,
  { columns, externalId }: ParsedCollectionForm,
  locales: ReadonlyArray<string>
): Record<string, unknown> {
  return {
    ...Object.fromEntries(
      collection.editor.map((key) => {
        const column = columnOf(collection.interchange, key);
        return [column, storedValue(collection.interchange.fields[key], columns[column], null, locales)];
      })
    ),
    external_id: externalId ?? randomId(`${collection.interchange.kind}-`, EXTERNAL_ID_LENGTH)
  };
}

/**
 * The columns a save changes, each merged over the stored row, so that a locale the form does not carry is kept. An external id is set only where the row has none.
 * @param collection - The collection.
 * @param stored - The row as stored.
 * @param parsed - What {@link parseCollectionForm} read.
 * @param locales - The project's locales.
 * @returns The changed columns; empty when the save changes nothing.
 */
export function changedColumns(
  collection: AdminCollection,
  stored: CollectionRow,
  { columns, externalId }: ParsedCollectionForm,
  locales: ReadonlyArray<string>
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const key of collection.editor) {
    const field = collection.interchange.fields[key];
    const column = columnOf(collection.interchange, key);
    const value = storedValue(field, columns[column], stored[column], locales);
    if (!sameValue(field, value, stored[column])) changes[column] = value;
  }
  if (stored.external_id === null && externalId) changes.external_id = externalId;
  return changes;
}

/** One error for every field whose value contradicts another, as the collection's own rule tells it. */
function misfits(
  { interchange, editor }: AdminCollection,
  columns: Record<string, unknown>
): Array<CollectionFormError> {
  const item = Object.fromEntries(
    editor.flatMap((key) => {
      const value = columns[columnOf(interchange, key)];
      return value === null ? [] : [[key, value]];
    })
  );
  const found = new Set(interchange.issues?.(item).map(({ path }) => String(path[0])));
  return editor.filter((key) => found.has(key)).map((field) => ({ field, code: 'misfit' }));
}

/** One field as the form posted it. */
function postedValue(
  form: FormData,
  key: string,
  { type }: InterchangeField,
  locales: ReadonlyArray<string>
): PostedValue {
  switch (type) {
    case 'localized':
      return Object.fromEntries(
        locales.flatMap((locale) => {
          const name = `${key}.${locale}`;
          return form.has(name) ? [[locale, (textOf(form.get(name)) ?? '').trim()]] : [];
        })
      );
    case 'color':
      return Object.fromEntries(
        COLOR_PARTS.map((part) => [part, (textOf(form.get(`${key}.${part}`)) ?? '').trim().toLowerCase()])
      );
    case 'choiceList':
    case 'referenceList':
      return listInputs(form, key);
    case 'boolean':
      return form.has(key);
    default:
      return (textOf(form.get(key)) ?? '').trim();
  }
}

/** The value of a posted field, `null` for none, or what is wrong with it. */
function readValue(
  field: InterchangeField,
  posted: PostedValue,
  { locales, references }: CollectionFormOptions,
  maxLength = Infinity
): { value: unknown } | { code: CollectionFormCode } {
  if (typeof posted === 'boolean') return { value: posted };
  if (field.type === 'localized') {
    const texts = posted as Record<string, string>;
    if (isRequired(field) && !texts[locales[0]]) return { code: 'missingLanguage' };
    return Object.values(texts).some(({ length }) => length > maxLength) ? { code: 'tooLong' } : { value: texts };
  }
  if (field.type === 'color') return readColor(posted as Record<string, string>);
  if (posted.length === 0) return isRequired(field) ? { code: 'missing' } : { value: null };
  if (field.reference) {
    const known = references[field.reference.to];
    const ids = [posted].flat() as Array<string>;
    if (!ids.every((id) => known?.has(id))) return { code: 'unknownReference' };
    return { value: Array.isArray(posted) ? [...new Set(posted)] : posted };
  }
  if (typeof posted === 'string' && posted.length > maxLength) return { code: 'tooLong' };
  const parsed = field.schema.safeParse(field.type === 'number' ? Number(posted) : posted);
  return parsed.success ? { value: parsed.data } : { code: 'invalid' };
}

/** The value of a posted colour. The dark one replaces the other in dark mode, so it is not given alone. */
function readColor({ normal, dark }: Record<string, string>): { value: unknown } | { code: CollectionFormCode } {
  if (dark && !HEX_COLOR.test(dark)) return { code: 'invalidDark' };
  if (!normal) return dark ? { code: 'missing' } : { value: null };
  return HEX_COLOR.test(normal) ? { value: { normal, ...(dark ? { dark } : {}) } } : { code: 'invalid' };
}

/** A value as it is stored: a localized one merged over the stored texts. */
function storedValue(
  { type }: InterchangeField,
  value: unknown,
  stored: unknown,
  locales: ReadonlyArray<string>
): unknown {
  return type === 'localized'
    ? mergeLocalizedField((stored ?? null) as LocalizedString | null, value as Record<string, string>, locales)
    : value;
}

/** Whether two stored values mean the same. An unset true or false is false, and an empty list is an unset one. */
function sameValue({ type }: InterchangeField, a: unknown, b: unknown): boolean {
  switch (type) {
    case 'localized':
      return sameLocalizedName(a as LocalizedString | null, b as LocalizedString | null);
    case 'choiceList':
    case 'referenceList':
      return sameIdList((a ?? null) as Array<string> | null, (b ?? null) as Array<string> | null);
    case 'color':
      return COLOR_PARTS.every((part) => colorPart(a, part) === colorPart(b, part));
    case 'boolean':
      return Boolean(a) === Boolean(b);
    default:
      return (a ?? null) === (b ?? null);
  }
}

/** One of the colours of a stored colour, in lower case; empty for none. */
function colorPart(color: unknown, part: (typeof COLOR_PARTS)[number]): string {
  return String((color as Record<string, string | undefined> | null)?.[part] ?? '').toLowerCase();
}
