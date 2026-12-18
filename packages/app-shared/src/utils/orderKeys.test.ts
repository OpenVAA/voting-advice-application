import { describe, expect, it } from 'vitest';
import { bySortOrderThenId } from './bySortOrderThenId';
import { evenOrderKeys, ORDER_KEY_EPSILON, orderKeyBetween, orderKeyMoves } from './orderKeys';
import type { OrderKeyedRow, OrderKeyMove } from './orderKeys';

type Row = OrderKeyedRow;

function rows(...entries: Array<[string, number | null]>): Array<Row> {
  return entries.map(([id, sort_order]) => ({ id, sort_order }));
}

/** Apply the moves to a copy of the stored rows and sort the copy the way the database does. */
function apply(stored: ReadonlyArray<Row>, moves: ReadonlyArray<OrderKeyMove>): Array<Row> {
  const byId = new Map(moves.map((move) => [move.id, move.sort_order]));
  return stored
    .map((row) => ({ id: row.id, sort_order: byId.has(row.id) ? byId.get(row.id)! : row.sort_order }))
    .sort(bySortOrderThenId);
}

/** Assert the moves put the rows in the desired order with finite, strictly increasing keys. */
function expectApplied(
  stored: ReadonlyArray<Row>,
  desired: ReadonlyArray<string>,
  moves: ReadonlyArray<OrderKeyMove>
): void {
  const result = apply(stored, moves);
  expect(result.map((row) => row.id)).toEqual([...desired]);
  for (const row of result) {
    expect(row.sort_order).not.toBeNull();
    expect(Number.isFinite(row.sort_order)).toBe(true);
  }
  for (let i = 1; i < result.length; i++) expect(result[i].sort_order!).toBeGreaterThan(result[i - 1].sort_order!);
}

describe('orderKeyBetween', () => {
  it('returns 0 for an empty list', () => {
    expect(orderKeyBetween()).toBe(0);
    expect(orderKeyBetween(undefined, undefined)).toBe(0);
    expect(orderKeyBetween(null, null)).toBe(0);
  });

  it('returns last + 1 after the last row and first − 1 before the first', () => {
    expect(orderKeyBetween(3, undefined)).toBe(4);
    expect(orderKeyBetween(undefined, 3)).toBe(2);
    expect(orderKeyBetween(-2.5, undefined)).toBe(-1.5);
  });

  it('returns the midpoint of two neighbours', () => {
    expect(orderKeyBetween(1, 2)).toBe(1.5);
  });

  it('returns undefined for equal, inverted or exhausted neighbours', () => {
    expect(orderKeyBetween(1, 1)).toBeUndefined();
    expect(orderKeyBetween(2, 1)).toBeUndefined();
    expect(orderKeyBetween(1, 1 + 1e-10)).toBeUndefined();
    expect(1e-10).toBeLessThan(ORDER_KEY_EPSILON);
  });

  it.each([
    [1, 2],
    [100, 101]
  ])('keeps 30 successive inserts into one gap from (%d, %d) strictly between their neighbours', (low, high) => {
    let after = high;
    for (let i = 0; i < 30; i++) {
      const key = orderKeyBetween(low, after);
      expect(key).toBeDefined();
      expect(key!).toBeGreaterThan(low);
      expect(key!).toBeLessThan(after);
      after = key!;
    }
  });
});

describe('evenOrderKeys', () => {
  it('keys the list 0 … n − 1 in desired order and returns only the rows whose key changes', () => {
    const stored = rows(['a', 5], ['b', 7], ['c', 9]);
    expect(evenOrderKeys(stored, ['c', 'a', 'b'])).toEqual([
      { id: 'c', sort_order: 0 },
      { id: 'a', sort_order: 1 },
      { id: 'b', sort_order: 2 }
    ]);
    expect(evenOrderKeys(rows(['a', 0], ['b', 7], ['c', 2]), ['a', 'b', 'c'])).toEqual([{ id: 'b', sort_order: 1 }]);
  });
});

