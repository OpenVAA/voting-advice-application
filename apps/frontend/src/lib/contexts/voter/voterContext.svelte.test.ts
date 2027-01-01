/**
 * What `VoterContextProvider` keeps on the device beside the answers: when the chosen elections and constituencies are saved, and what resetting the voter's data removes and tracks.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoterContextProvider } from './voterContext.svelte';
import type { AnyNominationVariant } from '@openvaa/data';

const { app, page, filterGroup } = vi.hoisted(() => ({
  filterGroup: { filters: [], reset: vi.fn() },
  app: { current: undefined as unknown },
  page: { params: {}, url: { search: '?electionId=e1&constituencyId=c1' }, data: {} }
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/state', () => ({ page }));
vi.mock('../../contexts/app', () => ({ getAppContext: () => app.current }));
vi.mock('./filters/filterState.svelte', () => ({ filterState: () => ({ value: { e1: { candidate: filterGroup } } }) }));
vi.mock('../filter', () => ({ getFilterContext: () => undefined, initFilterContext: () => undefined }));

const dataRoot = new DataRoot();
dataRoot.provideElectionData([
  { id: 'e1', name: 'Election', constituencyGroupIds: ['g1'] },
  { id: 'e2', name: 'Other election', constituencyGroupIds: ['g1'] }
]);
dataRoot.provideConstituencyData({
  groups: [{ id: 'g1', name: 'Group', constituencyIds: ['c1', 'c2'] }],
  constituencies: [
    { id: 'c1', name: 'North' },
    { id: 'c2', name: 'South' }
  ]
});

const nomination = {
  data: { entityType: 'candidate', entityId: 'a', electionId: 'e1', constituencyId: 'c1' }
} as unknown as AnyNominationVariant;

describe('VoterContextProvider', () => {
  const track = vi.fn();
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    app.current = {
      appSettings: { ...staticSettings, ...dynamicSettings },
      dataRoot,
      locale: 'en',
      t: (key: string) => key,
      track
    };
  });
  afterEach(() => {
    cleanup?.();
    localStorage.clear();
    sessionStorage.clear();
    track.mockClear();
    filterGroup.reset.mockClear();
  });

  function setup(): VoterContextProvider {
    let ctx!: VoterContextProvider;
    cleanup = $effect.root(() => {
      ctx = new VoterContextProvider();
    });
    flushSync();
    return ctx;
  }

  function savedIds({ savedSelection }: VoterContextProvider) {
    return savedSelection && [...savedSelection.elections, ...savedSelection.constituencies].map(({ id }) => id);
  }

  it('saves the chosen elections and constituencies once the voter has bookmarked, without any answers', () => {
    const ctx = setup();
    expect(savedIds(ctx)).toBeUndefined();
    ctx.bookmarks.toggle(nomination);
    flushSync();
    expect(savedIds(ctx)).toEqual(['e1', 'c1']);
  });

  it('keeps the chosen elections and constituencies with the bookmarks when the answers are cleared', () => {
    const ctx = setup();
    ctx.answers.setAnswer('q1', 1);
    ctx.bookmarks.toggle(nomination);
    flushSync();
    // The page the voter clears from names no choice, so nothing saves it again.
    const { search } = page.url;
    page.url.search = '';
    ctx.resetVoterData({ keepBookmarks: true });
    cleanup?.();
    const next = setup();
    page.url.search = search;
    expect(next.answers.answers).toEqual({});
    expect(next.bookmarks.items).toHaveLength(1);
    expect(savedIds(next)).toEqual(['e1', 'c1']);
    expect(track).not.toHaveBeenCalledWith('bookmarks_clear', expect.anything());
  });

  it('returns the order of the opinions to the default and resets the result filters when the data is cleared', () => {
    const ctx = setup();
    ctx.pickedQuestionOrder = 'distance';
    ctx.resetVoterData();
    expect(ctx.pickedQuestionOrder).toBe('category');
    expect(filterGroup.reset).toHaveBeenCalledOnce();
  });

  it('removes them with the bookmarks, and tracks how many bookmarks there were', () => {
    const ctx = setup();
    ctx.bookmarks.toggle(nomination);
    flushSync();
    ctx.resetVoterData();
    flushSync();
    expect(savedIds(ctx)).toBeUndefined();
    expect(ctx.bookmarks.items).toEqual([]);
    ctx.resetVoterData();
    expect(track.mock.calls.filter(([name]) => name === 'bookmarks_clear')).toEqual([
      ['bookmarks_clear', { numBookmarks: 1 }]
    ]);
  });
});
