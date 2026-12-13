import { describe, expect, it } from 'vitest';
import { compareIds } from './compareIds';

describe('compareIds', () => {
  it('orders ids by code unit and returns 0 only for equal ids', () => {
    expect(['b', 'B', 'a'].toSorted(compareIds)).toEqual(['B', 'a', 'b']);
    expect(compareIds('a', 'a')).toBe(0);
  });
});
