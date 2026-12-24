/**
 * The scope choices of the election and constituency data: each election with the constituency ids of its groups, each once; names kept as read, a missing one empty; and null when either read failed.
 */
import { describe, expect, it } from 'vitest';
import { scopeChoicesOf } from './scopeChoices';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';

const ELECTIONS = [
  { id: 'e1', name: 'Kuntavaalit', constituencyGroupIds: ['g1', 'g2'] },
  { id: 'e2', name: undefined, constituencyGroupIds: [] }
] as unknown as DPDataType['elections'];

const CONSTITUENCIES = {
  groups: [
    { id: 'g1', constituencyIds: ['c1', 'c2'] },
    { id: 'g2', constituencyIds: ['c2'] }
  ],
  constituencies: [
    { id: 'c1', name: 'Helsinki' },
    { id: 'c2', name: 'Espoo' }
  ]
} as unknown as DPDataType['constituencies'];

describe('scopeChoicesOf', () => {
  it('gives each election the constituency ids of its groups, each once, and keeps the names as read', () => {
    expect(scopeChoicesOf(ELECTIONS, CONSTITUENCIES)).toEqual({
      elections: [
        { id: 'e1', name: 'Kuntavaalit', constituencyIds: ['c1', 'c2'] },
        { id: 'e2', name: '', constituencyIds: [] }
      ],
      constituencies: [
        { id: 'c1', name: 'Helsinki' },
        { id: 'c2', name: 'Espoo' }
      ]
    });
  });

  it('a project with no elections has empty choices', () => {
    expect(scopeChoicesOf([], { groups: [], constituencies: [] } as unknown as DPDataType['constituencies'])).toEqual({
      elections: [],
      constituencies: []
    });
  });

  it('a failed read of either → null', () => {
    expect(scopeChoicesOf(new Error('down'), CONSTITUENCIES)).toBeNull();
    expect(scopeChoicesOf(ELECTIONS, new Error('down'))).toBeNull();
    expect(scopeChoicesOf(undefined, CONSTITUENCIES)).toBeNull();
  });
});
