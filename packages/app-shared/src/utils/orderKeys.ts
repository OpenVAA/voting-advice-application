/**
 * The smallest gap between two neighbouring keys that a new key may be placed in. A narrower gap counts as exhausted, which also keeps keys well clear of the subnormal range.
 */
export const ORDER_KEY_EPSILON = 1e-9;

/**
 * A row of an ordered sibling list, in the shape `bySortOrderThenId` takes.
 */
export type OrderKeyedRow = { id: string; sort_order: number | null };

/**
 * A new order key for one row.
 */
export type OrderKeyMove = { id: string; sort_order: number };

/**
 * A key strictly between two optional neighbours: their midpoint, `after − 1` before the first row, `before + 1` after the last row, or `0` in an empty list.
 * @param before - The key of the row before, if any.
 * @param after - The key of the row after, if any.
 * @returns The key, or `undefined` when the neighbours are not in order or their gap is narrower than {@link ORDER_KEY_EPSILON}.
 */
export function orderKeyBetween(before?: number | null, after?: number | null): number | undefined {
  const hasBefore = before != null;
  const hasAfter = after != null;
  if (!hasBefore && !hasAfter) return 0;
  let key: number;
  if (hasBefore && hasAfter) {
    if (!(after - before >= ORDER_KEY_EPSILON)) return undefined;
    key = before + (after - before) / 2;
  } else if (hasBefore) {
    key = before + 1;
  } else {
    key = after! - 1;
  }
  return isStrictlyBetween(key, before, after) ? key : undefined;
}

/**
 * Even keys `0 … n − 1` for a list in its desired order.
 * @param rows - The stored rows of one sibling list.
 * @param desired - The ids of the same rows in their desired order.
 * @returns The moves, in desired order, of the rows whose key changes.
 * @throws RangeError when `desired` is not a permutation of the ids of `rows`.
 */
export function evenOrderKeys(rows: ReadonlyArray<OrderKeyedRow>, desired: ReadonlyArray<string>): Array<OrderKeyMove> {
  const stored = storedKeysInOrder(rows, desired);
  const moves = new Array<OrderKeyMove>();
  desired.forEach((id, index) => {
    if (stored[index] !== index) moves.push({ id, sort_order: index });
  });
  return moves;
}

/**
 * The fewest key writes that put a sibling list in the desired order under `bySortOrderThenId`. The rows whose stored keys already increase along the desired order (a longest such run) keep their keys; every other row gets a key between its new neighbours. When a gap is exhausted the whole list is re-keyed with {@link evenOrderKeys}.
 * @param stored - The stored rows of one sibling list.
 * @param desired - The ids of the same rows in their desired order.
 * @returns The moves, in desired order. After they are applied, every key of the list is finite and strictly increasing in desired order.
 * @throws RangeError when `desired` is not a permutation of the ids of `stored`.
 */
export function orderKeyMoves(
  stored: ReadonlyArray<OrderKeyedRow>,
  desired: ReadonlyArray<string>
): Array<OrderKeyMove> {
  const keys = storedKeysInOrder(stored, desired);
  const anchors = longestIncreasingRun(keys);
  if (anchors.length === 0) return evenOrderKeys(stored, desired);

  const final = new Array<number>(keys.length);
  for (const index of anchors) final[index] = keys[index]!;

  const first = anchors[0];
  for (let i = 0; i < first; i++) final[i] = keys[first]! - (first - i);
  const last = anchors[anchors.length - 1];
  for (let i = last + 1; i < keys.length; i++) final[i] = keys[last]! + (i - last);
  for (let a = 0; a < anchors.length - 1; a++) {
    const low = anchors[a];
    const high = anchors[a + 1];
    const count = high - low - 1;
    if (count === 0) continue;
    const step = (keys[high]! - keys[low]!) / (count + 1);
    if (!(step >= ORDER_KEY_EPSILON)) return evenOrderKeys(stored, desired);
    for (let i = 1; i <= count; i++) final[low + i] = keys[low]! + step * i;
  }

  const moves = new Array<OrderKeyMove>();
  for (let i = 0; i < final.length; i++) {
    const key = final[i];
    if (key === keys[i]) continue;
    if (!isStrictlyBetween(key, final[i - 1], final[i + 1])) return evenOrderKeys(stored, desired);
    moves.push({ id: desired[i], sort_order: key });
  }
  return moves;
}

/**
 * Whether a key is finite and strictly between its optional neighbours.
 */
function isStrictlyBetween(key: number, before?: number | null, after?: number | null): boolean {
  return Number.isFinite(key) && (before == null || before < key) && (after == null || key < after);
}

/**
 * The stored keys of the rows, taken in desired order.
 * @throws RangeError when `desired` is not a permutation of the ids of `rows`.
 */
function storedKeysInOrder(rows: ReadonlyArray<OrderKeyedRow>, desired: ReadonlyArray<string>): Array<number | null> {
  const byId = new Map<string, number | null>();
  for (const row of rows) byId.set(row.id, row.sort_order);
  if (byId.size !== rows.length) throw new RangeError('The stored rows repeat an id.');
  if (desired.length !== rows.length) throw new RangeError('The desired order does not list every stored row once.');
  const seen = new Set<string>();
  return desired.map((id) => {
    if (seen.has(id) || !byId.has(id)) throw new RangeError('The desired order does not list every stored row once.');
    seen.add(id);
    return byId.get(id)!;
  });
}

/**
 * The positions of a longest strictly increasing subsequence of the non-null keys, in ascending order. Patience sorting, O(n log n).
 */
function longestIncreasingRun(keys: ReadonlyArray<number | null>): Array<number> {
  const tails = new Array<number>();
  const previous = new Array<number>(keys.length).fill(-1);
  keys.forEach((key, index) => {
    if (key == null || !Number.isFinite(key)) return;
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (keys[tails[mid]]! < key) low = mid + 1;
      else high = mid;
    }
    if (low > 0) previous[index] = tails[low - 1];
    tails[low] = index;
  });
  const run = new Array<number>();
  for (let index = tails.length ? tails[tails.length - 1] : -1; index !== -1; index = previous[index]) run.push(index);
  return run.reverse();
}
