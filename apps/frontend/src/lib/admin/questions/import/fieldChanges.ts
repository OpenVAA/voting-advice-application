import { isEqualJson } from '@openvaa/app-shared';
import type { InterchangeChoice } from '@openvaa/app-shared';

/**
 * The field-level changes an import makes to one item: only the paths whose value changes, each with its value before and after.
 *
 * Values are compared in a canonical form, so an unchanged re-import of an export lists nothing: `null` is the same as absent, an empty translation, an empty object and an empty list are the same as absent, objects are equal whatever their key order, a plain-text choice label is the same as that text in the default locale, and lists are compared in order.
 */

/**
 * One changed value.
 * - `field`: the item key.
 * - `locale`: for a localized field or a choice label, the locale.
 * - `choiceId`: for a choice's label or value, the `String` of its id.
 * - `key`: for a choice, `label`, `normalizableValue`, or `order` for the list of ids (whose `before` and `after` are those ids as text).
 * - `path`: for `custom_data`, `settings` and `color`, the key path of the value.
 * - `cleared`: set when a value is removed.
 */
export type FieldChange = {
  field: string;
  locale?: string;
  choiceId?: string;
  key?: 'label' | 'normalizableValue' | 'order';
  path?: ReadonlyArray<string>;
  before: unknown;
  after: unknown;
  cleared?: boolean;
};

/** What a comparison reads besides the items. */
export type FieldChangesOptions = {
  /** The project's locales, in the order their changes are listed; other locales follow alphabetically. */
  locales: ReadonlyArray<string>;
  /** The locale a plain-text choice label is read in. */
  defaultLocale: string;
};

/** An item of either kind, read key by key. */
type Item = Readonly<Record<string, unknown>>;

/** The item keys in the order their changes are listed; any other key follows alphabetically. */
const FIELD_ORDER: ReadonlyArray<string> = [
  'type',
  'category',
  'category_type',
  'name',
  'short_name',
  'info',
  'color',
  'subtype',
  'custom_data',
  'choices',
  'settings',
  'allow_open',
  'required',
  'draft',
  'sort_order',
  'elections',
  'constituencies',
  'election_rounds',
  'entity_type'
];

/** The localized fields, compared per locale. */
const LOCALIZED_KEYS: ReadonlyArray<string> = ['name', 'short_name', 'info'];

/** The objects compared per key path. */
const OBJECT_KEYS: ReadonlyArray<string> = ['color', 'custom_data', 'settings'];

/**
 * The changes from a stored item to its merge.
 *
 * Localized fields and choice labels are listed per locale, objects per leaf key path, choices per label locale and value with one `order` entry when the list of ids changes (an added or removed choice included), and any other key as a whole. `external_id` is never listed. A choice that is added lists its labels and value; a removed one shows only in `order`.
 * @param stored - The stored item in its interchange form, or `undefined` for a create, whose every set value is listed with `before` undefined.
 * @param merged - The merged item.
 * @param options - The project's locales and default locale.
 * @returns The changes, in field order; empty when nothing changes.
 */
export function fieldChanges(stored: Item | undefined, merged: Item, options: FieldChangesOptions): Array<FieldChange> {
  const before: Item = stored ?? {};
  const changes: Array<FieldChange> = [];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(merged)])]
    .filter((key) => key !== 'external_id')
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  for (const field of keys) {
    if (LOCALIZED_KEYS.includes(field))
      for (const change of localeChanges(before[field], merged[field], options)) changes.push({ field, ...change });
    else if (OBJECT_KEYS.includes(field))
      for (const change of objectChanges(canonical(before[field]), canonical(merged[field]), []))
        changes.push({ field, ...change });
    else if (field === 'choices') changes.push(...choiceChanges(before.choices, merged.choices, options));
    else {
      const from = canonicalValue(before[field]);
      const to = canonicalValue(merged[field]);
      if (!isEqualJson(from, to)) changes.push(change({ field }, from, to));
    }
  }
  return changes;
}

