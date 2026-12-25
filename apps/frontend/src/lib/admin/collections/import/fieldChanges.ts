import { isEqualJson, isPlainObject } from '@openvaa/app-shared';
import type { InterchangeChoice, InterchangeFormat } from '@openvaa/app-shared';
import type { ImportItem } from './importValues';

/**
 * The field-level changes an import makes to one item: only the paths whose value changes, each with its value before and after.
 *
 * Values are compared in a canonical form, so an unchanged re-import of an export lists nothing: `null` is the same as absent, an empty translation, an empty object and an empty list are the same as absent, objects are equal whatever their key order, a plain-text choice label is the same as that text in the default locale, a list of references is the same in any order, and other lists are compared in order.
 */

/**
 * Where in an item a value is, as changes, issues and notices name it.
 * - `field`: an item key as a whole.
 * - `locale`: one locale of a localized field.
 * - `path`: one key path of an object or a colour.
 * - `record`: one value of a record of a list, by the record's 0-based place after the import.
 * - `answer`: the answer to a question, or its comment in one locale.
 * - `choiceLabel`, `choiceValue`: one locale of a choice's label, or its value, by the choice's id.
 * - `choiceOrder`: the list of choice ids, whose `before` and `after` are those ids.
 */
export type FieldRef =
  | { at: 'field'; field: string }
  | { at: 'locale'; field: string; locale: string }
  | { at: 'path'; field: string; path: ReadonlyArray<string> }
  | { at: 'record'; field: string; index: number; member: string }
  | { at: 'answer'; field: string; question: string; locale?: string }
  | { at: 'choiceLabel'; choiceId: string; locale: string }
  | { at: 'choiceValue'; choiceId: string }
  | { at: 'choiceOrder' };

/** One changed value: where it is, its value before and after, and `cleared` when it is removed. */
export type FieldChange = { ref: FieldRef; before: unknown; after: unknown; cleared?: true };

/**
 * The item key a reference is in.
 * @param ref - The reference.
 * @returns The key; `choices` for a choice reference.
 */
export function fieldOfRef(ref: FieldRef): string {
  return 'field' in ref ? ref.field : 'choices';
}

/** What a comparison reads besides the items. */
export type FieldChangesOptions = {
  /** The project's locales, in the order their changes are listed; other locales follow alphabetically. */
  locales: ReadonlyArray<string>;
  /** The locale a plain-text choice label is read in. */
  defaultLocale: string;
  /** For each list of records, the place of each merged record among the stored ones, `undefined` for a new one. A list left out is compared place by place. */
  recordPairs?: RecordPairs;
};

/** See {@link FieldChangesOptions.recordPairs}. */
export type RecordPairs = Readonly<Record<string, ReadonlyArray<number | undefined>>>;

/** Which keys of a format's items are compared in parts, and the order changes are listed in. */
export type ChangeShape = {
  /** The localized fields, compared per locale. */
  localizedKeys: ReadonlyArray<string>;
  /** The objects compared per key path. */
  objectKeys: ReadonlyArray<string>;
  /** The lists of references, whose order means nothing. */
  referenceListKeys: ReadonlyArray<string>;
  /** The lists of records, compared record by record. */
  recordKeys: ReadonlyArray<string>;
  /** The answers, compared question by question. */
  answerKeys: ReadonlyArray<string>;
  /** The item keys in the order their changes are listed; any other key follows alphabetically. */
  order: ReadonlyArray<string>;
};

/**
 * The shape of a format's items. A key holds the same type of value in every collection of a format.
 * @param format - The format.
 * @param order - The order changes are listed in. @defaultValue the order of the collections' fields
 */
export function changeShape({ collections }: Pick<InterchangeFormat, 'collections'>, order?: ReadonlyArray<string>) {
  const all = Object.values(collections);
  return {
    localizedKeys: [...new Set(all.flatMap(({ localizedKeys }) => localizedKeys))],
    objectKeys: [...new Set(all.flatMap(({ pathRoots }) => pathRoots))].filter((key) => key !== 'choices'),
    referenceListKeys: [...new Set(all.flatMap(({ referenceListKeys }) => referenceListKeys))],
    recordKeys: [...new Set(all.flatMap(({ recordKeys }) => recordKeys))],
    answerKeys: [...new Set(all.flatMap(({ answerKeys }) => answerKeys))],
    order: order ?? [...new Set(all.flatMap(({ fields }) => Object.keys(fields)))]
  } satisfies ChangeShape;
}

