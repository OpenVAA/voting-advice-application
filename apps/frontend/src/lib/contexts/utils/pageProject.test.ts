import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageProjectIdOrNull, requirePageProjectId } from './pageProject';

/**
 * The page's project is read from `page.data.projectId` on every call, so a client-side navigation that changes the project is seen by the next call.
 */
const { pageBox } = vi.hoisted(() => ({
  pageBox: { page: { data: {} as { projectId?: string | null } } }
}));

vi.mock('$app/state', () => ({
  get page() {
    return pageBox.page;
  }
}));

afterEach(() => {
  pageBox.page = { data: {} };
});

describe('requirePageProjectId', () => {
  it('answers the page’s project, read again on every call', () => {
    pageBox.page.data.projectId = 'P';
    expect(requirePageProjectId()).toBe('P');
    pageBox.page.data.projectId = 'Q';
    expect(requirePageProjectId()).toBe('Q');
  });

  it.each([
    ['undefined', undefined],
    ['null', null]
  ])('throws when the page’s project is %s', (_kind, projectId) => {
    pageBox.page.data.projectId = projectId;
    expect(() => requirePageProjectId()).toThrow('No project on this page');
  });
});

describe('pageProjectIdOrNull', () => {
  it('answers the page’s project, read again on every call', () => {
    pageBox.page.data.projectId = 'P';
    expect(pageProjectIdOrNull()).toBe('P');
    pageBox.page.data.projectId = 'Q';
    expect(pageProjectIdOrNull()).toBe('Q');
  });

  it.each([
    ['undefined', undefined],
    ['null', null]
  ])('answers null when the page’s project is %s', (_kind, projectId) => {
    pageBox.page.data.projectId = projectId;
    expect(pageProjectIdOrNull()).toBeNull();
  });
});
