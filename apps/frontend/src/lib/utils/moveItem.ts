/**
 * Move an item of a list, shifting the others.
 * @param items - The list to reorder. It is not changed.
 * @param from - The index of the item to move.
 * @param to - The index it takes.
 * @returns A new list, or `undefined` when either index is out of range or the item is already there.
 */
export function moveItem<TItem>(items: ReadonlyArray<TItem>, from: number, to: number): Array<TItem> | undefined {
  if (from === to || !(from in items) || !(to in items)) return undefined;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
