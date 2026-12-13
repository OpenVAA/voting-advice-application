import { describe, expect, it } from 'vitest';
import { byName, compareIds } from './sorting';

type Named = { id: string; name: string };

function ids(items: Array<Named>): Array<string> {
  return items.map(({ id }) => id);
}

describe('compareIds', () => {
  it('orders ids by code unit and returns 0 only for equal ids', () => {
    expect(['b', 'B', 'a'].toSorted(compareIds)).toEqual(['B', 'a', 'b']);
    expect(compareIds('a', 'a')).toBe(0);
  });
});

describe('byName', () => {
  it('orders by the collation of the given locale', () => {
    const items: Array<Named> = [
      { id: '1', name: 'Ö' },
      { id: '2', name: 'Z' },
      { id: '3', name: 'A' }
    ];
    expect(ids(items.toSorted(byName('fi', ({ name }) => name)))).toEqual(['3', '2', '1']);
    expect(ids(items.toSorted(byName('de', ({ name }) => name)))).toEqual(['3', '1', '2']);
  });

  it('treats names differing only by case or accent as equal and breaks the tie by id', () => {
    const items: Array<Named> = [
      { id: 'c', name: 'Éla' },
      { id: 'a', name: 'ela' },
      { id: 'b', name: 'Ela' }
    ];
    const compare = byName<Named>(
      'en',
      ({ name }) => name,
      ({ id }) => id
    );
    expect(ids(items.toSorted(compare))).toEqual(['a', 'b', 'c']);
    expect(ids(items.toReversed().toSorted(compare))).toEqual(['a', 'b', 'c']);
  });

  it('compares equal names as equal without an id', () => {
    expect(byName<Named>('en', ({ name }) => name)({ id: 'a', name: 'x' }, { id: 'b', name: 'X' })).toBe(0);
  });
});
