import { mapLocalizedRecords } from './localizedRecords';
import { isPlainObject } from '../../utils/isPlainObject';
import type { InterchangeCollection } from './format';

/**
 * The walks over the localized values of an item: its localized fields and each choice's `label`, wherever each is an object, and the records of its `custom_data` that are keyed by locale.
 */

/** A localized value with its path relative to its item: `[key]`, `['choices', index, 'label']` or `['custom_data', ...keys]`. */
type LocalizedValueCallback<TResult> = (value: Record<string, unknown>, path: Array<string | number>) => TResult;

/**
 * A copy of an item with each localized object replaced by `fn`'s result, the key or the label deleted where `fn` answers `undefined`. A value or label that is not an object is kept as it is, and so are the locales inside answers, whose question alone tells whether a value is text by locale.
 * @param collection - The item's collection.
 * @param item - An item or a stored row.
 * @param fn - The replacement of one localized object.
 */
export function mapLocalizedValues<TItem extends object>(
  { localizedKeys }: Pick<InterchangeCollection, 'localizedKeys'>,
  item: TItem,
  fn: LocalizedValueCallback<Record<string, unknown> | undefined>
): TItem {
  const result = { ...item } as Record<string, unknown>;
  for (const key of localizedKeys) {
    const value = result[key];
    if (isPlainObject(value)) setOrDelete(result, key, fn(value, [key]));
  }
  if (Array.isArray(result.choices))
    result.choices = result.choices.map((choice: unknown, index) => {
      if (!isPlainObject(choice) || !isPlainObject(choice.label)) return choice;
      const copy: Record<string, unknown> = { ...choice };
      setOrDelete(copy, 'label', fn(choice.label, ['choices', index, 'label']));
      return copy;
    });
  return result as TItem;
}

/**
 * A copy of an item with each record of its `custom_data` that is keyed by locale replaced by `fn`'s result, as {@link mapLocalizedRecords} replaces it.
 * @param collection - The item's collection.
 * @param item - An item or a stored row.
 * @param fn - The replacement of one record.
 */
export function mapCustomDataRecords<TItem extends object>(
  collection: Pick<InterchangeCollection, 'fields'>,
  item: TItem,
  fn: LocalizedValueCallback<Record<string, unknown> | undefined>
): TItem {
  const paths = customDataRecordPaths(collection);
  const { custom_data } = item as Record<string, unknown>;
  if (!paths.length || !isPlainObject(custom_data)) return item;
  return {
    ...item,
    custom_data: mapLocalizedRecords(custom_data, paths, (value, path) => fn(value, ['custom_data', ...path]))
  };
}

/**
 * Call `fn` on each localized object of an item, in field order, then on each choice label.
 * @param collection - The item's collection.
 * @param item - An item.
 * @param fn - Called with each localized object and its path.
 */
export function forEachLocalizedValue(
  collection: Pick<InterchangeCollection, 'localizedKeys'>,
  item: object,
  fn: LocalizedValueCallback<void>
): void {
  mapLocalizedValues(collection, item, (value, path) => {
    fn(value, path);
    return value;
  });
}

/**
 * The paths, within a collection's `custom_data`, of the values that are records keyed by locale.
 * @param collection - The collection.
 */
export function customDataRecordPaths({
  fields
}: Pick<InterchangeCollection, 'fields'>): ReadonlyArray<ReadonlyArray<string>> {
  return fields.custom_data?.localizedPaths ?? [];
}

/** Set a key, or delete it when the value is `undefined`. */
function setOrDelete(target: Record<string, unknown>, key: string, value: unknown): void {
  if (value === undefined) delete target[key];
  else target[key] = value;
}
