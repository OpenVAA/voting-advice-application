import { ENTITY_TYPE } from '@openvaa/data';
import { MatchingAlgorithm } from '@openvaa/matching';
import { describe, expect, it, vi } from 'vitest';
import {
  currentResultsElectionOf,
  electionsWithNominationsOf,
  nominationCountsOf
} from './nominationAndQuestionState.svelte';
import type { Election } from '@openvaa/data';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';

const e1 = { id: 'e1' } as Election;
const e2 = { id: 'e2' } as Election;

function section(count: number) {
  return { infoQuestions: [], opinionQuestions: [], nominations: Array.from({ length: count }, (_, i) => ({ id: i })) };
}

const tree = {
  e1: { [ENTITY_TYPE.Candidate]: section(3), [ENTITY_TYPE.Organization]: section(1) },
  e2: { [ENTITY_TYPE.Candidate]: section(0) }
} as unknown as NominationAndQuestionTree;

describe('nominationCountsOf', () => {
  it('counts the nominations of each election and entity type', () => {
    expect(nominationCountsOf(tree)).toEqual({ e1: { candidate: 3, organization: 1 }, e2: { candidate: 0 } });
  });

  it('computes no matches', () => {
    const match = vi.spyOn(MatchingAlgorithm.prototype, 'match');
    nominationCountsOf(tree);
    expect(match).toHaveBeenCalledTimes(0);
    match.mockRestore();
  });
});

describe('electionsWithNominationsOf', () => {
  it('keeps only the selected elections with nominations', () => {
    expect(electionsWithNominationsOf([e1, e2], { e1: true, e2: false })).toEqual([e1]);
  });

  it('keeps the order of the selection', () => {
    expect(electionsWithNominationsOf([e2, e1], { e1: true, e2: true })).toEqual([e2, e1]);
  });

  it('leaves out an election missing from the availability map', () => {
    expect(electionsWithNominationsOf([e1, e2], { e1: true })).toEqual([e1]);
  });
});

describe('currentResultsElectionOf', () => {
  it('picks the only election with nominations when there is no tab', () => {
    expect(
      currentResultsElectionOf({ tab: undefined, selectedElections: [e1, e2], electionsWithNominations: [e1] })
    ).toBe(e1);
  });

  it('picks the election the tab names', () => {
    expect(
      currentResultsElectionOf({ tab: 'e2', selectedElections: [e1, e2], electionsWithNominations: [e1, e2] })
    ).toBe(e2);
  });

  it('picks none when the tab names an unselected election', () => {
    expect(
      currentResultsElectionOf({ tab: 'e3', selectedElections: [e1, e2], electionsWithNominations: [e1] })
    ).toBeUndefined();
  });

  it('picks none without a tab when several elections have nominations', () => {
    expect(
      currentResultsElectionOf({ tab: undefined, selectedElections: [e1, e2], electionsWithNominations: [e1, e2] })
    ).toBeUndefined();
  });

  it('picks none without a tab when no election has nominations', () => {
    expect(
      currentResultsElectionOf({ tab: undefined, selectedElections: [e1], electionsWithNominations: [] })
    ).toBeUndefined();
  });
});
