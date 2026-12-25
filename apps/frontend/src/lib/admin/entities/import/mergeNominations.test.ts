import { INTERCHANGE_CLEAR_TOKEN as CLEAR } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { mergeNominations } from './mergeNominations';
import type { ImportItem } from '#lib/admin/collections/import/importValues.ts';
import type { ImportElection } from './entityImportContext';
import type { NominationMergeInput } from './mergeNominations';

const COUNCIL: ImportElection = { shape: 'organization_list', constituencies: ['north', 'south'], round: 1 };
const COUNTY: ImportElection = { shape: 'organization_list_and_independents', constituencies: ['all'], round: 2 };

function merge(given: Array<ImportItem>, stored: Array<ImportItem> = [], options: Partial<NominationMergeInput> = {}) {
  return mergeNominations({
    type: 'candidate',
    given,
    stored,
    records: stored.map((_, index) => ({ id: `n${index}`, updated_at: 'v' })),
    elections: { council: COUNCIL, county: COUNTY },
    mayConfirm: true,
    ...options
  });
}

const NORTH = { election: 'council', constituency: 'north', election_round: 1 };
const GREEN = { ...NORTH, organization: 'green', election_symbol: '2' };

describe('mergeNominations', () => {
  it('fills in the only election, its only constituency and its round', () => {
    const { nominations, issues } = merge([{ organization: 'green' }], [], { elections: { county: COUNTY } });
    expect(nominations).toEqual([
      { election: 'county', constituency: 'all', election_round: 2, organization: 'green' }
    ]);
    expect(issues).toEqual([]);
  });

  it('changes the stored nomination of the same contest and parent, and keeps and counts the rest', () => {
    const south = { ...GREEN, constituency: 'south' };
    const { nominations, pairs, kept } = merge(
      [{ ...NORTH, organization: 'green', election_symbol: '5' }],
      [south, GREEN]
    );
    expect(nominations).toEqual([{ ...GREEN, election_symbol: '5' }, south]);
    expect(pairs).toEqual([1, 0]);
    expect(kept).toBe(1);
  });

  it('moves the only stored nomination of a contest to another parent', () => {
    const { nominations, pairs } = merge([{ ...NORTH, faction: 'youth' }], [GREEN]);
    expect(nominations).toEqual([{ ...NORTH, election_symbol: '2', faction: 'youth' }]);
    expect(pairs).toEqual([0]);
  });

  it('adds a nomination of another round', () => {
    expect(merge([{ ...GREEN, election_round: 2 }], [GREEN]).pairs).toEqual([undefined, 0]);
  });

  it('refuses to guess between two stored nominations of a contest', () => {
    const stored = [GREEN, { ...GREEN, organization: 'blue' }];
    expect(merge([{ ...NORTH, election_symbol: '9' }], stored).issues).toContainEqual({
      code: 'nomination_ambiguous',
      path: [0, 'election']
    });
  });

  it('says nothing of a stored nomination that the file only repeats, whatever its rules are now', () => {
    const stored = { ...NORTH, constituency: 'gone' };
    expect(merge([stored], [stored], { mayConfirm: false }).issues).toEqual([]);
  });

  it.each<[string, Array<ImportItem>, Partial<NominationMergeInput>]>([
    ['nomination_duplicate', [GREEN, GREEN], {}],
    ['nomination_parent_required', [NORTH], {}],
    ['nomination_two_parents', [{ ...GREEN, faction: 'youth' }], {}],
    ['constituency_not_in_election', [{ ...GREEN, constituency: 'all' }], {}],
    ['symbol_too_long', [{ ...GREEN, election_symbol: 'x'.repeat(51) }], {}],
    ['confirm_not_allowed', [{ ...GREEN, confirmed: true }], { mayConfirm: false }],
    [
      'nomination_not_admitted',
      [NORTH],
      { type: 'organization', elections: { council: { ...COUNCIL, shape: 'candidate_only' } } }
    ]
  ])('refuses with %s', (code, given, options) => {
    expect(merge(given, [], options).issues.map((issue) => issue.code)).toEqual([code]);
  });

  it('requires a parent when the clear token removes it, unless the nomination asks for one that is not stored', () => {
    const cleared = { ...NORTH, organization: CLEAR };
    expect(merge([cleared], [GREEN]).issues.map(({ code }) => code)).toEqual(['nomination_parent_required']);
    const asking = [{ id: 'n0', updated_at: 'v', requestsParent: true }];
    expect(merge([{ ...NORTH, election_symbol: '3' }], [NORTH], { records: asking }).issues).toEqual([]);
  });
});
