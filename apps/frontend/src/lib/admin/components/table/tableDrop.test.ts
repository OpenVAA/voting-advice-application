import { describe, expect, it } from 'vitest';
import { allowsDrop, dropAt, GROUP_PREFIX } from './tableDrop';
import type { TableEntry } from './tableDrop';

function heading(group: string): TableEntry {
  return { key: GROUP_PREFIX + group, group };
}

/** Two groups with rows, and a folded one. */
const ENTRIES: Array<TableEntry> = [
  heading('A'),
  { key: 'a1' },
  { key: 'a2' },
  heading('B'),
  { key: 'b1' },
  heading('C')
];

function gapsOf(key: string): Array<number> {
  return Array.from({ length: ENTRIES.length + 1 }, (_, gap) => gap).filter((gap) => allowsDrop(ENTRIES, key, gap));
}

function drop(key: string, gap: number) {
  return dropAt(ENTRIES, key, gap, () => 7);
}

describe('allowsDrop', () => {
  it('lets a row go anywhere but above the first heading', () => {
    expect(gapsOf('b1')).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('lets a group go before another or last, but not to where it is', () => {
    expect(gapsOf('group:A')).toEqual([5, 6]);
    expect(gapsOf('group:B')).toEqual([0, 6]);
    expect(gapsOf('group:C')).toEqual([0, 3]);
  });

  it('lets a row of an ungrouped list go to the top', () => {
    expect(allowsDrop([{ key: 'x' }, { key: 'y' }], 'y', 0)).toBe(true);
  });
});

describe('dropAt', () => {
  it('counts a place among the other rows of the group', () => {
    expect(drop('a1', 3)).toEqual({ type: 'row', id: 'a1', group: 'A', index: 1 });
    expect(drop('b1', 2)).toEqual({ type: 'row', id: 'b1', group: 'A', index: 1 });
    expect(drop('a1', 4)).toEqual({ type: 'row', id: 'a1', group: 'B', index: 0 });
  });

  it('puts a row below a folded heading after the rows it hides', () => {
    expect(drop('a1', 6)).toEqual({ type: 'row', id: 'a1', group: 'C', index: 7 });
  });

  it('counts a place among the other groups', () => {
    expect(drop('group:A', 5)).toEqual({ type: 'group', id: 'A', index: 1 });
    expect(drop('group:A', 6)).toEqual({ type: 'group', id: 'A', index: 2 });
    expect(drop('group:C', 0)).toEqual({ type: 'group', id: 'C', index: 0 });
  });
});
