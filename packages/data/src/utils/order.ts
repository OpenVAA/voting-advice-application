import type { DataObjectData } from '../internal';

/**
 * Sort `DataObject`s in ascending order based on the `order` property, defaulting to `Infinity`, and break ties by id, the order the database gives its lists. Can be passed to `Array.prototype.sort()`.
 */
export function order<TData extends DataObjectData>(a: TData, b: TData): number {
  return (a.order ?? Infinity) - (b.order ?? Infinity) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
