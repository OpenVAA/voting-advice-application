/**
 * `closeOnNavigation`: when an unrouted drawer closes, over the page and in a column beside it.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavigationPage } from '#lib/utils/viewTransition.ts';

type Navigation = { from: NavigationPage | null; to: NavigationPage | null };

const callbacks = vi.hoisted(() => ({
  before: undefined as (() => void) | undefined,
  after: undefined as ((navigation: unknown) => void) | undefined
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (callback: () => void) => (callbacks.before = callback),
  afterNavigate: (callback: (navigation: unknown) => void) => (callbacks.after = callback)
}));

const { closeOnNavigation } = await import('./closeOnNavigation');
const { drawerHost } = await import('./drawerHostState.svelte');

const list: NavigationPage = { route: { id: '/results' }, params: {} };
const entity: NavigationPage = { route: { id: '/results' }, params: { entity: 'candidate', id: 'c-1' } };
const questions: NavigationPage = { route: { id: '/questions' }, params: {} };

const close = vi.fn();

/** The number of calls of `close` before and after the navigation. */
function navigate(navigation: Navigation): [number, number] {
  callbacks.before!();
  const before = close.mock.calls.length;
  callbacks.after!(navigation);
  return [before, close.mock.calls.length];
}

beforeEach(() => {
  close.mockClear();
  closeOnNavigation(close);
});

describe('closeOnNavigation', () => {
  it('closes a drawer over the page before any navigation', () => {
    drawerHost.hasRoom = false;
    expect(navigate({ from: list, to: questions })).toEqual([1, 1]);
    expect(navigate({ from: list, to: entity })).toEqual([2, 2]);
  });

  it('closes one in a column after a navigation to another page', () => {
    drawerHost.hasRoom = true;
    expect(navigate({ from: list, to: questions })).toEqual([0, 1]);
  });

  it('keeps one in a column while the page only opens or closes its routed drawer', () => {
    drawerHost.hasRoom = true;
    expect(navigate({ from: list, to: entity })).toEqual([0, 0]);
    expect(navigate({ from: entity, to: list })).toEqual([0, 0]);
  });
});