describe('orderKeyMoves', () => {
  const stored = rows(['a', 0], ['b', 1], ['c', 2], ['d', 3], ['e', 4]);

  it('returns no moves for an unchanged order', () => {
    expect(orderKeyMoves(stored, ['a', 'b', 'c', 'd', 'e'])).toEqual([]);
  });

  it.each([
    ['to the top', ['d', 'a', 'b', 'c', 'e'], 'd'],
    ['to the bottom', ['b', 'c', 'd', 'e', 'a'], 'a'],
    ['between two others', ['a', 'e', 'b', 'c', 'd'], 'e']
  ])('writes exactly one row when one row moves %s', (_label, desired, moved) => {
    const moves = orderKeyMoves(stored, desired);
    expect(moves).toHaveLength(1);
    expect(moves[0].id).toBe(moved);
    const position = desired.indexOf(moved);
    const keys = new Map(stored.map((row) => [row.id, row.sort_order!]));
    if (position > 0) expect(moves[0].sort_order).toBeGreaterThan(keys.get(desired[position - 1])!);
    if (position < desired.length - 1) expect(moves[0].sort_order).toBeLessThan(keys.get(desired[position + 1])!);
    expectApplied(stored, desired, moves);
  });

  it('writes four rows for a reversal of five', () => {
    const desired = ['e', 'd', 'c', 'b', 'a'];
    const moves = orderKeyMoves(stored, desired);
    expect(moves).toHaveLength(4);
    expectApplied(stored, desired, moves);
  });

  it('spaces a run of moved rows evenly between two anchors', () => {
    const wide = rows(['a', 0], ['b', 10], ['x', 20], ['y', 30], ['z', 40]);
    const desired = ['a', 'x', 'y', 'z', 'b'];
    const moves = orderKeyMoves(wide, desired);
    expect(moves).toEqual([{ id: 'b', sort_order: 41 }]);
    expectApplied(wide, desired, moves);

    const anchored = rows(['a', 0], ['p', 1], ['b', 4], ['q', 5], ['x', 50], ['y', 40], ['z', 30]);
    const runDesired = ['a', 'p', 'x', 'y', 'z', 'b', 'q'];
    const runMoves = orderKeyMoves(anchored, runDesired);
    expect(runMoves).toEqual([
      { id: 'x', sort_order: 1.75 },
      { id: 'y', sort_order: 2.5 },
      { id: 'z', sort_order: 3.25 }
    ]);
    expectApplied(anchored, runDesired, runMoves);
  });

  it('never uses a null key as an anchor', () => {
    const withNulls = rows(['a', null], ['b', null], ['c', 1]);
    const desired = ['a', 'b', 'c'];
    const moves = orderKeyMoves(withNulls, desired);
    expect(moves).toEqual([
      { id: 'a', sort_order: -1 },
      { id: 'b', sort_order: 0 }
    ]);
    expectApplied(withNulls, desired, moves);
  });

  it('keeps at most one of the rows that share a key', () => {
    const tied = rows(['a', 1], ['b', 1], ['c', 2]);
    const desired = ['a', 'b', 'c'];
    const moves = orderKeyMoves(tied, desired);
    expect(moves).toHaveLength(1);
    expectApplied(tied, desired, moves);
  });

  it('re-keys the whole list evenly when a gap is exhausted', () => {
    const narrow = rows(['a', 1], ['b', 1 + 1e-12], ['c', 5]);
    const desired = ['a', 'c', 'b'];
    const moves = orderKeyMoves(narrow, desired);
    expect(moves).toEqual(evenOrderKeys(narrow, desired));
    expectApplied(narrow, desired, moves);
  });

  it('re-keys evenly when no stored key can anchor', () => {
    const unkeyed = rows(['a', null], ['b', null], ['c', null]);
    const desired = ['c', 'a', 'b'];
    const moves = orderKeyMoves(unkeyed, desired);
    expect(moves).toEqual(evenOrderKeys(unkeyed, desired));
    expectApplied(unkeyed, desired, moves);
  });

  it('puts every case in the desired order under bySortOrderThenId', () => {
    const cases: Array<[Array<Row>, Array<string>]> = [
      [stored, ['c', 'e', 'a', 'd', 'b']],
      [stored, ['b', 'a', 'd', 'c', 'e']],
      [rows(['a', 3], ['b', null], ['c', 3], ['d', -1]), ['d', 'c', 'b', 'a']],
      [rows(['a', 0.5], ['b', 0.25], ['c', 0.125]), ['a', 'b', 'c']],
      [rows(), []]
    ];
    for (const [rowsIn, desired] of cases) expectApplied(rowsIn, desired, orderKeyMoves(rowsIn, desired));
  });

  it.each([
    ['a missing id', ['a', 'b', 'c', 'd']],
    ['an extra id', ['a', 'b', 'c', 'd', 'e', 'f']],
    ['a duplicated id', ['a', 'b', 'c', 'd', 'd']],
    ['an unknown id', ['a', 'b', 'c', 'd', 'x']]
  ])('throws a RangeError for %s', (_label, desired) => {
    expect(() => orderKeyMoves(stored, desired)).toThrow(RangeError);
  });

  it('does not mutate its inputs', () => {
    const input = rows(['a', 2], ['b', null], ['c', 1]);
    const desired = ['b', 'a', 'c'];
    const inputCopy = structuredClone(input);
    const desiredCopy = [...desired];
    orderKeyMoves(input, desired);
    evenOrderKeys(input, desired);
    expect(input).toEqual(inputCopy);
    expect(desired).toEqual(desiredCopy);
  });
});
