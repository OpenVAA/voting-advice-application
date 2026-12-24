import { log } from '@openvaa/app-shared';
import { DataRoot, ENTITY_TYPE, QUESTION_CATEGORY_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentResultsElectionOf,
  nominationAndQuestionState,
  nominationCountsOf,
  reportUnknownPreviewElection,
  resultsPreviewElectionOf
} from './nominationAndQuestionState.svelte';
import type { Constituency, Election, EntityType, OrganizationNomination, QuestionCategoryType } from '@openvaa/data';
import type { NominationAndQuestionTree } from './nominationAndQuestionState.svelte';

/**
 * The filter that hides entities with missing answers, over plain objects shaped like the surface the module reads: an election's most specific constituency, its nominations by entity type and its questions by entity type and category type. The constituency an election resolves to is tested over a real data root, in a block of its own.
 */

type HideIfMissingAnswers = AppSettings['entities']['hideIfMissingAnswers'];

/** A question as far as the module reads one. `entityType`, when set, is the one type the question is addressed to. */
type FakeQuestion = {
  id: string;
  type: QuestionCategoryType;
  entityType?: EntityType;
  isAnswered: (answer?: { value: unknown } | null) => boolean;
};

type FakeNomination = {
  id: string;
  entity: { answers: Record<string, { value: unknown }> };
  data: { candidateNominationIds?: Array<string> };
  hasFactions: boolean;
  factionNominations: Array<never>;
  readonly candidateNominations: Array<{ id: string }>;
  /** The organization a candidate's nomination stands under, set by `setup` from the organizations' `candidateNominationIds`. */
  parentNomination: FakeNomination | null;
};

/** A fake question's `isAnswered`: any saved value answers it. */
function anyValueAnswers(answer?: { value: unknown } | null): boolean {
  return answer?.value != null;
}

const CONSTITUENCY = { id: 'constituency-1' } as unknown as Constituency;

const ORGANIZATION_OPINION: FakeQuestion = {
  id: 'q-organization',
  type: QUESTION_CATEGORY_TYPE.Opinion,
  entityType: ENTITY_TYPE.Organization,
  isAnswered: anyValueAnswers
};
const CANDIDATE_OPINION: FakeQuestion = {
  id: 'q-candidate',
  type: QUESTION_CATEGORY_TYPE.Opinion,
  entityType: ENTITY_TYPE.Candidate,
  isAnswered: anyValueAnswers
};
const SHARED_OPINION: FakeQuestion = {
  id: 'q-any',
  type: QUESTION_CATEGORY_TYPE.Opinion,
  isAnswered: anyValueAnswers
};
const ORGANIZATION_INFO: FakeQuestion = {
  id: 'q-info',
  type: QUESTION_CATEGORY_TYPE.Info,
  entityType: ENTITY_TYPE.Organization,
  isAnswered: anyValueAnswers
};
const QUESTIONS = [ORGANIZATION_OPINION, CANDIDATE_OPINION, SHARED_OPINION, ORGANIZATION_INFO];

/**
 * A nomination whose entity has an answer to each of `answered` and to no other question.
 */
function nomination({
  id,
  answered,
  candidateNominationIds
}: {
  id: string;
  answered: Array<FakeQuestion>;
  candidateNominationIds?: Array<string>;
}): FakeNomination {
  return {
    id,
    entity: { answers: Object.fromEntries(answered.map((q) => [q.id, { value: 'answer' }])) },
    data: { candidateNominationIds },
    hasFactions: false,
    factionNominations: [],
    parentNomination: null,
    get candidateNominations() {
      return (this.data.candidateNominationIds ?? []).map((candidateId) => ({ id: candidateId }));
    }
  };
}

/**
 * Build the state over one election and read the tree's leaf for each entity type.
 * @returns The ids of the nominations left for candidates and for organizations, the organizations' nominations themselves, and the opinion questions the module took for organizations.
 */