/**
 * The changes from a stored item to its merge.
 *
 * Localized fields and choice labels are listed per locale, objects per leaf key path, choices per label locale and value with one `order` entry when the list of ids changes (an added or removed choice included), and any other key as a whole. `external_id` is never listed. A choice that is added lists its labels and value; a removed one shows only in `order`.
 * @param shape - The shape of the format's items.
 * @param stored - The stored item in its interchange form, or `undefined` for a create, whose every set value is listed with `before` undefined.
 * @param merged - The merged item.
 * @param options - The project's locales and default locale.
 * @returns The changes, in field order; empty when nothing changes.
 */
export function fieldChanges(
  shape: ChangeShape,
  stored: Readonly<ImportItem> | undefined,
  merged: Readonly<ImportItem>,
  options: FieldChangesOptions
): Array<FieldChange> {
  const before: Readonly<ImportItem> = stored ?? {};
  const changes: Array<FieldChange> = [];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(merged)])]
    .filter((key) => key !== 'external_id')
    .sort((a, b) => rank(a, shape.order) - rank(b, shape.order) || a.localeCompare(b));

  for (const field of keys) {
    if (shape.localizedKeys.includes(field))
      changes.push(
        ...localeChanges(before[field], merged[field], options, (locale) => ({ at: 'locale', field, locale }))
      );
    else if (shape.objectKeys.includes(field))
      changes.push(...objectChanges(field, canonical(before[field]), canonical(merged[field]), []));
    else if (shape.recordKeys.includes(field))
      changes.push(...recordChanges(field, before[field], merged[field], options.recordPairs?.[field]));
    else if (shape.answerKeys.includes(field))
      changes.push(...answerChanges(field, before[field], merged[field], options));
    else if (field === 'choices') changes.push(...choiceChanges(before.choices, merged.choices, options));
    else {
      const from = canonicalValue(before[field]);
      const to = canonicalValue(merged[field]);
      const same = shape.referenceListKeys.includes(field)
        ? isEqualJson(sorted(from), sorted(to))
        : isEqualJson(from, to);
      if (!same) changes.push(change({ at: 'field', field }, from, to));
    }
  }
  return changes;
}

/**
 * Whether a merge changes nothing.
 * @param shape - The shape of the format's items.
 * @param stored - The stored item in its interchange form, or `undefined` for a create.
 * @param merged - The merged item.
 * @param options - The project's locales and default locale.
 * @returns `true` when {@link fieldChanges} lists nothing.
 */
export function isUnchanged(
  shape: ChangeShape,
  stored: Readonly<ImportItem> | undefined,
  merged: Readonly<ImportItem>,
  options: FieldChangesOptions
): boolean {
  return fieldChanges(shape, stored, merged, options).length === 0;
}

/** The position of a value in an order, past its end for any other value. */
function rank(value: string, order: ReadonlyArray<string>): number {
  const index = order.indexOf(value);
  return index < 0 ? order.length : index;
}

/** A change with its `cleared` flag when the value is removed. */
function change(ref: FieldRef, before: unknown, after: unknown): FieldChange {
  return { ref, before, after, ...(after === undefined && before !== undefined ? { cleared: true as const } : {}) };
}

/** The changed locales of two localized values, in the project's locale order, each named by `refOf`. */
function localeChanges(
  before: unknown,
  after: unknown,
  options: FieldChangesOptions,
  refOf: (locale: string) => FieldRef,
  defaultLocale?: string
): Array<FieldChange> {
  const from = translations(before, defaultLocale);
  const to = translations(after, defaultLocale);
  const locales = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort(
    (a, b) => rank(a, options.locales) - rank(b, options.locales) || a.localeCompare(b)
  );
  return locales
    .filter((locale) => from[locale] !== to[locale])
    .map((locale) => change(refOf(locale), from[locale], to[locale]));
}

/** The non-empty texts of a localized value by locale; a plain text is read in `defaultLocale` when one is given. */
function translations(value: unknown, defaultLocale?: string): Record<string, string> {
  if (typeof value === 'string' && defaultLocale !== undefined) return value === '' ? {} : { [defaultLocale]: value };
  if (!isPlainObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')
  );
}

/** The changed leaves of two canonical JSON values of `field`, by key path; a value that is not an object on either side is a leaf. */
function objectChanges(field: string, before: unknown, after: unknown, path: Array<string>): Array<FieldChange> {
  if (isEqualJson(before, after)) return [];
  if (isPlainObject(before) || isPlainObject(after)) {
    const from = isPlainObject(before) ? before : {};
    const to = isPlainObject(after) ? after : {};
    if ((before === undefined || isPlainObject(before)) && (after === undefined || isPlainObject(after))) {
      const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
      return keys.flatMap((key) => objectChanges(field, from[key], to[key], [...path, key]));
    }
  }
  return [change({ at: 'path', field, path }, before, after)];
}

