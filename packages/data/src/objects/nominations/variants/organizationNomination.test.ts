import { expect, test } from 'vitest';
import { ENTITY_TYPE, parseNominationTree } from '../../../internal';
import { contentsMatch, getTestData, getTestDataRoot, parseNestedNominations } from '../../../testUtils';
import type { OrganizationNomination } from '../../../internal';
import type { ExtendedNominationData } from '../../../testUtils';

const root = getTestDataRoot();
const data = getTestData();
const nominationData = parseNestedNominations(parseNominationTree(data.nominations)).filter(
  (d) => d.entityType === ENTITY_TYPE.Organization
) as Array<ExtendedNominationData<typeof ENTITY_TYPE.Organization>>;

test('Should have nomination objects for all Organization nominations with the correct parent and child nominations', () => {
  nominationData.forEach((objData) => {
    const found = findNominations(root.organizationNominations, objData);
    expect(found.length, 'To find one and only one matching Organization nomination').toBe(1);
    const obj = found[0];
    if (objData.parent) {
      expect(
        obj.allianceNomination?.organizationNominations.map((n) => n.entity.id).includes(obj.entity.id),
        'Have a parent nomination whose children include this Organization'
      ).toBe(true);
    }
    if (objData.factions) {
      // NB. The checkd below does not ensure exact match, but we rely on `factionNomination.test.ts` to handle such details
      expect(obj.factionNominations.length, 'Have the same number of factions').toBe(objData.factions.length);
      expect(
        contentsMatch(
          obj.factionNominations.flatMap((f) => f.candidateNominations.map((c) => c.entity.id)),
          objData.factions.flatMap((f) => f.candidates!.map((c) => c.entityId))
        ),
        'Have factions with the same candidates'
      ).toBe(true);
    } else if (objData.candidates) {
      expect(
        contentsMatch(
          obj.candidateNominations.map((c) => c.entity.id),
          objData.candidates.map((c) => c.entityId)
        ),
        'Have the same candidates'
      ).toBe(true);
    }
    // We do not check for null candidates, because the nominations might be provided as a flat array instead of a nested tree
  });
});

test('Should return allCandidateNominations through the factions of a faction-structured list', () => {
  const factionList = root.organizationNominations.find((n) => n.hasFactions);
  if (!factionList) throw new Error('Test-setup error: No OrganizationNomination with factions found');
  const viaFactions = factionList.factionNominations.flatMap((f) => f.candidateNominations);
  expect(factionList.candidateNominations).toEqual([]);
  expect(viaFactions.length).toBeGreaterThan(0);
  expect(factionList.allCandidateNominations).toEqual(viaFactions);
  expect(factionList.entity.nominatedCandidates.map((c) => c.id)).toEqual(
    expect.arrayContaining(viaFactions.map((n) => n.entity.id))
  );
  const directList = root.organizationNominations.find((n) => n.hasCandidates);
  if (!directList) throw new Error('Test-setup error: No OrganizationNomination with candidates found');
  expect(directList.allCandidateNominations).toEqual(directList.candidateNominations);
});

test('Should return both the direct candidates and those of the factions in allCandidateNominations', () => {
  const root = getTestDataRoot();
  const [stored] = root.factionNominations;
  const [direct, onFaction] = root.candidates;
  const place = { electionId: stored.election.id, constituencyId: stored.constituency.id };
  root.provideNominationData([
    {
      ...place,
      id: 'mixed-organization',
      entityType: ENTITY_TYPE.Organization,
      entityId: stored.list.entity.id,
      candidateNominationIds: ['mixed-direct'],
      factionNominationIds: ['mixed-faction']
    },
    {
      ...place,
      id: 'mixed-faction',
      entityType: ENTITY_TYPE.Faction,
      entityId: stored.entity.id,
      parentNominationId: 'mixed-organization',
      parentNominationType: ENTITY_TYPE.Organization,
      candidateNominationIds: ['mixed-on-faction']
    },
    {
      ...place,
      id: 'mixed-direct',
      entityType: ENTITY_TYPE.Candidate,
      entityId: direct.id,
      parentNominationId: 'mixed-organization',
      parentNominationType: ENTITY_TYPE.Organization
    },
    {
      ...place,
      id: 'mixed-on-faction',
      entityType: ENTITY_TYPE.Candidate,
      entityId: onFaction.id,
      parentNominationId: 'mixed-faction',
      parentNominationType: ENTITY_TYPE.Faction
    }
  ]);
  const nomination = root.getOrganizationNomination('mixed-organization');
  expect(nomination.allCandidateNominations.map((n) => n.id)).toEqual(['mixed-direct', 'mixed-on-faction']);
  expect(nomination.entity.nominatedCandidates).toEqual(expect.arrayContaining([direct, onFaction]));
});

/**
 * Find the nomination object that matches the nomination data, i.e. has the same electionId, electionRound, constituencyId and entityId.
 * @param nominations - The entities to search in
 * @param nominationData - The data for the nomination
 * @returns An array of matching implicit nominations, which should have one and only one item
 */
function findNominations(
  nominations: Array<OrganizationNomination>,
  nominationData: ExtendedNominationData<typeof ENTITY_TYPE.Organization>
): Array<OrganizationNomination> {
  const found = new Array<OrganizationNomination>();
  for (const obj of nominations) {
    // if (obj.entity.id === 'organization-2') console.info(obj.electionRound, nominationData.electionRound);
    if (
      obj.election.id === nominationData.electionId &&
      ((!nominationData.electionRound && obj.electionRound === 1) ||
        obj.electionRound === nominationData.electionRound) &&
      obj.constituency.id === nominationData.constituencyId &&
      obj.entity.id === nominationData.entityId
    )
      found.push(obj);
  }
  return found;
}
