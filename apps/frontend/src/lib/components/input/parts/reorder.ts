import type { ComponentContext } from '#lib/contexts/component/index.ts';

/**
 * The name of an item's position in a list, e.g. "item 2 of 3".
 * @param t - The translation function.
 * @param index - The item's zero-based index.
 * @param count - The number of items in the list.
 */
export function itemPosition(t: ComponentContext['t'], index: number, count: number): string {
  return t('components.input.itemPosition', { position: String(index + 1), count: String(count) });
}
