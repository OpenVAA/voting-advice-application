import { compareIds } from '@openvaa/core';
import type { DataObjectData } from '../internal';

/**
 * Sort `DataObject`s in ascending order based on the `order` property, defaulting to `Infinity`, and break ties by id, the order the database gives its lists. Can be passed to `Array.prototype.sort()`.
 */
export function order<TData extends DataObjectData>(a: TData, b: TData): number {
  return (a.order ?? Infinity) - (b.order ?? Infinity) || compareIds(a.id, b.id);
}
