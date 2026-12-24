import { collectionsOf } from './format';
import { mapLocalizedRecords } from './localizedRecords';
import { customDataRecordPaths } from './localizedValues';
import { isPlainObject } from '../../utils/isPlainObject';
import type { InterchangeCollection, InterchangeFormat } from './format';

/**
 * The stored text in locales the project does not serve, and its return into the items an import writes. `interchangeFromStoredRows` leaves that text out of the document under `unservedLocales: 'drop'` and answers it as `unservedText`; an import replaces a localized column, a choice label and a record of `custom_data` keyed by locale whole, so each item it updates gets the stored unserved keys of the values it sends back before it is written.
 */

/** The stored text of one row in locales the project does not serve: by localized column, for each choice by `String(id)`, and for each record of `custom_data` keyed by locale by its path joined with `.`, such as `rangeLabels.top`. */
export type UnservedText = {
  [column: string]: Record<string, unknown> | undefined;
  choiceLabels?: Record<string, Record<string, unknown>>;
  customData?: Record<string, Record<string, unknown>>;
};

/** The unserved text of the stored rows of each collection, under the collection's import key, by external id; a row without any is absent. */
export type StoredUnservedText = Record<string, Map<string, UnservedText>>;

/**
 * The items with the stored unserved text written back into every localized value an update sends: a value sent is extended with the stored unserved keys, a value cleared whole (`null`) becomes those keys alone, and each choice label gets the keys of the stored choice with the same id, a plain-string label becoming an object in `defaultLocale`, and a `custom_data` sent, or cleared whole, gets the stored keys of each record keyed by locale, a record it leaves out or clears becoming those keys alone and one sent as a plain string staying as sent. An item whose external id has no stored unserved text, such as a create, and a value the item does not send are left as they are. The input is not changed.
 * @param format - The format.
 * @param items - The items to write, by collection.
 * @param text - The stored unserved text, as `interchangeFromStoredRows` answers it.
 * @param defaultLocale - The locale a plain-string choice label is in.
 * @returns New items.
 */
export function withUnservedText<TItems extends object>(
  format: Pick<InterchangeFormat, 'collections'>,
  items: TItems,
  text: StoredUnservedText,
  defaultLocale: string
): TItems {
  const result = { ...items } as Record<string, ReadonlyArray<{ external_id: string }>>;
  for (const [name, collection] of collectionsOf(format))
    if (result[name])
      result[name] = result[name].map((item) =>
        restored(collection, item, text[collection.key]?.get(item.external_id), defaultLocale)
      );
  return result as TItems;
}

/** One item with its row's unserved text written back. */
function restored<TItem extends { external_id: string }>(
  collection: InterchangeCollection,
  item: TItem,
  unserved: UnservedText | undefined,
  defaultLocale: string
): TItem {
  if (!unserved) return item;
  const { choiceLabels, customData } = unserved;
  const copy: Record<string, unknown> = { ...item };
  for (const column of collection.localizedKeys) {
    const keys = unserved[column];
    if (!keys || !Object.hasOwn(copy, column)) continue;
    const value = copy[column];
    copy[column] = isPlainObject(value) ? { ...value, ...keys } : value === null ? { ...keys } : value;
  }
  if (choiceLabels && Array.isArray(copy.choices))
    copy.choices = copy.choices.map((choice: unknown) => {
      if (!isPlainObject(choice)) return choice;
      const keys = choiceLabels[String(choice.id)];
      if (!keys) return choice;
      const label = choice.label;
      if (isPlainObject(label)) return { ...choice, label: { ...label, ...keys } };
      if (typeof label === 'string') return { ...choice, label: { [defaultLocale]: label, ...keys } };
      return choice;
    });
  if (
    customData &&
    Object.hasOwn(copy, 'custom_data') &&
    (copy.custom_data === null || isPlainObject(copy.custom_data))
  )
    copy.custom_data = mapLocalizedRecords(
      copy.custom_data ?? {},
      customDataRecordPaths(collection),
      (value, path) => ({ ...value, ...customData[path.join('.')] })
    );
  return copy as TItem;
}
