import type { ComponentContext } from '#lib/contexts/component/index.ts';

/**
 * A direction in which an item of a list can be moved.
 */
export type MoveDirection = 'up' | 'down';

/**
 * Swap the item at `index` with its neighbour in `direction`.
 * @param items - The list to reorder. It is not changed.
 * @param index - The index of the item to move.
 * @param direction - Which way to move it.
 * @returns A new list with the two items swapped, or `undefined` when the item is at that end of the list or `index` is out of range.
 */
export function swapAdjacent<TItem>(
  items: ReadonlyArray<TItem>,
  index: number,
  direction: MoveDirection
): Array<TItem> | undefined {
  const to = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return undefined;
  const next = [...items];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/**
 * Focus a moved item's move button of `direction`, or its button of the other direction when that one is missing or disabled.
 * @param find - Returns the moved item's move button of a direction, as rendered now.
 * @param direction - The direction of the button that was pressed.
 */
export function focusMoveButton(
  find: (direction: MoveDirection) => HTMLButtonElement | null | undefined,
  direction: MoveDirection
): void {
  const pressed = find(direction);
  if (pressed && !pressed.disabled) pressed.focus();
  else find(direction === 'up' ? 'down' : 'up')?.focus();
}

/**
 * The name of an item's position in a list, e.g. "item 2 of 3".
 * @param t - The translation function.
 * @param index - The item's zero-based index.
 * @param count - The number of items in the list.
 */
export function itemPosition(t: ComponentContext['t'], index: number, count: number): string {
  return t('components.input.itemPosition', { position: String(index + 1), count: String(count) });
}
