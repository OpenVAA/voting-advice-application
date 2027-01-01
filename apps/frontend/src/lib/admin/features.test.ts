/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';
import { ALLIANCES, CONTESTANTS, FACTIONS } from './entities/entities';
import { ADMIN_FEATURE_PAGES, pageAbove, pageIcon, pagePermission } from './features';
import { CONSTITUENCIES, CONSTITUENCY_GROUPS, ELECTIONS } from './structure/structure';

describe('pagePermission', () => {
  it('refuses a route that is not a feature page', () => {
    expect(() => pagePermission('AdminAppHome')).toThrow('AdminAppHome');
  });

  it.each([
    [CONTESTANTS.candidate, 'AdminAppContestantList'],
    [CONTESTANTS.organization, 'AdminAppContestantList'],
    [ALLIANCES, 'AdminAppAlliances'],
    [FACTIONS, 'AdminAppFactions'],
    [ELECTIONS, 'AdminAppElections'],
    [CONSTITUENCY_GROUPS, 'AdminAppConstituencyGroups'],
    [CONSTITUENCIES, 'AdminAppConstituencies']
  ] as const)('is the permission of the collection that the page lists: $name', ({ permission }, route) => {
    expect(permission).toBe(pagePermission(route));
  });
});

describe('pageIcon', () => {
  it('is the icon of the section for its own page and for every page below it', () => {
    const questions = ADMIN_FEATURE_PAGES.find(({ route }) => route === 'AdminAppQuestions')!;
    expect(pageIcon(ROUTE.AdminAppQuestions)).toBe(questions.icon);
    expect(pageIcon(ROUTE.AdminAppQuestion)).toBe(questions.icon);
    expect(pageIcon(ROUTE.AdminAppQuestionCategoryNew)).toBe(questions.icon);
  });

  it('takes the nearest section where one section stands below another', () => {
    for (const { route, params, icon } of ADMIN_FEATURE_PAGES) expect(pageIcon(ROUTE[route], params)).toBe(icon);
  });

  it('is undefined for a page of no section, and without a route', () => {
    expect(pageIcon(ROUTE.AdminAppHome)).toBeUndefined();
    expect(pageIcon(`${ROUTE.AdminAppQuestions}-other`)).toBeUndefined();
    expect(pageIcon(null)).toBeUndefined();
  });

  it('names Home above a section and the section above a page below it', () => {
    expect(pageAbove(ROUTE.AdminAppQuestions)).toEqual({ route: 'AdminAppHome', titleKey: 'adminApp.common.home' });
    expect(pageAbove(`${ROUTE.AdminAppQuestions}/new`)).toEqual({
      route: 'AdminAppQuestions',
      titleKey: 'adminApp.questions.title'
    });
    expect(pageAbove(ROUTE.AdminAppHome)).toBeUndefined();
  });

  it('tells the sections of one route apart by their params', () => {
    const params = { entityType: 'organization', entityId: 'x' };
    expect(pageIcon(ROUTE.AdminAppContestant, params)).toBe('organization');
    expect(pageAbove(ROUTE.AdminAppContestant, params)).toEqual({
      route: { route: 'AdminAppContestantList', entityType: 'organization' },
      titleKey: 'adminApp.contestants.lists.organization.title'
    });
    expect(pageAbove(ROUTE.AdminAppContestantList, params)?.route).toBe('AdminAppHome');
    expect(pageIcon(ROUTE.AdminAppContestantList)).toBeUndefined();
  });
});
