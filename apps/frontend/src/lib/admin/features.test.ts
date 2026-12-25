/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { ALLIANCES, CONTESTANTS, FACTIONS } from './entities/entities';
import { pagePermission } from './features';
import { CONSTITUENCIES, CONSTITUENCY_GROUPS, ELECTIONS } from './structure/structure';

describe('pagePermission', () => {
  it('refuses a route that is not a feature page', () => {
    expect(() => pagePermission('AdminAppHome')).toThrow('AdminAppHome');
  });

  it.each([
    [CONTESTANTS.candidate, 'AdminAppContestants'],
    [CONTESTANTS.organization, 'AdminAppContestants'],
    [ALLIANCES, 'AdminAppAlliances'],
    [FACTIONS, 'AdminAppFactions'],
    [ELECTIONS, 'AdminAppElections'],
    [CONSTITUENCY_GROUPS, 'AdminAppConstituencyGroups'],
    [CONSTITUENCIES, 'AdminAppConstituencies']
  ] as const)('is the permission of the collection that the page lists: $name', ({ permission }, route) => {
    expect(permission).toBe(pagePermission(route));
  });
});
