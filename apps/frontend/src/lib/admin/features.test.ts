/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';
import { ALLIANCES, CONTESTANTS, FACTIONS } from './entities/entities';
import { ADMIN_FEATURE_PAGES, isPageOffered, pageAbove, pagePermission, pageSection } from './features';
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

describe('isPageOffered', () => {
  it('follows the permission of the page, and offers it when the permissions could not be read', () => {
    expect(isPageOffered({ permissions: ['nomination.confirm'] }, 'AdminAppOfficialList')).toBe(true);
    expect(isPageOffered({ permissions: ['project.edit_questions'] }, 'AdminAppOfficialList')).toBe(false);
    expect(isPageOffered({ permissions: null }, 'AdminAppOfficialList')).toBe(true);
  });

  it('leaves out a page of a feature that is disabled or that the plan leaves out', () => {
    const { route } = ADMIN_FEATURE_PAGES.find(({ feature }) => feature === 'llm')!;
    expect(isPageOffered({}, route)).toBe(true);
    expect(isPageOffered({ disabledFeatures: ['llm'] }, route)).toBe(false);
  });
});

describe('pageSection', () => {
  it('is the icon of the section for its own page and for every page below it', () => {
    const questions = ADMIN_FEATURE_PAGES.find(({ route }) => route === 'AdminAppQuestions')!;
    expect(pageSection(ROUTE.AdminAppQuestions)?.icon).toBe(questions.icon);
    expect(pageSection(ROUTE.AdminAppQuestion)?.icon).toBe(questions.icon);
    expect(pageSection(ROUTE.AdminAppQuestionCategoryNew)?.icon).toBe(questions.icon);
  });

  it('takes the nearest section where one section stands below another', () => {
    for (const { route, params, icon } of ADMIN_FEATURE_PAGES)
      expect(pageSection(ROUTE[route], params)?.icon).toBe(icon);
  });

  it('is undefined for a page of no section, and without a route', () => {
    expect(pageSection(ROUTE.AdminAppHome)?.icon).toBeUndefined();
    expect(pageSection(`${ROUTE.AdminAppQuestions}-other`)?.icon).toBeUndefined();
    expect(pageSection(null)?.icon).toBeUndefined();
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
    expect(pageSection(ROUTE.AdminAppContestant, params)?.icon).toBe('organization');
    expect(pageAbove(ROUTE.AdminAppContestant, params)).toEqual({
      route: { route: 'AdminAppContestantList', entityType: 'organization' },
      titleKey: 'adminApp.contestants.lists.organization.title'
    });
    expect(pageAbove(ROUTE.AdminAppContestantList, params)?.route).toBe('AdminAppHome');
    expect(pageSection(ROUTE.AdminAppContestantList)?.icon).toBeUndefined();
  });
});
