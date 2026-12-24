import { isPlainObject } from '../utils/isPlainObject';

/**
 * The walk over the localized values of a category or a question: its `name`, `short_name` and `info`, and each choice's `label`, wherever each is an object.
 */

/** The top-level localized keys of a category or a question. */
export const INTERCHANGE_LOCALIZED_KEYS = ['name', 'short_name', 'info'] as const;

/** A localized value with its path relative to its item: `[key]` or `['choices', index, 'label']`. */
type LocalizedValueCallback<TResult> = (value: Record<string, unknown>, path: Array<string | number>) => TResult;

/**
 * A copy of an item with each localized object replaced by `fn`'s result, the key or the label deleted where `fn` answers `undefined`. A value or label that is not an object is kept as it is.
 * @param item - A category or a question.
 * @param fn - The replacement of one localized object.
 */
export function mapLocalizedValues<TItem extends Record<string, unknown>>(
  item: TItem,
  fn: LocalizedValueCallback<Record<string, unknown> | undefined>
): TItem {
  const result: Record<string, unknown> = { ...item };
  for (const key of INTERCHANGE_LOCALIZED_KEYS) {
    const value = item[key];
    if (!isPlainObject(value)) continue;
    const mapped = fn(value, [key]);
    if (mapped === undefined) delete result[key];
    else result[key] = mapped;
  }
  if (Array.isArray(item.choices))
    result.choices = item.choices.map((choice: unknown, index) => {
      if (!isPlainObject(choice) || !isPlainObject(choice.label)) return choice;
      const mapped = fn(choice.label, ['choices', index, 'label']);
      const copy: Record<string, unknown> = { ...choice };
      if (mapped === undefined) delete copy.label;
      else copy.label = mapped;
      return copy;
    });
  return result as TItem;
}

/**
 * Call `fn` on each localized object of an item, in key order, then on each choice label.
 * @param item - A category or a question.
 * @param fn - Called with each localized object and its path.
 */
export function forEachLocalizedValue(item: Record<string, unknown>, fn: LocalizedValueCallback<void>): void {
  for (const key of INTERCHANGE_LOCALIZED_KEYS) {
    const value = item[key];
    if (isPlainObject(value)) fn(value, [key]);
  }
  if (Array.isArray(item.choices))
    item.choices.forEach((choice: unknown, index) => {
      if (isPlainObject(choice) && isPlainObject(choice.label)) fn(choice.label, ['choices', index, 'label']);
    });
}