function setup({
  hideIfMissingAnswers,
  candidates = [],
  organizations,
  questions = QUESTIONS
}: {
  hideIfMissingAnswers: Partial<HideIfMissingAnswers> | undefined;
  candidates?: Array<FakeNomination>;
  organizations: Array<FakeNomination>;
  questions?: Array<FakeQuestion>;
}): {
  candidateIds: Array<string> | undefined;
  organizationIds: Array<string> | undefined;
  organizationNominations: Array<FakeNomination>;
  organizationOpinionQuestionIds: Array<string> | undefined;
} {
  for (const organization of organizations) {
    for (const candidateId of organization.data.candidateNominationIds ?? []) {
      const candidate = candidates.find((c) => c.id === candidateId);
      if (!candidate || candidate.parentNomination)
        throw new Error(`${candidateId} needs to be one candidate nomination with one parent`);
      candidate.parentNomination = organization;
    }
  }
  const nominations: Partial<Record<EntityType, Array<FakeNomination>>> = {
    [ENTITY_TYPE.Candidate]: candidates,
    [ENTITY_TYPE.Organization]: organizations
  };
  const election = {
    id: 'election-1',
    constituencyGroups: [],
    getMostSpecificConstituency: () => CONSTITUENCY,
    getNominations: (entityType: EntityType) => nominations[entityType] ?? [],
    getQuestions: ({ entityType, type }: { entityType: EntityType; type: QuestionCategoryType }) =>
      questions.filter((q) => q.type === type && (!q.entityType || q.entityType === entityType))
  } as unknown as Election;
  const state = nominationAndQuestionState({
    dataRoot: () => ({}) as DataRoot,
    constituencies: () => [CONSTITUENCY],
    elections: () => [election],
    entityTypes: () => [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization],
    hideIfMissingAnswers: () => hideIfMissingAnswers as HideIfMissingAnswers
  });
  const leaves = state.value['election-1'];
  const organizationLeaf = leaves?.[ENTITY_TYPE.Organization];
  return {
    candidateIds: leaves?.[ENTITY_TYPE.Candidate]?.nominations.map((n) => n.id),
    organizationIds: organizationLeaf?.nominations.map((n) => n.id),
    organizationNominations: (organizationLeaf?.nominations ?? []) as unknown as Array<FakeNomination>,
    organizationOpinionQuestionIds: organizationLeaf?.opinionQuestions.map((q) => q.id)
  };
}

/** An organization with every answer an organization is asked for, and one that lacks the answer to the question addressed to organizations. */
function completeAndIncomplete(): Array<FakeNomination> {
  return [
    nomination({ id: 'or-complete', answered: [ORGANIZATION_OPINION, SHARED_OPINION] }),
    nomination({ id: 'or-incomplete', answered: [SHARED_OPINION] })
  ];
}

describe('nominationAndQuestionState, the organization key of hideIfMissingAnswers', () => {
  it('on: an organization that lacks an answer to an opinion question addressed to organizations is not among the nominations, and one with every such answer is', () => {
    const { organizationIds } = setup({
      hideIfMissingAnswers: { candidate: false, organization: true },
      organizations: completeAndIncomplete()
    });

    expect(organizationIds).toEqual(['or-complete']);
  });

  it.each([
    ['off', { candidate: false, organization: false }],
    ['absent', { candidate: false }],
    ['absent with the whole setting', undefined]
  ])('%s: both organizations are among the nominations', (_label, hideIfMissingAnswers) => {
    const { organizationIds } = setup({ hideIfMissingAnswers, organizations: completeAndIncomplete() });

    expect(organizationIds).toEqual(['or-complete', 'or-incomplete']);
  });

  it('on: the questions an organization must have answered are the opinion questions that apply to organizations, and no other', () => {
    const { organizationIds, organizationOpinionQuestionIds } = setup({
      hideIfMissingAnswers: { candidate: false, organization: true },
      organizations: [
        // Lacks the answers to the question addressed to candidates and to the info question, which do not count.
        nomination({ id: 'or-complete', answered: [ORGANIZATION_OPINION, SHARED_OPINION] }),
        nomination({ id: 'or-lacks-shared', answered: [ORGANIZATION_OPINION, CANDIDATE_OPINION, ORGANIZATION_INFO] })
      ]
    });

    expect(organizationOpinionQuestionIds).toEqual(['q-organization', 'q-any']);
    expect(organizationIds).toEqual(['or-complete']);
  });

  it('on: every organization stays while no opinion question applies to organizations', () => {
    const { organizationIds } = setup({
      hideIfMissingAnswers: { candidate: false, organization: true },
      organizations: [nomination({ id: 'or-unanswered', answered: [] })],
      questions: [CANDIDATE_OPINION, ORGANIZATION_INFO]
    });

    expect(organizationIds).toEqual(['or-unanswered']);
  });

  it('on, with the candidate key off: no candidate is hidden and no organization loses a child', () => {
    const { candidateIds, organizationIds, organizationNominations } = setup({
      hideIfMissingAnswers: { candidate: false, organization: true },
      candidates: [nomination({ id: 'ca-incomplete', answered: [] })],
      organizations: [
        nomination({
          id: 'or-complete',
          answered: [ORGANIZATION_OPINION, SHARED_OPINION],
          candidateNominationIds: ['ca-incomplete']
        }),
        // Has no child at all, which the candidate key alone would hide it for.
        nomination({ id: 'or-childless', answered: [ORGANIZATION_OPINION, SHARED_OPINION] })
      ]
    });

    expect(candidateIds).toEqual(['ca-incomplete']);
    expect(organizationIds).toEqual(['or-complete', 'or-childless']);
    expect(organizationNominations[0].data.candidateNominationIds).toEqual(['ca-incomplete']);
  });
});

