import { describe, expect, it } from 'vitest';
import { buildRoute } from './buildRoute';
import { ROUTE } from './route';

/**
 * `buildRoute` carries the current page's `project` route param, so an Admin App link built on a page whose URL names a project names it too, and one built on an unnamed page does not.
 */
describe('buildRoute — the Admin App project param from the current page', () => {
  const PROJECT = '00000000-0000-0000-0000-000000000001';
  const named = { params: { project: PROJECT }, route: { id: ROUTE.AdminAppJobs }, url: { search: '' } };
  const unnamed = { params: {}, route: { id: ROUTE.AdminAppJobs }, url: { search: '' } };

  it('keeps the project the current page names', () => {
    expect(buildRoute({ route: 'AdminAppQuestions', locale: 'en' }, named)).toBe(`/admin/${PROJECT}/questions`);
    expect(buildRoute({ route: 'AdminAppHome', locale: 'en' }, named)).toBe(`/admin/${PROJECT}`);
    expect(buildRoute({ route: 'AdminAppQuestion', questionId: PROJECT, locale: 'en' }, named)).toBe(
      `/admin/${PROJECT}/questions/${PROJECT}`
    );
  });

  it('names no project when the current page names none', () => {
    expect(buildRoute({ route: 'AdminAppQuestions', locale: 'en' }, unnamed)).toBe('/admin/questions');
    expect(buildRoute({ route: 'AdminAppHome', locale: 'en' }, unnamed)).toBe('/admin');
  });

  it('does not put the project on a route outside the segment', () => {
    expect(buildRoute({ route: 'AdminAppLogin', locale: 'en' }, named)).toBe('/admin/login');
    expect(buildRoute({ route: 'ContestantAppHome', locale: 'en' }, named)).toBe('/contestant');
  });
});
