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
 * The editor of a described collection: its inputs read into values in the browser, and on the server those values checked into column values or into codes, and the columns a save changes.
 *
 * A localized field is held by `<field>.<locale>` inputs, a colour as `<field>.normal` and `<field>.dark`, a list as one input per value, a true or false as a checkbox and any other field as one input, each under the field's key. Errors are codes, never text: the page maps them to its messages.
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

/** One field as it was entered. */
export type EnteredValue = string | boolean | Array<string> | Record<string, string>;

/** What was entered, by field, with the row's external id under `external_id`. */
export type CollectionFormValues = Record<string, EnteredValue>;

/** What the values are checked against. */
export type CollectionFormOptions = {
  /** The project's locales, the default first: a text in any other locale is refused. */
  locales: ReadonlyArray<string>;
  /** The ids of the project's rows that a field can refer to, by collection. */
  references: Readonly<Record<string, ReadonlySet<string>>>;
  /** The stored row, for a save of it. A field without a value then keeps its own, and in a new row it is empty. */
  stored?: CollectionRow;
};

/** The values by column, or their errors, each with what was entered. A localized value holds the entered texts, a cleared one as an empty text; the external id is null when none was given. */
export type CollectionFormResult =
  | { type: 'ok'; columns: Record<string, unknown>; externalId: string | null; values: CollectionFormValues }
  | { type: 'invalid'; errors: Array<CollectionFormError>; values: CollectionFormValues };

/** A form without errors. */
export type ParsedCollectionForm = Extract<CollectionFormResult, { type: 'ok' }>;

/**
 * Read the inputs of an editor form.
 * @param collection - The collection.
 * @param form - The form's fields.
 * @param locales - The project's locales.
 */
export function readCollectionForm(
  { editor, interchange }: AdminCollection,
  form: FormData,
  locales: ReadonlyArray<string>
): CollectionFormValues {
  return {
    ...Object.fromEntries(editor.map((key) => [key, enteredValue(form, key, interchange.fields[key], locales)])),
    external_id: (textOf(form.get('external_id')) ?? '').trim()
  };
}

/**
 * Check the values of an editor.
 * @param collection - The collection.
 * @param values - The values, as {@link readCollectionForm} reads them.
 * @param options - See {@link CollectionFormOptions}.
 * @returns `ok` with the values by column, or `invalid` with one error per failing field.
 */
export function checkCollectionValues(
  collection: AdminCollection,
  values: CollectionFormValues,
  options: CollectionFormOptions
): CollectionFormResult {
  const { editor, interchange, fields } = collection;
  const errors: Array<CollectionFormError> = Object.keys(values)
    .filter((key) => key !== 'external_id' && !editor.includes(key))
    .map((field) => ({ field, code: 'invalid' }));
  const columns: Record<string, unknown> = {};
  for (const key of editor) {
    const field = interchange.fields[key];
    const column = columnOf(interchange, key);
    if (!Object.hasOwn(values, key) && options.stored) {
      columns[column] = options.stored[column] ?? null;
      continue;
    }
    const read = readValue(field, values[key] ?? emptyValue(field), options, fields[key].maxLength);
    if ('code' in read) errors.push({ field: key, code: read.code });
    else columns[column] = read.value;
  }
  if (errors.length === 0) errors.push(...misfits(collection, columns));

  const given = values.external_id ?? '';
  const externalId = typeof given === 'string' ? given.trim() || null : null;
  // A uuid names a row of one project only, so the interchange format refuses it as a reference.
  if (typeof given !== 'string' || (externalId && isCanonicalUuid(externalId.toLowerCase())))
    errors.push({ field: 'external_id', code: 'invalid' });
  return errors.length > 0 ? { type: 'invalid', errors, values } : { type: 'ok', columns, externalId, values };
}

/**
 * The columns a new row is created with: every value the form gives, and an external id, generated when the form gives none.
 * @param collection - The collection.
 * @param parsed - What {@link checkCollectionValues} read.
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

/** The number of random characters in a generated external id. */
const EXTERNAL_ID_LENGTH = 10;

/**
 * The columns a save changes, each merged over the stored row, so that a locale without a given text is kept, as is a field left out of the values. An external id is set only where the row has none.
 * @param collection - The collection.
 * @param stored - The row as stored.
 * @param parsed - What {@link checkCollectionValues} read.
 * @param locales - The project's locales.
 * @returns The changed columns; empty when the save changes nothing.
 */
export function changedColumns(
  collection: AdminCollection,
  stored: CollectionRow,
  { columns, externalId, values }: ParsedCollectionForm,
  locales: ReadonlyArray<string>
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  for (const key of collection.editor.filter((name) => Object.hasOwn(values, name))) {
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

/** One field as the form holds it. */
function enteredValue(
  form: FormData,
  key: string,
  { type }: InterchangeField,
  locales: ReadonlyArray<string>
): EnteredValue {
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

/** What a form without an input of a field would hold of it. */
function emptyValue({ type }: InterchangeField): EnteredValue {
  switch (type) {
    case 'localized':
    case 'color':
      return {};
    case 'choiceList':
    case 'referenceList':
      return [];
    case 'boolean':
      return false;
    default:
      return '';
  }
}

/** Whether a value has the form its field is entered in. */
function hasForm(field: InterchangeField, value: EnteredValue): boolean {
  const empty = emptyValue(field);
  return typeof value === typeof empty && Array.isArray(value) === Array.isArray(empty);
}

/** The colours a colour field holds, the first of them required for the other. */
export const COLOR_PARTS = ['normal', 'dark'] as const;

/** The value of an entered field, `null` for none, or what is wrong with it. */
function readValue(
  field: InterchangeField,
  entered: EnteredValue,
  { locales, references }: CollectionFormOptions,
  maxLength = Infinity
): { value: unknown } | { code: CollectionFormCode } {
  if (!hasForm(field, entered)) return { code: 'invalid' };
  if (typeof entered === 'boolean') return { value: entered };
  if (field.type === 'localized') {
    const texts = entered as Record<string, string>;
    if (Object.keys(texts).some((locale) => !locales.includes(locale))) return { code: 'invalid' };
    if (isRequired(field) && !texts[locales[0]]) return { code: 'missingLanguage' };
    return Object.values(texts).some(({ length }) => length > maxLength) ? { code: 'tooLong' } : { value: texts };
  }
  if (field.type === 'color') return readColor(entered as Record<string, string>);
  if (entered.length === 0) return isRequired(field) ? { code: 'missing' } : { value: null };
  if (field.reference) {
    const known = references[field.reference.to];
    const ids = [entered].flat() as Array<string>;
    if (!ids.every((id) => known?.has(id))) return { code: 'unknownReference' };
    return { value: Array.isArray(entered) ? [...new Set(entered)] : entered };
  }
  if (typeof entered === 'string' && entered.length > maxLength) return { code: 'tooLong' };
  const parsed = field.schema.safeParse(field.type === 'number' ? Number(entered) : entered);
  return parsed.success ? { value: parsed.data } : { code: 'invalid' };
}

/** The value of an entered colour. The dark one replaces the other in dark mode, so it is not given alone. */
function readColor({
  normal,
  dark
}: Partial<Record<string, string>>): { value: unknown } | { code: CollectionFormCode } {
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
