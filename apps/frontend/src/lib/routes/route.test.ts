import { describe, expect, it } from 'vitest';
import { buildRoute } from './buildRoute';
import { ADMIN_PROT, CONTESTANT_PROT, isApiRoute, isContestantRoute, isProtectedRoute, ROUTE } from './route';

describe('isApiRoute', () => {
  it.each([
    '/api',
    '/api/auth/logout',
    '/api/auth/callback',
    '/api/admin/[[project=uuid]]/jobs/single/[jobId]/progress'
  ])('claims the API route id %s', (routeId) => {
    expect(isApiRoute(routeId)).toBe(true);
  });

  it.each([
    '/',
    '/(voters)/(located)/results',
    '/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile',
    '/admin',
    '/apiary',
    '/(voters)/api'
  ])('does not claim the route id %s', (routeId) => {
    expect(isApiRoute(routeId)).toBe(false);
  });
});

describe('ROUTE.AuthConfirm', () => {
  it('is the confirm page between a mailed link and its verification, outside the API and both apps', () => {
    expect(ROUTE.AuthConfirm).toBe('/auth/confirm');
    expect(isApiRoute(ROUTE.AuthConfirm)).toBe(false);
    expect(isContestantRoute(ROUTE.AuthConfirm)).toBe(false);
  });
});

describe('ROUTE.ContestantAppSettings', () => {
  it('is the one settings page, directly below the protected root of the Contestant App, naming no entity', () => {
    expect(ROUTE.ContestantAppSettings).toBe(`${CONTESTANT_PROT}/settings`);
    expect(isProtectedRoute(ROUTE.ContestantAppSettings)).toBe(true);
  });

  it('is built with no params as the settings path at the app root', () => {
    expect(ROUTE.ContestantAppSettings).toBe(`${CONTESTANT_PROT}/settings`);
    expect(buildRoute({ route: 'ContestantAppSettings', locale: 'en' })).toBe('/contestant/settings');
  });
});

describe('the Admin App project segment', () => {
  const PROJECT = '00000000-0000-0000-0000-000000000001';

  it('puts the optional project segment above the protected group, and the home on the protected root', () => {
    expect(ADMIN_PROT).toBe('/admin/[[project=uuid]]/(protected)');
    expect(ROUTE.AdminAppHome).toBe(ADMIN_PROT);
    expect(isProtectedRoute(ROUTE.AdminAppHome)).toBe(true);
  });

  it('leaves the login and password pages outside the segment', () => {
    for (const route of [
      'AdminAppLogin',
      'AdminAppForgotPassword',
      'AdminAppEmailSent',
      'AdminAppResetPassword'
    ] as const)
      expect(ROUTE[route]).not.toContain('[[project=uuid]]');
  });

  it('builds an Admin App page with no project named as the unnamed path', () => {
    expect(buildRoute({ route: 'AdminAppQuestions', locale: 'en' })).toBe('/admin/questions');
    expect(buildRoute({ route: 'AdminAppHome', locale: 'en' })).toBe('/admin');
  });

  it('builds an Admin App page under the project a passed param names', () => {
    expect(buildRoute({ route: 'AdminAppQuestions', project: PROJECT, locale: 'en' })).toBe(
      `/admin/${PROJECT}/questions`
    );
    expect(buildRoute({ route: 'AdminAppHome', project: PROJECT, locale: 'en' })).toBe(`/admin/${PROJECT}`);
  });
});
