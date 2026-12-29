import { describe, expect, it } from 'vitest';
import { moveItem } from './moveItem';

describe('moveItem', () => {
  it.each([
    [2, 0, ['c', 'a', 'b']],
    [0, 2, ['b', 'c', 'a']],
    [1, 2, ['a', 'c', 'b']]
  ])('moves the item at %i to %i and shifts the others', (from, to, expected) => {
    const items = ['a', 'b', 'c'];
    expect(moveItem(items, from, to)).toEqual(expected);
    expect(items).toEqual(['a', 'b', 'c']);
  });

  it.each([
    [0, 0],
    [0, -1],
    [2, 3],
    [-1, 0],
    [3, 0]
  ])('returns undefined for a move from %i to %i', (from, to) => {
    expect(moveItem(['a', 'b', 'c'], from, to)).toBeUndefined();
  });
});