/**
 * Whether a merge changes nothing.
 * @param stored - The stored item in its interchange form, or `undefined` for a create.
 * @param merged - The merged item.
 * @param options - The project's locales and default locale.
 * @returns `true` when {@link fieldChanges} lists nothing.
 */
export function isUnchanged(stored: Item | undefined, merged: Item, options: FieldChangesOptions): boolean {
  return fieldChanges(stored, merged, options).length === 0;
}

/** The position of an item key in {@link FIELD_ORDER}, past its end for any other key. */
function rank(field: string): number {
  const index = FIELD_ORDER.indexOf(field);
  return index < 0 ? FIELD_ORDER.length : index;
}

/** A change with its `cleared` flag when the value is removed. */
function change<TChange extends Partial<Omit<FieldChange, 'before' | 'after' | 'cleared'>>>(
  where: TChange,
  before: unknown,
  after: unknown
): TChange & Pick<FieldChange, 'before' | 'after' | 'cleared'> {
  return { ...where, before, after, ...(after === undefined && before !== undefined ? { cleared: true } : {}) };
}

/** The changed locales of two localized values, in the project's locale order. */
function localeChanges(
  before: unknown,
  after: unknown,
  options: FieldChangesOptions
): Array<Pick<FieldChange, 'locale' | 'before' | 'after' | 'cleared'>> {
  const from = translations(before);
  const to = translations(after);
  const locales = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort(
    (a, b) => localeRank(a, options) - localeRank(b, options) || a.localeCompare(b)
  );
  return locales
    .filter((locale) => from[locale] !== to[locale])
    .map((locale) => change({ locale }, from[locale], to[locale]));
}

/** The position of a locale in the project's locales, past their end for any other locale. */
function localeRank(locale: string, options: FieldChangesOptions): number {
  const index = options.locales.indexOf(locale);
  return index < 0 ? options.locales.length : index;
}

/** The non-empty texts of a localized value by locale; a plain text is read in `defaultLocale` when one is given. */
function translations(value: unknown, defaultLocale?: string): Record<string, string> {
  if (typeof value === 'string' && defaultLocale !== undefined) return value === '' ? {} : { [defaultLocale]: value };
  if (!isPlainObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '')
  );
}

/** The changed leaves of two canonical JSON values, by key path; a value that is not an object on either side is a leaf. */
function objectChanges(
  before: unknown,
  after: unknown,
  path: Array<string>
): Array<Pick<FieldChange, 'path' | 'before' | 'after' | 'cleared'>> {
  if (isEqualJson(before, after)) return [];
  if (isPlainObject(before) || isPlainObject(after)) {
    const from = isPlainObject(before) ? before : {};
    const to = isPlainObject(after) ? after : {};
    if ((before === undefined || isPlainObject(before)) && (after === undefined || isPlainObject(after))) {
      const keys = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort();
      return keys.flatMap((key) => objectChanges(from[key], to[key], [...path, key]));
    }
  }
  return [change({ path }, before, after)];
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
      change(
        { field: 'choices', key: 'order' as const },
        from.length > 0 ? idsBefore.map(String) : undefined,
        to.length > 0 ? idsAfter.map(String) : undefined
      )
    );
  for (const choice of to) {
    const previous = from.find(({ id }) => typeof id === typeof choice.id && Object.is(id, choice.id));
    const where = { field: 'choices', choiceId: String(choice.id) };
    const labelsBefore = translations(previous?.label, options.defaultLocale);
    for (const entry of localeChanges(labelsBefore, translations(choice.label, options.defaultLocale), options))
      changes.push({ ...where, key: 'label', ...entry });
    const valueBefore = canonical(previous?.normalizableValue);
    const valueAfter = canonical(choice.normalizableValue);
    if (!Object.is(valueBefore, valueAfter))
      changes.push(change({ ...where, key: 'normalizableValue' as const }, valueBefore, valueAfter));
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

/** Whether a value is a plain JSON object. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