describe('nominationAndQuestionState, the candidate key of hideIfMissingAnswers', () => {
  /** Candidates with every answer a candidate is asked for and without, and an organization nominating a complete one alone, one an incomplete one alone, one a complete and an incomplete one, and one nominating nobody. No organization has an answer of its own. */
  function candidatesAndParents(): { candidates: Array<FakeNomination>; organizations: Array<FakeNomination> } {
    return {
      candidates: [
        nomination({ id: 'ca-complete', answered: [CANDIDATE_OPINION, SHARED_OPINION] }),
        nomination({ id: 'ca-incomplete', answered: [SHARED_OPINION] }),
        nomination({ id: 'ca-complete-of-both', answered: [CANDIDATE_OPINION, SHARED_OPINION] }),
        nomination({ id: 'ca-incomplete-of-both', answered: [SHARED_OPINION] })
      ],
      organizations: [
        nomination({ id: 'or-of-complete', answered: [], candidateNominationIds: ['ca-complete'] }),
        nomination({ id: 'or-of-incomplete', answered: [], candidateNominationIds: ['ca-incomplete'] }),
        nomination({
          id: 'or-of-both',
          answered: [],
          candidateNominationIds: ['ca-complete-of-both', 'ca-incomplete-of-both']
        }),
        nomination({ id: 'or-childless', answered: [] })
      ]
    };
  }

  it('on, with the organization key off: a candidate with a missing answer is hidden, removed from its organizations, and an organization whose every candidate is hidden is hidden, while one that nominates no candidate stays', () => {
    const { candidateIds, organizationIds, organizationNominations } = setup({
      hideIfMissingAnswers: { candidate: true, organization: false },
      ...candidatesAndParents()
    });

    expect(candidateIds).toEqual(['ca-complete', 'ca-complete-of-both']);
    // No organization is hidden for its own missing answers: the two that stay have none either.
    expect(organizationIds).toEqual(['or-of-complete', 'or-of-both', 'or-childless']);
    expect(organizationNominations.map((n) => n.data.candidateNominationIds)).toEqual([
      ['ca-complete'],
      ['ca-complete-of-both'],
      undefined
    ]);
  });

  it('off, with the organization key off: no candidate and no organization is hidden, and no organization loses a child', () => {
    const { candidateIds, organizationIds, organizationNominations } = setup({
      hideIfMissingAnswers: { candidate: false, organization: false },
      ...candidatesAndParents()
    });

    expect(candidateIds).toEqual(['ca-complete', 'ca-incomplete', 'ca-complete-of-both', 'ca-incomplete-of-both']);
    expect(organizationIds).toEqual(['or-of-complete', 'or-of-incomplete', 'or-of-both', 'or-childless']);
    expect(organizationNominations.map((n) => n.data.candidateNominationIds)).toEqual([
      ['ca-complete'],
      ['ca-incomplete'],
      ['ca-complete-of-both', 'ca-incomplete-of-both'],
      undefined
    ]);
  });

  it('on, with the organization key on: each key hides for its own reason', () => {
    const { candidateIds, organizationIds } = setup({
      hideIfMissingAnswers: { candidate: true, organization: true },
      candidates: [
        nomination({ id: 'ca-complete', answered: [CANDIDATE_OPINION, SHARED_OPINION] }),
        nomination({ id: 'ca-complete-2', answered: [CANDIDATE_OPINION, SHARED_OPINION] }),
        nomination({ id: 'ca-incomplete', answered: [SHARED_OPINION] })
      ],
      organizations: [
        nomination({
          id: 'or-complete-with-candidate',
          answered: [ORGANIZATION_OPINION, SHARED_OPINION],
          candidateNominationIds: ['ca-complete']
        }),
        nomination({ id: 'or-incomplete-with-candidate', answered: [], candidateNominationIds: ['ca-complete-2'] }),
        nomination({
          id: 'or-complete-without-candidate',
          answered: [ORGANIZATION_OPINION, SHARED_OPINION],
          candidateNominationIds: ['ca-incomplete']
        })
      ]
    });

    expect(candidateIds).toEqual(['ca-complete', 'ca-complete-2']);
    expect(organizationIds).toEqual(['or-complete-with-candidate']);
  });
});

