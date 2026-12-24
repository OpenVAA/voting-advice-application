import { DataRoot, ENTITY_TYPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { unwrapEntity } from '#lib/utils/entities.ts';
import { buildParentFilters } from './buildParentFilters';

const NAMES = { alliance: 'Alliance', faction: 'Faction', organization: 'Organization' };

/**
 * A root with one party whose list is split into two factions and one party with a plain list.
 */
function buildRoot(): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: ['groups'] }]);
  dataRoot.provideConstituencyData({
    groups: [{ id: 'groups', constituencyIds: ['constituency'] }],
    constituencies: [{ id: 'constituency', name: 'Constituency' }]
  });
  dataRoot.provideEntityData([
    { type: ENTITY_TYPE.Organization, id: 'party-factions', name: 'Party with factions', shortName: 'PF' },
    { type: ENTITY_TYPE.Organization, id: 'party-list', name: 'Party with a list', shortName: 'PL' },
    { type: ENTITY_TYPE.Faction, id: 'faction-1', name: 'Faction 1' },
    { type: ENTITY_TYPE.Faction, id: 'faction-2', name: 'Faction 2' },
    { type: ENTITY_TYPE.Candidate, id: 'on-faction-1', firstName: 'On', lastName: 'Faction 1' },
    { type: ENTITY_TYPE.Candidate, id: 'on-faction-2', firstName: 'On', lastName: 'Faction 2' },
    { type: ENTITY_TYPE.Candidate, id: 'on-list', firstName: 'On', lastName: 'List' }
  ]);
  dataRoot.provideNominationData({
    election: {
      constituency: [
        {
          entityType: ENTITY_TYPE.Organization,
          entityId: 'party-factions',
          factions: [
            { entityId: 'faction-1', candidates: [{ entityId: 'on-faction-1' }] },
            { entityId: 'faction-2', candidates: [{ entityId: 'on-faction-2' }] }
          ]
        },
        {
          entityType: ENTITY_TYPE.Organization,
          entityId: 'party-list',
          candidates: [{ entityId: 'on-list' }]
        }
      ]
    }
  });
  return dataRoot;
}

describe('buildParentFilters', () => {
  it('builds a faction and an organization filter for candidates, and the organization filter reaches the party through a faction', () => {
    const dataRoot = buildRoot();
    const nominations = dataRoot.candidateNominations;
    const filters = buildParentFilters({ nominations, names: NAMES, locale: 'en' });
    expect(filters.map((f) => f.name)).toEqual(['Faction', 'Organization']);

    const organizationFilter = filters[1];
    expect(organizationFilter.parseValues(nominations).map((v) => v.object?.id)).toEqual(
      expect.arrayContaining(['party-factions', 'party-list'])
    );
    organizationFilter.include = ['party-factions'];
    expect(
      organizationFilter
        .apply(nominations)
        .map((n) => unwrapEntity(n).entity.id)
        .sort()
    ).toEqual(['on-faction-1', 'on-faction-2']);

    const factionFilter = filters[0];
    factionFilter.include = ['faction-1'];
    expect(factionFilter.apply(nominations).map((n) => unwrapEntity(n).entity.id)).toEqual(['on-faction-1']);
  });

  it('builds an organization filter for factions', () => {
    const dataRoot = buildRoot();
    const filters = buildParentFilters({ nominations: dataRoot.factionNominations, names: NAMES, locale: 'en' });
    expect(filters.map((f) => f.name)).toEqual(['Organization']);
  });

  it('builds no filter for nominations without parents', () => {
    const dataRoot = buildRoot();
    expect(buildParentFilters({ nominations: dataRoot.organizationNominations, names: NAMES, locale: 'en' })).toEqual(
      []
    );
  });
});
