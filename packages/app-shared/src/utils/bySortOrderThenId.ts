import { compareIds } from '@openvaa/core';

/**
 * Order rows the way the database orders its lists, by `sort_order` with nulls last and then by id. Can be passed to `Array.prototype.sort()`.
 * @param a - The first row.
 * @param b - The second row.
 * @returns A negative number when `a` comes first, a positive one when `b` does, and 0 only for equal `sort_order` and id.
 */
export function bySortOrderThenId(
  a: { id: string; sort_order: number | null },
  b: { id: string; sort_order: number | null }
): number {
  if (a.sort_order !== b.sort_order) {
    if (a.sort_order == null) return 1;
    if (b.sort_order == null) return -1;
    return a.sort_order - b.sort_order;
  }
  return compareIds(a.id, b.id);
}
