/**
 * The smallest gap between two neighbouring keys that a new key may be placed in.
 */
export const ORDER_KEY_EPSILON = 1e-9;

/**
 * A row of an ordered sibling list, in the shape `bySortOrderThenId` takes.
 */
export type KeyedRow = { id: string; sort_order: number | null };

/**
 * A new order key for one row.
 */
export type KeyMove = { id: string; sort_order: number };

/**
 * A key strictly between two optional neighbours.
 * @param before - The key of the row before, if any.
 * @param after - The key of the row after, if any.
 * @returns The key, or `undefined` when the gap is exhausted.
 */
export function keyBetween(before?: number | null, after?: number | null): number | undefined {
  void before;
  void after;
  throw new Error('not implemented');
}

/**
 * Even keys for a list in its desired order.
 * @param rows - The stored rows.
 * @param desired - The ids in their desired order.
 * @returns The moves of the rows whose key changes.
 */
export function evenKeys(rows: ReadonlyArray<KeyedRow>, desired: ReadonlyArray<string>): Array<KeyMove> {
  void rows;
  void desired;
  throw new Error('not implemented');
}

/**
 * The fewest key writes that put the rows in the desired order.
 * @param stored - The stored rows.
 * @param desired - The ids in their desired order.
 * @returns The moves.
 */
export function diffToMoves(stored: ReadonlyArray<KeyedRow>, desired: ReadonlyArray<string>): Array<KeyMove> {
  void stored;
  void desired;
  throw new Error('not implemented');
}
