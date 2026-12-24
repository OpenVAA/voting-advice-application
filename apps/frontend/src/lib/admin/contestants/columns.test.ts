import { describe, expect, it } from 'vitest';
import { CONTESTANT_COLUMNS, contestantColumns } from './columns';

const E1 = { id: 'e1', name: { en: 'First' }, sort_order: 1 };
const E2 = { id: 'e2', name: { en: 'Second' }, sort_order: 2 };
const UNORDERED = { id: 'e0', name: { en: 'Unordered' }, sort_order: null };

describe('contestantColumns', () => {
  it('lists the fixed columns, then one nomination column per election in sort order', () => {
    const columns = contestantColumns('candidate', {
      elections: [E2, E1],
      electionFilter: undefined,
      anyExternalId: false
    });
    expect(columns.map((column) => column.kind)).toEqual([
      'name',
      'state',
      'confirmed',
      'email',
      'links',
      'identifier',
      'nomination',
      'nomination'
    ]);
    expect(columns.filter((column) => column.kind === 'nomination').map((column) => column.electionId)).toEqual([
      'e1',
      'e2'
    ]);
  });

  it('places an election with no sort order last', () => {
    const columns = contestantColumns('candidate', {
      elections: [UNORDERED, E2, E1],
      electionFilter: undefined,
      anyExternalId: false
    });
    expect(columns.filter((column) => column.kind === 'nomination').map((column) => column.electionId)).toEqual([
      'e1',
      'e2',
      'e0'
    ]);
  });

  it('shows only the filtered election', () => {
    const columns = contestantColumns('candidate', { elections: [E2, E1], electionFilter: 'e2', anyExternalId: false });
    expect(columns.filter((column) => column.kind === 'nomination').map((column) => column.electionId)).toEqual(['e2']);
  });

  it('adds the external id column after the identifier when any row has one', () => {
    const columns = contestantColumns('candidate', { elections: [], electionFilter: undefined, anyExternalId: true });
    expect(columns.map((column) => column.kind)).toEqual([
      'name',
      'state',
      'confirmed',
      'email',
      'links',
      'identifier',
      'externalId'
    ]);
  });

  it("labels a candidate's parent as its party and an organization's as its alliance", () => {
    const options = { elections: [E1], electionFilter: undefined, anyExternalId: false };
    function parentOf(type: 'candidate' | 'organization') {
      const column = contestantColumns(type, options).find((candidate) => candidate.kind === 'nomination');
      return column?.kind === 'nomination' ? column.parentLabel : undefined;
    }
    expect(parentOf('candidate')).toBe('adminApp.contestants.columns.party');
    expect(parentOf('organization')).toBe('adminApp.contestants.columns.alliance');
  });

  it('serves no column for an alliance or a faction', () => {
    const options = { elections: [E1], electionFilter: undefined, anyExternalId: true };
    expect(contestantColumns('alliance', options)).toEqual([]);
    expect(contestantColumns('faction', options)).toEqual([]);
  });

  it('labels every fixed column from the namespace', () => {
    for (const column of [...CONTESTANT_COLUMNS.candidate, ...CONTESTANT_COLUMNS.organization])
      expect(column.label.startsWith('adminApp.contestants.columns.')).toBe(true);
  });
});