/** The changed values of each record of a list; a stored record that no merged one is paired with is not listed. */
function recordChanges(
  field: string,
  before: unknown,
  after: unknown,
  pairs?: ReadonlyArray<number | undefined>
): Array<FieldChange> {
  const from = (Array.isArray(before) ? before : []) as Array<ImportItem>;
  const to = (Array.isArray(after) ? after : []) as Array<ImportItem>;
  return to.flatMap((record, index) => {
    const position = pairs ? pairs[index] : index;
    const stored = (position === undefined ? undefined : from[position]) ?? {};
    return [...new Set([...Object.keys(stored), ...Object.keys(record)])]
      .filter((member) => !isEqualJson(canonical(stored[member]), canonical(record[member])))
      .map((member) =>
        change({ at: 'record', field, index, member }, canonical(stored[member]), canonical(record[member]))
      );
  });
}

/** The changed answers and comments, by question. A plain answer beside text by locale is text in the default locale, as a comment is. */
function answerChanges(
  field: string,
  before: unknown,
  after: unknown,
  options: FieldChangesOptions
): Array<FieldChange> {
  const from = (isPlainObject(before) ? before : {}) as Record<string, ImportItem | undefined>;
  const to = (isPlainObject(after) ? after : {}) as Record<string, ImportItem | undefined>;
  return [...new Set([...Object.keys(from), ...Object.keys(to)])].flatMap((question) => {
    let values = [canonical(from[question]?.value), canonical(to[question]?.value)];
    if (values.some(isPlainObject))
      values = values.map((value) => (typeof value === 'string' ? { [options.defaultLocale]: value } : value));
    return [
      ...(isEqualJson(values[0], values[1]) ? [] : [change({ at: 'answer', field, question }, values[0], values[1])]),
      ...localeChanges(
        from[question]?.info,
        to[question]?.info,
        options,
        (locale) => ({ at: 'answer', field, question, locale }),
        options.defaultLocale
      )
    ];
  });
}

/** The changes of two choice lists: the id order, then each merged choice's label locales and value. */
function choiceChanges(before: unknown, after: unknown, options: FieldChangesOptions): Array<FieldChange> {
  const from = choiceList(before);
  const to = choiceList(after);
  const changes: Array<FieldChange> = [];
  const idsBefore = from.map(({ id }) => id);
  const idsAfter = to.map(({ id }) => id);
  if (!isEqualJson(idsBefore, idsAfter))
    changes.push(
      change({ at: 'choiceOrder' }, from.length > 0 ? idsBefore : undefined, to.length > 0 ? idsAfter : undefined)
    );
  for (const choice of to) {
    const choiceId = choice.id;
    const previous = from.find(({ id }) => id === choiceId);
    changes.push(
      ...localeChanges(
        previous?.label,
        choice.label,
        options,
        (locale) => ({ at: 'choiceLabel', choiceId, locale }),
        options.defaultLocale
      )
    );
    const valueBefore = canonical(previous?.normalizableValue);
    const valueAfter = canonical(choice.normalizableValue);
    if (!Object.is(valueBefore, valueAfter))
      changes.push(change({ at: 'choiceValue', choiceId }, valueBefore, valueAfter));
  }
  return changes;
}

/** The choices of a value, or none when it is not a list. */
function choiceList(value: unknown): Array<InterchangeChoice> {
  return Array.isArray(value) ? (value as Array<InterchangeChoice>) : [];
}

/** A whole item value in canonical form: as {@link canonical}, and an empty list, such as an empty scope list, is `undefined`. */
function canonicalValue(value: unknown): unknown {
  return Array.isArray(value) && value.length === 0 ? undefined : canonical(value);
}

/** A list of references in one order; any other value as it is. */
function sorted(value: unknown): unknown {
  return Array.isArray(value) ? [...value].sort() : value;
}

/** A JSON value in canonical form: `null` and an empty object become `undefined`, and an object loses its keys whose value does. Lists are kept as they are, and key order is left alone; {@link isEqualJson} ignores it. */
function canonical(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) return value;
  if (!isPlainObject(value)) return value;
  const entries = Object.entries(value)
    .map(([key, entry]) => [key, canonical(entry)] as const)
    .filter(([, entry]) => entry !== undefined);
  return entries.length === 0 ? undefined : Object.fromEntries(entries);
}