describe('nominationAndQuestionState, the constituency an election resolves to', () => {
  /** A data root with one election over regions and municipalities, a candidate nominated in a region and one in a municipality of that region. */
  function regionAndMunicipalityRoot(): DataRoot {
    const dataRoot = new DataRoot();
    dataRoot.provideElectionData([{ id: 'mixed', name: 'Mixed', constituencyGroupIds: ['regions', 'municipalities'] }]);
    dataRoot.provideConstituencyData({
      groups: [
        { id: 'regions', constituencyIds: ['region-1', 'region-2'] },
        { id: 'municipalities', constituencyIds: ['municipality-1a', 'municipality-1b', 'municipality-2a'] }
      ],
      constituencies: [
        { id: 'region-1', name: 'Region 1' },
        { id: 'region-2', name: 'Region 2' },
        { id: 'municipality-1a', name: 'Municipality 1a', parentId: 'region-1' },
        { id: 'municipality-1b', name: 'Municipality 1b', parentId: 'region-1' },
        { id: 'municipality-2a', name: 'Municipality 2a', parentId: 'region-2' }
      ]
    });
    dataRoot.provideEntityData([
      { type: ENTITY_TYPE.Candidate, id: 'in-region', firstName: 'In', lastName: 'Region' },
      { type: ENTITY_TYPE.Candidate, id: 'in-municipality', firstName: 'In', lastName: 'Municipality' }
    ]);
    dataRoot.provideNominationData([
      {
        id: 'nom-region',
        entityType: ENTITY_TYPE.Candidate,
        entityId: 'in-region',
        electionId: 'mixed',
        constituencyId: 'region-1'
      },
      {
        id: 'nom-municipality',
        entityType: ENTITY_TYPE.Candidate,
        entityId: 'in-municipality',
        electionId: 'mixed',
        constituencyId: 'municipality-1a'
      }
    ]);
    return dataRoot;
  }

  /** The ids of the candidate nominations the tree holds for the election, over the constituencies named. */
  function candidateNominationIds(dataRoot: DataRoot, constituencyIds: Array<string>): Array<string> | undefined {
    const state = nominationAndQuestionState({
      dataRoot: () => dataRoot,
      constituencies: () => constituencyIds.map((id) => dataRoot.getConstituency(id)),
      elections: () => dataRoot.elections,
      entityTypes: () => [ENTITY_TYPE.Candidate],
      hideIfMissingAnswers: () => undefined as unknown as HideIfMissingAnswers
    });
    return state.value['mixed']?.[ENTITY_TYPE.Candidate]?.nominations.map((n) => n.id);
  }

  it.each([
    ['the region first', ['region-1', 'municipality-1a']],
    ['the municipality first', ['municipality-1a', 'region-1']]
  ])('resolves a municipality selected with its parent region to the municipality, given %s', (_, ids) => {
    expect(candidateNominationIds(regionAndMunicipalityRoot(), ids)).toEqual(['nom-municipality']);
  });

  it('resolves a region selected alone to the region', () => {
    expect(candidateNominationIds(regionAndMunicipalityRoot(), ['region-1'])).toEqual(['nom-region']);
  });
});

