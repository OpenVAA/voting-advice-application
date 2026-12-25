import { ENTITY_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { getAllianceSummary } from './getAllianceSummary';
import { findCandidateNominations } from './matches';
import { partyWithFaction } from './partyWithFaction.testUtils';
import type { MatchTree } from '#lib/contexts/voter/matchState.svelte.ts';

const CANDIDATES = ['Aino', 'Bertil', 'Cecilia'].map((firstName, i) => ({
  id: `c${i + 1}`,
  type: ENTITY_TYPE.Candidate,
  firstName,
  lastName: 'Example'
}));

describe('the candidates of a party with direct candidates and a faction', () => {
  it.each([
    ['each in one place', ['c1'], ['c2', 'c3'], ['direct-c1', 'faction-c2', 'faction-c3']],
    ['one in both places, who is one person', ['c1', 'c2'], ['c2', 'c3'], ['direct-c1', 'direct-c2', 'faction-c3']]
  ])('lists and counts them with %s', (_, direct, onFaction, expected) => {
    const { alliance, party } = partyWithFaction(CANDIDATES, direct, onFaction);
    const matches = {
      election: { [ENTITY_TYPE.Candidate]: party.allCandidateNominations }
    } as unknown as MatchTree;

    for (const tree of [undefined, matches]) {
      const found = findCandidateNominations({ matches: tree, nomination: party, locale: 'en' });
      expect(found.map((n) => (n as { id: string }).id).sort()).toEqual(expected);
    }
    expect(getAllianceSummary(alliance)).toEqual({ numParties: 1, numCandidates: 3 });
  });
});
