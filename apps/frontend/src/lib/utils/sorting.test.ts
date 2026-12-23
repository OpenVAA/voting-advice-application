import { describe, expect, it } from 'vitest';
import { byName, byOrderThenName } from './sorting';

type Named = { id: string; name: string };

function ids(items: Array<Named>): Array<string> {
  return items.map(({ id }) => id);
}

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

type Ordered = Named & { order: number };

describe('byOrderThenName', () => {
  const compare = byOrderThenName<Ordered>(
    'fi',
    ({ name }) => name,
    ({ id }) => id
  );

  it('orders an explicit order first, then the rest by name ignoring case', () => {
    const items: Array<Ordered> = [
      { id: '1', name: 'Ä', order: Infinity },
      { id: '2', name: 'B', order: 2 },
      { id: '3', name: 'C', order: 1 },
      { id: '4', name: 'a', order: Infinity }
    ];
    expect(items.toSorted(compare).map(({ name }) => name)).toEqual(['C', 'B', 'a', 'Ä']);
    expect(
      items
        .toReversed()
        .toSorted(compare)
        .map(({ name }) => name)
    ).toEqual(['C', 'B', 'a', 'Ä']);
  });

  it('orders items of the same order by name', () => {
    const items: Array<Ordered> = [
      { id: '1', name: 'Z', order: 0 },
      { id: '2', name: 'A', order: 0 }
    ];
    expect(ids(items.toSorted(compare))).toEqual(['2', '1']);
  });

  it('breaks a tie of order and name by id', () => {
    const items: Array<Ordered> = [
      { id: 'b', name: 'x', order: Infinity },
      { id: 'a', name: 'X', order: Infinity }
    ];
    expect(ids(items.toSorted(compare))).toEqual(['a', 'b']);
    expect(compare(items[0], items[0])).toBe(0);
  });
});
