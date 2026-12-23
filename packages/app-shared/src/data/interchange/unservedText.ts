import { INTERCHANGE_LOCALIZED_KEYS } from './localizedValues';
import { LOCALIZED_CUSTOM_DATA_KEYS } from './parseQuestionInterchange';
import { isPlainObject } from '../utils/isPlainObject';

/**
 * The stored question and category text in locales the project does not serve, and its return into the items an import writes. `questionInterchangeFromStoredRows` leaves that text out of the document under `unservedLocales: 'drop'` and answers it as `unservedText`; an import replaces a localized column, a choice label and a localized record of a question's `custom_data` whole, so each item it updates gets the stored unserved keys of the values it sends back before it is written.
 */

/** A localized column of a stored row. */
type LocalizedColumn = (typeof INTERCHANGE_LOCALIZED_KEYS)[number];

/** A localized record of a question's `custom_data`. */
export type LocalizedCustomDataKey = (typeof LOCALIZED_CUSTOM_DATA_KEYS)[number];

/** The stored text of one row in locales the project does not serve: by column, for each choice by `String(id)`, and for each localized record of a question's `custom_data` by its key. */
export type UnservedText = Partial<Record<LocalizedColumn, Record<string, unknown>>> & {
  choiceLabels?: Record<string, Record<string, unknown>>;
  customData?: Partial<Record<LocalizedCustomDataKey, Record<string, unknown>>>;
};

/** The unserved text of the stored categories and questions, by external id; a row without any is absent. */
export type StoredUnservedText = {
  categories: Map<string, UnservedText>;
  questions: Map<string, UnservedText>;
};

/**
 * The items with the stored unserved text written back into every localized value an update sends: a value sent is extended with the stored unserved keys, a value cleared whole (`null`) becomes those keys alone, and each choice label gets the keys of the stored choice with the same id, a plain-string label becoming an object in `defaultLocale`, and a `custom_data` sent, or cleared whole, gets the stored keys of each localized record, a record it leaves out or clears becoming those keys alone. An item whose external id has no stored unserved text, such as a create, and a value the item does not send are left as they are. The input is not changed.
 * @param items - The items to write, categories and questions.
 * @param text - The stored unserved text, as `questionInterchangeFromStoredRows` answers it.
 * @param defaultLocale - The locale a plain-string choice label is in.
 * @returns New items.
 */
export function withStoredUnservedText<
  TCategory extends { external_id: string },
  TQuestion extends { external_id: string }
>(
  items: { question_categories: ReadonlyArray<TCategory>; questions: ReadonlyArray<TQuestion> },
  text: StoredUnservedText,
  defaultLocale: string
): { question_categories: Array<TCategory>; questions: Array<TQuestion> } {
  return {
    question_categories: items.question_categories.map((item) =>
      restored(item, text.categories.get(item.external_id), defaultLocale)
    ),
    questions: items.questions.map((item) => restored(item, text.questions.get(item.external_id), defaultLocale))
  };
}

/** One item with its row's unserved text written back. */
function restored<TItem extends { external_id: string }>(
  item: TItem,
  unserved: UnservedText | undefined,
  defaultLocale: string
): TItem {
  if (!unserved) return item;
  const copy: Record<string, unknown> = { ...item };
  for (const column of INTERCHANGE_LOCALIZED_KEYS) {
    const keys = unserved[column];
    if (!keys || !Object.hasOwn(copy, column)) continue;
    const value = copy[column];
    copy[column] = isPlainObject(value) ? { ...value, ...keys } : value === null ? { ...keys } : value;
  }
  const labels = unserved.choiceLabels;
  if (labels && Array.isArray(copy.choices))
    copy.choices = copy.choices.map((choice: unknown) => {
      if (!isPlainObject(choice)) return choice;
      const keys = labels[String(choice.id)];
      if (!keys) return choice;
      const label = choice.label;
      if (isPlainObject(label)) return { ...choice, label: { ...label, ...keys } };
      if (typeof label === 'string') return { ...choice, label: { [defaultLocale]: label, ...keys } };
      return choice;
    });
  const customData = unserved.customData;
  if (
    customData &&
    Object.hasOwn(copy, 'custom_data') &&
    (copy.custom_data === null || isPlainObject(copy.custom_data))
  ) {
    const next: Record<string, unknown> = { ...copy.custom_data };
    for (const key of LOCALIZED_CUSTOM_DATA_KEYS) {
      const keys = customData[key];
      if (!keys) continue;
      const value = next[key];
      next[key] = isPlainObject(value) ? { ...value, ...keys } : { ...keys };
    }
    copy.custom_data = next;
  }
  return copy as TItem;
}
