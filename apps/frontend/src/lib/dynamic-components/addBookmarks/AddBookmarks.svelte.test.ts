/**
 * `AddBookmarks`: whom it lists, and what a press on one does. A message is its key, with its parameters.
 */

import { DataRoot, ENTITY_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import type { AnyNominationVariant } from '@openvaa/data';

const saved = new SvelteSet<string>();
const context = {
  t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${Object.values(params).join()}` : key),
  locale: 'en',
  darkMode: false,
  track: () => undefined,
  appType: { current: 'voter' },
  appSettings: { results: { cardContents: { candidate: [], organization: [] } } },
  getRoute: { current: () => '#' },
  bookmarks: {
    isBookmarked: ({ id }: AnyNominationVariant) => saved.has(id),
    canBookmark: () => true,
    toggle: ({ id }: AnyNominationVariant) => saved.delete(id) || saved.add(id)
  }
};
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));

stubMatchMedia();
polyfillDialogs();
// Ends at once, so that a card that leaves is gone.
Element.prototype.animate = vi.fn(() => {
  const animation = { cancel: () => undefined, onfinish: null as (() => void) | null, currentTime: 0 };
  setTimeout(() => animation.onfinish?.());
  return animation;
}) as never;
Element.prototype.getAnimations = () => [];

const { default: AddBookmarks } = await import('./AddBookmarks.svelte');

const IDS = ['ada', 'bo', 'cy'];
const root = new DataRoot();
root.provideElectionData([
  { id: 'e', name: 'Election', constituencyGroupIds: ['g'], electionDate: '2027-01-01', electionType: 'general' }
] as never);
root.provideConstituencyData({
  groups: [{ id: 'g', name: 'Group', constituencyIds: ['k'] }],
  constituencies: [{ id: 'k', name: 'Constituency' }]
} as never);
root.provideEntityData(
  IDS.map((id) => ({ type: ENTITY_TYPE.Candidate, id, firstName: id, lastName: 'Beta' }) as const)
);
root.provideNominationData(
  IDS.map((entityId) => ({
    id: `n-${entityId}`,
    entityType: ENTITY_TYPE.Candidate,
    entityId,
    electionId: 'e',
    constituencyId: 'k'
  })) as never
);
const entities = root.candidateNominations!;

let teardown: (() => void) | undefined;
beforeEach(() => saved.clear());
afterEach(() => {
  vi.useRealTimers();
  teardown?.();
});

function renderOpen(numCompared?: number) {
  const target = document.body.appendChild(document.createElement('div'));
  const onAdd = vi.fn();
  const component = mount(AddBookmarks, { target, props: { entities, entityType: 'candidate', numCompared, onAdd } });
  flushSync();
  component.open();
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  function buttons(): Array<HTMLElement> {
    return [...target.querySelectorAll<HTMLElement>('[data-testid="entity-card-action"]')];
  }
  return {
    target,
    onAdd,
    buttons,
    names: () => buttons().map((button) => button.getAttribute('aria-label')),
    info: () => target.querySelector('[data-testid="bookmarks-add-status"]')!.textContent!.trim(),
    status: () => target.querySelector('[role="status"]')!.textContent
  };
}

describe('AddBookmarks', () => {
  it('lists those not bookmarked', () => {
    saved.add('n-bo');
    expect(renderOpen().names()).toEqual(['bookmarks.add.one ada Beta', 'bookmarks.add.one cy Beta']);
  });

  it('bookmarks the pressed one, tells so and moves the focus to the next', async () => {
    const { buttons, names, onAdd, info } = renderOpen(3);
    expect(info()).toBe('bookmarks.add.info');
    buttons()[0].click();
    flushSync();
    expect([...saved]).toEqual(['n-ada']);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('n-ada');
    expect(info()).toBe('bookmarks.add.added ada Beta bookmarks.compare.comparing results.candidate.numShown 3');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('bookmarks.add.one bo Beta');
    await vi.waitFor(() => expect(names()).toHaveLength(2));
  });

  it('announces who was added once the next one has the focus, and not when the sentence itself has it', () => {
    vi.useFakeTimers();
    saved.add('n-cy');
    const { buttons, status } = renderOpen();
    buttons()[0].click();
    flushSync();
    expect(status()).toBe('');
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(status()).toBe('bookmarks.add.added ada Beta');
    teardown?.();

    saved.add('n-ada');
    const last = renderOpen();
    last.buttons()[0].click();
    flushSync();
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(document.activeElement?.textContent?.trim()).toBe('bookmarks.add.added bo Beta');
    expect(last.status()).toBe('');
  });

  it('says when no one is left', () => {
    for (const id of IDS) saved.add(`n-${id}`);
    const { target, names } = renderOpen();
    expect(names()).toEqual([]);
    expect(target.textContent).toContain('bookmarks.add.none');
  });
});
