import { describe, expect, test } from 'vitest';
import { DataProvisionError, ENTITY_TYPE, parseNominationTree } from '../../../internal';
import { contentsMatch, getTestData, getTestDataRoot, parseNestedNominations } from '../../../testUtils';
import type {
  DataRoot,
  FactionNomination,
  PublicCandidateNominationData,
  PublicFactionNominationData,
  PublicOrganizationNominationData
} from '../../../internal';
import type { ExtendedNominationData } from '../../../testUtils';

const root = getTestDataRoot();
const data = getTestData();
const nominationData = parseNestedNominations(parseNominationTree(data.nominations)).filter(
  (d) => d.entityType === ENTITY_TYPE.Faction
) as Array<ExtendedNominationData<typeof ENTITY_TYPE.Faction>>;

test('Should have nomination objects for all faction nominations with the correct parent and child nominations', () => {
  nominationData.forEach((objData) => {
    const found = findNominations(root.factionNominations, objData);
    expect(found.length, 'To find one and only one matching faction nomination').toBe(1);
    const obj = found[0];
    // The checks below are in effect already handled by findNominations, but double-checking doesn't hurt either
    if (!objData.parent) throw new Error('Data must have a parent entity');
    expect(obj.parentNomination?.entity.id, 'Parent nomination to refer to the correct entity').toBe(
      objData.parent!.entityId
    );
    expect(
      contentsMatch(
        obj.candidateNominations.map((c) => c.entity.id),
        objData.candidates!.map((c) => c.entityId)
      ),
      'To have the same candidates'
    ).toBe(true);
  });
});

describe('With `candidateNominationIds` in place of nested candidates', () => {
  test('Should link the candidate nominations provided beside it', () => {
    const { root, organization, faction, candidate } = getFlatNominations();
    root.provideNominationData([organization, { ...faction, candidateNominationIds: [candidate.id!] }, candidate]);
    const nomination = root.getFactionNomination(faction.id!);
    expect(nomination.candidateNominations.map((c) => c.id)).toEqual([candidate.id]);
    expect(nomination.list.id).toBe(organization.id);
    expect(nomination.candidateNominations[0].parentNomination).toBe(nomination);
    expect(root.getOrganizationNomination(organization.id!).allCandidateNominations.map((c) => c.id)).toEqual([
      candidate.id
    ]);
  });

  test('Should throw without any candidate, nested or by id', () => {
    const { root, organization, faction } = getFlatNominations();
    expect(() => root.provideNominationData([organization, faction])).toThrow(DataProvisionError);
    expect(() => root.provideNominationData([organization, { ...faction, candidateNominationIds: [] }])).toThrow(
      DataProvisionError
    );
  });
});

/**
 * An organization, one of its factions and a candidate of the faction, each nominated by a flat item, and a root holding everything they refer to.
 */
function getFlatNominations(): {
  root: DataRoot;
  organization: PublicOrganizationNominationData;
  faction: PublicFactionNominationData;
  candidate: PublicCandidateNominationData;
} {
  const root = getTestDataRoot();
  const [stored] = root.factionNominations;
  const place = { electionId: stored.election.id, constituencyId: stored.constituency.id };
  return {
    root,
    organization: {
      ...place,
      id: 'flat-organization',
      entityType: ENTITY_TYPE.Organization,
      entityId: stored.list.entity.id,
      factionNominationIds: ['flat-faction']
    },
    faction: {
      ...place,
      id: 'flat-faction',
      entityType: ENTITY_TYPE.Faction,
      entityId: stored.entity.id,
      parentNominationId: 'flat-organization',
      parentNominationType: ENTITY_TYPE.Organization
    },
    candidate: {
      ...place,
      id: 'flat-candidate',
      entityType: ENTITY_TYPE.Candidate,
      entityId: stored.candidateNominations[0].entity.id,
      parentNominationId: 'flat-faction',
      parentNominationType: ENTITY_TYPE.Faction
    }
  };
}

/**
 * Find the nomination object that matches the nomination data, i.e. has the same electionId, constituencyId, electionRound and child and parent nominations.
 * @param nominations - The entities to search in
 * @param nominationData - The data for the nomination
 * @returns An array of matching implicit nominations, which should have one and only one item
 */
function findNominations(
  nominations: Array<FactionNomination>,
  nominationData: ExtendedNominationData<typeof ENTITY_TYPE.Faction>
): Array<FactionNomination> {
  const found = new Array<FactionNomination>();
  for (const obj of nominations) {
    if (
      obj.election.id === nominationData.electionId &&
      ((!nominationData.electionRound && obj.electionRound === 1) ||
        obj.electionRound === nominationData.electionRound) &&
      obj.constituency.id === nominationData.constituencyId &&
      // Explicit entity id
      ((obj.entity.id && obj.entity.id === nominationData.entityId) ||
        // Implicit entity id: the same parent organization id...
        (nominationData.parent &&
          obj.parentNomination?.entity.id === nominationData.parent.entityId &&
          // ...and the same candidates
          contentsMatch(
            (nominationData as ExtendedNominationData<typeof ENTITY_TYPE.Faction>).candidates!.map((c) => c.entityId),
            obj.candidateNominations.map((c) => c.entity.id)
          )))
    )
      found.push(obj);
  }
  return found;
}
