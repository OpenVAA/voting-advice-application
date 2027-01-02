import { describe, expect, it } from 'vitest';
import { constituencyTree, moveTargets, searchTree, UNGROUPED_BAND } from './constituencyTree';

function constituency(id: string, parentId: string | null = null) {
  return { id, version: `v-${id}`, name: `Name ${id}`, shortName: id.toUpperCase(), parentId };
}

const SOURCE = {
  constituencies: [
    constituency('north'),
    constituency('south'),
    constituency('a', 'north'),
    constituency('b', 'south'),
    constituency('c', 'north'),
    constituency('nation'),
    constituency('loose')
  ],
  groups: [
    { id: 'regions', name: 'Regions', constituencyIds: ['north', 'south'] },
    { id: 'towns', name: 'Towns', constituencyIds: ['a', 'b', 'c'] },
    { id: 'whole', name: 'Whole country', constituencyIds: ['nation'] }
  ],
  elections: [
    { name: 'Regional', groupIds: ['regions'] },
    { name: 'Municipal', groupIds: ['towns'] },
    { name: 'National', groupIds: ['whole'] }
  ]
};

describe('constituencyTree', () => {
  const { bands, rows } = constituencyTree(SOURCE);

  it('draws a group inside another as one band, the smaller ones under their larger one', () => {
    expect(bands.map(({ id }) => id)).toEqual(['regions', 'whole', UNGROUPED_BAND]);
    expect(bands[0]).toEqual({
      id: 'regions',
      groups: [
        { id: 'regions', name: 'Regions' },
        { id: 'towns', name: 'Towns' }
      ],
      elections: ['Regional', 'Municipal'],
      counts: [2, 3]
    });
    expect(rows.filter(({ band }) => band === 'regions').map(({ id, parentId }) => [id, parentId])).toEqual([
      ['north', null],
      ['a', 'north'],
      ['c', 'north'],
      ['south', null],
      ['b', 'south']
    ]);
    expect(rows.find(({ id }) => id === 'north')?.children).toBe(2);
  });

  it('lists a group of its own and the constituencies in no group', () => {
    expect(bands[1]).toEqual({
      id: 'whole',
      groups: [{ id: 'whole', name: 'Whole country' }],
      elections: ['National'],
      counts: [1]
    });
    expect(rows.filter(({ band }) => band === UNGROUPED_BAND).map(({ id }) => id)).toEqual(['loose']);
  });

  it('keeps two groups apart when a smaller one has its larger one elsewhere', () => {
    const apart = constituencyTree({
      ...SOURCE,
      constituencies: SOURCE.constituencies.map((row) => (row.id === 'c' ? { ...row, parentId: 'nation' } : row))
    });
    expect(apart.bands.map(({ id }) => id)).toEqual(['regions', 'towns', 'whole', UNGROUPED_BAND]);
    expect(apart.rows.filter(({ band }) => band === 'towns').every(({ parentId }) => parentId === null)).toBe(true);
  });

  it('searches names and short names, and shows the larger one of a smaller one found', () => {
    expect(searchTree(rows, ' name c ').map(({ id }) => id)).toEqual(['north', 'c']);
    expect(searchTree(rows, 'SOUTH').map(({ id }) => id)).toEqual(['south']);
    expect(searchTree(rows, '')).toHaveLength(rows.length);
  });

  it('finds a name whatever its diacritics', () => {
    const named = rows.map((row) => (row.id === 'south' ? { ...row, name: 'Åland' } : row));
    expect(searchTree(named, 'aland').map(({ id }) => id)).toEqual(['south']);
  });

  it('offers the larger ones of the band to smaller ones only', () => {
    expect(moveTargets(rows, new Set(['a', 'b'])).map(({ id }) => id)).toEqual(['north', 'south']);
    expect(moveTargets(rows, new Set(['a', 'north']))).toEqual([]);
    expect(moveTargets(rows, new Set())).toEqual([]);
  });
});
