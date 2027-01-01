/**
 * `bookmarkState`: what a bookmark holds, what is stored and tracked, and what an unusable stored value or the setting does.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOTER_DATA } from '#lib/privacy/index.ts';
import { bookmarkState } from './bookmarkState.svelte';
import { localStorageState } from '../utils/persistedState.svelte';
import type { AnyNominationVariant } from '@openvaa/data';
import type { TrackingService } from '../app/tracking';
import type { Bookmark, BookmarkState } from './bookmarkState.type';

const { key: KEY } = VOTER_DATA.bookmarks;

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));

function bookmark(entityId: string, rest: Partial<Bookmark> = {}): Bookmark {
  return { entityType: 'candidate', entityId, electionId: 'e1', constituencyId: 'c1', ...rest };
}

function nomination(entityId: string, rest: Record<string, unknown> = {}): AnyNominationVariant {
  return { data: { id: 'n1', ...bookmark(entityId), ...rest } } as unknown as AnyNominationVariant;
}

describe('bookmarkState', () => {
  let cleanup: (() => void) | undefined;
  const track = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    track.mockClear();
  });
  afterEach(() => cleanup?.());

  function store(data: unknown): void {
    localStorage.setItem(KEY, JSON.stringify({ version: staticSettings.appVersion.version, data }));
  }

  function setup(enabled = true): { state: BookmarkState; setEnabled: (value: boolean) => void } {
    let state!: BookmarkState;
    const source = $state({ enabled });
    cleanup = $effect.root(() => {
      state = bookmarkState({
        track: track as unknown as TrackingService['track'],
        isEnabled: () => source.enabled,
        store: localStorageState<ReadonlyArray<Bookmark>>(KEY, [])
      });
    });
    flushSync();
    return { state, setEnabled: (value) => (source.enabled = value) };
  }

  it('keeps the entity, election and constituency in the order bookmarked, and nothing else', () => {
    const { state } = setup();
    for (const id of ['b', 'a', 'b']) state.toggle(nomination(id));
    state.toggle(nomination('a', { electionId: 'e2' }));
    flushSync();
    expect(state.items).toEqual([bookmark('a'), bookmark('a', { electionId: 'e2' })]);
    expect(JSON.parse(localStorage.getItem(KEY)!).data).toEqual(state.items);
    expect(state.isBookmarked(nomination('a'))).toBe(true);
    expect(state.isBookmarked(nomination('a', { constituencyId: 'c2' }))).toBe(false);
    expect(state.isBookmarked(nomination('b'))).toBe(false);
    expect(track.mock.calls.slice(1, 3)).toEqual([
      ['entity_bookmark', { entityType: 'candidate', bookmarked: true }],
      ['entity_bookmark', { entityType: 'candidate', bookmarked: false }]
    ]);
    expect(track).toHaveBeenCalledTimes(4);
  });

  it('refuses a faction', () => {
    const { state } = setup();
    const faction = nomination('f', { entityType: 'faction' });
    expect(state.canBookmark(faction)).toBe(false);
    state.toggle(faction);
    expect(state.items).toEqual([]);
    expect(track).not.toHaveBeenCalled();
  });

  it('removes the given bookmarks, or all, and tracks how many', () => {
    store([bookmark('a'), bookmark('b'), bookmark('c')]);
    const { state } = setup();
    state.remove([bookmark('b')]);
    flushSync();
    expect(state.items).toEqual([bookmark('a'), bookmark('c')]);
    state.remove();
    flushSync();
    expect(state.items).toEqual([]);
    state.remove();
    expect(track.mock.calls).toEqual([
      ['bookmarks_clear', { numBookmarks: 1 }],
      ['bookmarks_clear', { numBookmarks: 2 }]
    ]);
  });

  it.each([{ x: 1 }, 'x', [1, null, { entityType: 'candidate', entityId: 3 }]])(
    'reads a stored %j as no bookmarks',
    (data) => {
      store(data);
      expect(setup().state.items).toEqual([]);
    }
  );

  it('holds nothing while bookmarks are off, and finds what was stored when they are on again', () => {
    store([bookmark('a')]);
    const { state, setEnabled } = setup(false);
    expect(state.items).toEqual([]);
    expect(state.canBookmark(nomination('a'))).toBe(false);
    state.toggle(nomination('b'));
    setEnabled(true);
    flushSync();
    expect(state.items).toEqual([bookmark('a')]);
  });
});