describe('nominationAndQuestionState, the candidate key of hideIfMissingAnswers over organizations without direct candidates', () => {
  /** A data root with an organization-only election and an organization-list election over one constituency, two parties nominated alone in the first, and in the second a party whose candidates stand in two factions and one with a candidate of its own. The opinion question is asked of candidates only. */
  function factionsAndOrganizationOnlyRoot(): DataRoot {
    const dataRoot = new DataRoot();
    dataRoot.provideElectionData([
      { id: 'parties', name: 'Parties', constituencyGroupIds: ['groups'], nominationShape: 'organization_only' },
      { id: 'lists', name: 'Lists', constituencyGroupIds: ['groups'], nominationShape: 'organization_list' }
    ]);
    dataRoot.provideConstituencyData({
      groups: [{ id: 'groups', constituencyIds: ['constituency'] }],
      constituencies: [{ id: 'constituency', name: 'Constituency' }]
    });
    dataRoot.provideQuestionData({
      categories: [{ id: 'opinions', name: 'Opinions', type: QUESTION_CATEGORY_TYPE.Opinion }],
      questions: [
        {
          id: 'q-candidate',
          name: 'Candidate question',
          type: QUESTION_TYPE.Boolean,
          categoryId: 'opinions',
          entityType: [ENTITY_TYPE.Candidate]
        }
      ]
    });
    const answered = { 'q-candidate': { value: true } };
    dataRoot.provideEntityData([
      { type: ENTITY_TYPE.Organization, id: 'party-a', name: 'Party A' },
      { type: ENTITY_TYPE.Organization, id: 'party-b', name: 'Party B' },
      { type: ENTITY_TYPE.Organization, id: 'party-factions', name: 'Party with factions' },
      { type: ENTITY_TYPE.Organization, id: 'party-hidden', name: 'Party with a hidden candidate' },
      { type: ENTITY_TYPE.Faction, id: 'faction-1', name: 'Faction 1' },
      { type: ENTITY_TYPE.Faction, id: 'faction-2', name: 'Faction 2' },
      { type: ENTITY_TYPE.Candidate, id: 'complete-1', firstName: 'Complete', lastName: 'One', answers: answered },
      { type: ENTITY_TYPE.Candidate, id: 'incomplete-1', firstName: 'Incomplete', lastName: 'One' },
      { type: ENTITY_TYPE.Candidate, id: 'incomplete-2', firstName: 'Incomplete', lastName: 'Two' }
    ]);
    dataRoot.provideNominationData({
      parties: {
        constituency: [
          { entityType: ENTITY_TYPE.Organization, entityId: 'party-a' },
          { entityType: ENTITY_TYPE.Organization, entityId: 'party-b' }
        ]
      },
      lists: {
        constituency: [
          {
            entityType: ENTITY_TYPE.Organization,
            entityId: 'party-factions',
            factions: [
              { entityId: 'faction-1', candidates: [{ entityId: 'complete-1' }, { entityId: 'incomplete-1' }] },
              { entityId: 'faction-2', candidates: [{ entityId: 'incomplete-2' }] }
            ]
          },
          {
            entityType: ENTITY_TYPE.Organization,
            entityId: 'party-hidden',
            candidates: [{ entityId: 'incomplete-2' }]
          }
        ]
      }
    });
    return dataRoot;
  }

  /** The tree over every election of the root, with only the candidate key on. */
  function tree(dataRoot: DataRoot): NominationAndQuestionTree {
    return nominationAndQuestionState({
      dataRoot: () => dataRoot,
      constituencies: () => [dataRoot.getConstituency('constituency')],
      elections: () => dataRoot.elections,
      entityTypes: () => [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Faction],
      hideIfMissingAnswers: () => ({ candidate: true, organization: false }) as HideIfMissingAnswers
    }).value;
  }

  it('keeps every organization of an organization-only election, which nominates no candidate', () => {
    const value = tree(factionsAndOrganizationOnlyRoot());

    expect(value['parties']?.[ENTITY_TYPE.Candidate]).toBeUndefined();
    expect(value['parties']?.[ENTITY_TYPE.Organization]?.nominations.map((n) => n.entity.id)).toEqual([
      'party-a',
      'party-b'
    ]);
  });

  it('keeps a party whose candidates stand in factions while one of them is shown, and purges the hidden ones from its factions', () => {
    const dataRoot = factionsAndOrganizationOnlyRoot();
    const value = tree(dataRoot);

    expect(value['lists']?.[ENTITY_TYPE.Organization]?.nominations.map((n) => n.entity.id)).toEqual(['party-factions']);
    const party = value['lists']?.[ENTITY_TYPE.Organization]?.nominations[0] as OrganizationNomination;
    expect(party.factionNominations.map((f) => f.candidateNominations.map((c) => c.entity.id))).toEqual([
      ['complete-1'],
      []
    ]);
  });

  it('hides a party whose candidates, all standing in factions, are all hidden', () => {
    const dataRoot = factionsAndOrganizationOnlyRoot();
    const completeCandidate = dataRoot.getCandidate('complete-1');
    completeCandidate.data.answers = {};

    expect(tree(dataRoot)['lists']?.[ENTITY_TYPE.Organization]).toEqual(expect.objectContaining({ nominations: [] }));
  });

  it.each([
    ['a party whose own candidates are all hidden', false, ['party-factions']],
    ['also a party whose candidates, all standing in factions, are all hidden', true, []]
  ])('keeps hiding %s when the tree is computed again', (_label, hideFactionCandidates, expected) => {
    const dataRoot = factionsAndOrganizationOnlyRoot();
    if (hideFactionCandidates) dataRoot.getCandidate('complete-1').data.answers = {};
    let hideIfMissingAnswers = $state({ candidate: true, organization: false } as HideIfMissingAnswers);
    const state = nominationAndQuestionState({
      dataRoot: () => dataRoot,
      constituencies: () => [dataRoot.getConstituency('constituency')],
      elections: () => dataRoot.elections,
      entityTypes: () => [ENTITY_TYPE.Candidate, ENTITY_TYPE.Organization, ENTITY_TYPE.Faction],
      hideIfMissingAnswers: () => hideIfMissingAnswers
    });
    function organizationIds(): Array<string> | undefined {
      return state.value['lists']?.[ENTITY_TYPE.Organization]?.nominations.map((n) => n.entity.id);
    }

    expect(organizationIds()).toEqual(expected);
    hideIfMissingAnswers = { candidate: true, organization: false } as HideIfMissingAnswers;
    expect(organizationIds()).toEqual(expected);
  });
});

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

