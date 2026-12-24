/**
 * Compare two ids by UTF-16 code unit, so that their order depends on no locale. Can be passed to `Array.prototype.sort()`.
 * @param a - The first id.
 * @param b - The second id.
 * @returns A negative number when `a` comes first, a positive one when `b` does, and 0 only for equal ids.
 */
export function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
