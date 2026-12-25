import { DataRoot, ENTITY_TYPE } from '@openvaa/data';
import type { AllianceNomination, CandidateData, OrganizationNomination } from '@openvaa/data';

/**
 * An alliance whose only party has direct candidates and a faction with candidates, provided as flat items the way the Supabase adapter does. A candidate can stand in both places.
 * @param candidates - The candidates.
 * @param direct - The ids of those nominated directly under the party. The nomination of candidate `x` is `direct-x`.
 * @param onFaction - The ids of those nominated under its faction. The nomination of candidate `x` is `faction-x`.
 */
export function partyWithFaction(
  candidates: Array<CandidateData>,
  direct: Array<string>,
  onFaction: Array<string>
): { alliance: AllianceNomination; party: OrganizationNomination } {
  const root = new DataRoot();
  const place = { electionId: 'election', constituencyId: 'constituency' };
  root.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: ['group'] }]);
  root.provideConstituencyData({
    groups: [{ id: 'group', constituencyIds: ['constituency'] }],
    constituencies: [{ id: 'constituency', name: 'Constituency' }]
  });
  root.provideEntityData([
    { type: ENTITY_TYPE.Alliance, id: 'alliance', name: 'Alliance' },
    { type: ENTITY_TYPE.Organization, id: 'party', name: 'Party' },
    { type: ENTITY_TYPE.Faction, id: 'faction', name: 'Faction' },
    ...candidates
  ]);
  root.provideNominationData([
    {
      ...place,
      id: 'alliance-nomination',
      entityType: ENTITY_TYPE.Alliance,
      entityId: 'alliance',
      organizationNominationIds: ['party-nomination']
    },
    {
      ...place,
      id: 'party-nomination',
      entityType: ENTITY_TYPE.Organization,
      entityId: 'party',
      parentNominationId: 'alliance-nomination',
      parentNominationType: ENTITY_TYPE.Alliance,
      candidateNominationIds: direct.map((id) => `direct-${id}`),
      factionNominationIds: ['faction-nomination']
    },
    {
      ...place,
      id: 'faction-nomination',
      entityType: ENTITY_TYPE.Faction,
      entityId: 'faction',
      parentNominationId: 'party-nomination',
      parentNominationType: ENTITY_TYPE.Organization,
      candidateNominationIds: onFaction.map((id) => `faction-${id}`)
    },
    ...direct.map((entityId) => ({
      ...place,
      id: `direct-${entityId}`,
      entityType: ENTITY_TYPE.Candidate,
      entityId,
      parentNominationId: 'party-nomination',
      parentNominationType: ENTITY_TYPE.Organization
    })),
    ...onFaction.map((entityId) => ({
      ...place,
      id: `faction-${entityId}`,
      entityType: ENTITY_TYPE.Candidate,
      entityId,
      parentNominationId: 'faction-nomination',
      parentNominationType: ENTITY_TYPE.Faction
    }))
  ]);
  return {
    alliance: root.getAllianceNomination('alliance-nomination'),
    party: root.getOrganizationNomination('party-nomination')
  };
}