describe('resultsPreviewElectionOf', () => {
  /** The preview election of the selected `e1` and `e2`, each with candidates unless `options` says otherwise. */
  function electionOf(options: Partial<Parameters<typeof resultsPreviewElectionOf>[0]>): Election | undefined {
    return resultsPreviewElectionOf({
      electionId: undefined,
      currentElection: undefined,
      selectedElections: [e1, e2],
      counts: { e1: { candidate: 2 }, e2: { candidate: 3 } },
      entityType: ENTITY_TYPE.Candidate,
      ...options
    });
  }

  it('picks the election the setting names, before the one whose results are shown', () => {
    expect(electionOf({ electionId: 'e2', currentElection: e1 })).toBe(e2);
  });

  it.each([
    ['is not selected', { electionId: 'e2', selectedElections: [e1] }],
    ['has no nominations', { electionId: 'e2', counts: { e1: { candidate: 2 }, e2: { candidate: 0 } } }],
    ['is unknown', { electionId: 'gone' }]
  ])('falls back to the first selected election with a list when the named one %s', (_case, options) => {
    expect(electionOf(options)).toBe(e1);
  });

  it('picks the election whose results are shown when the setting names none', () => {
    expect(electionOf({ currentElection: e2 })).toBe(e2);
  });

  it('passes over an election whose results are shown when it has no list', () => {
    expect(electionOf({ currentElection: e2, counts: { e1: { candidate: 2 } } })).toBe(e1);
  });

  it('passes over a first election without nominations', () => {
    expect(electionOf({ counts: { e1: {}, e2: { candidate: 1 } } })).toBe(e2);
  });

  it('passes over a first election with organizations only while the preview lists candidates', () => {
    const counts = { e1: { organization: 4 }, e2: { candidate: 1 } };
    expect(electionOf({ counts })).toBe(e2);
    expect(electionOf({ counts, entityType: ENTITY_TYPE.Organization })).toBe(e1);
  });

  it('picks none when no selected election has a list', () => {
    expect(electionOf({ electionId: 'e1', currentElection: e1, counts: { e1: { organization: 1 } } })).toBeUndefined();
  });
});

describe('reportUnknownPreviewElection', () => {
  beforeEach(() => {
    vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs an id that names no election once, and only when there are elections', () => {
    reportUnknownPreviewElection({ electionId: 'unknown', elections: [] });
    expect(log.warn).not.toHaveBeenCalled();
    reportUnknownPreviewElection({ electionId: 'unknown', elections: [e1, e2] });
    reportUnknownPreviewElection({ electionId: 'unknown', elections: [e1, e2] });
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('"unknown"'));
  });

  it('logs nothing for a known id or an unset one', () => {
    reportUnknownPreviewElection({ electionId: 'e2', elections: [e1, e2] });
    reportUnknownPreviewElection({ electionId: undefined, elections: [e1, e2] });
    expect(log.warn).not.toHaveBeenCalled();
  });
});
