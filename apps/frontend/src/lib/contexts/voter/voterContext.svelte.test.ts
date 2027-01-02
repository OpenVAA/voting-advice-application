/**
 * What `VoterContextProvider` keeps on the device beside the answers: when the chosen elections and constituencies are saved, and what resetting the voter's data removes and tracks.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoterContextProvider } from './voterContext.svelte';

const { app, page, filterGroup, resetFilters } = vi.hoisted(() => ({
  resetFilters: vi.fn(),
  filterGroup: { filters: [], reset: vi.fn() },
  app: { current: undefined as unknown },
  page: {
    params: {},
    route: { id: '/(voters)/(located)/results' },
    url: { search: '?electionId=e1&constituencyId=c1' },
    data: {}
  }
}));

vi.mock('$app/env', () => ({ browser: true, dev: true, building: false, version: 'test' }));
vi.mock('$app/state', () => ({ page }));
vi.mock('../../contexts/app', () => ({ getAppContext: () => app.current }));
vi.mock('./filters/filterState.svelte', () => ({ filterState: () => ({ value: { e1: { candidate: filterGroup } } }) }));
vi.mock('../filter', () => ({ initFilterContext: () => ({ filterGroup, resetFilters }) }));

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

dataRoot.provideEntityData([{ type: 'candidate', id: 'a', firstName: 'Ada', lastName: 'Alpha', answers: {} }]);
dataRoot.provideNominationData([
  { id: 'n', entityType: 'candidate', entityId: 'a', electionId: 'e1', constituencyId: 'c1' }
]);
dataRoot.provideQuestionData({
  categories: [{ id: 'views', name: 'Views', type: 'opinion' }],
  questions: ['q1', 'q2'].map((id, order) => ({
    id,
    name: id,
    order,
    type: QUESTION_TYPE.Boolean,
    categoryId: 'views'
  }))
});

const nomination = dataRoot.candidateNominations![0];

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
    ctx.answers.setAnswer('q1', true);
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

  it('changes the data by Commands, which a program can call as well', async () => {
    const ctx = setup();
    ctx.answers.setAnswer('q1', false);
    expect(ctx.answers.answers.q1?.value).toBe(false);
    await ctx.commands.answerQuestion({ questionId: 'q1', value: true });
    expect(ctx.answers.answers.q1?.value).toBe(true);
    ctx.answers.deleteAnswer('q1');
    expect(ctx.answers.answers).toEqual({});
    ctx.startFromQuestion(null);
    expect(ctx.firstQuestionId).toBeNull();
    ctx.selectedQuestionCategoryIds = ['views'];
    expect(ctx.selectedQuestionCategoryIds).toEqual(['views']);
    ctx.bookmarks.toggle(nomination);
    expect(ctx.bookmarks.isBookmarked(nomination)).toBe(true);
    ctx.bookmarks.remove();
    expect(ctx.bookmarks.items).toEqual([]);
  });

  it('lets a Command reach the filters from outside a component', async () => {
    expect(await setup().commands.resetFilters({})).toMatchObject({ type: 'success' });
    expect(resetFilters).toHaveBeenCalledOnce();
  });

  it('keeps what a Command refuses out of the data', () => {
    const ctx = setup();
    ctx.answers.setAnswer('q1', 'perhaps');
    ctx.answers.setAnswer('none', true);
    expect(ctx.answers.answers).toEqual({});
  });

  it('describes itself to a program in plain data', () => {
    const ctx = setup();
    ctx.answers.setAnswer('q1', true);
    const { port } = ctx;
    const described = port.describe();
    expect(described).toEqual(structuredClone(described));
    expect(described.selection).toMatchObject({ elections: [{ id: 'e1' }], constituencies: [{ id: 'c1' }] });
    expect(described.answers).toMatchObject({ given: 1, questions: 2 });
    for (const { view } of described.views) expect(port.guide()).toContain(`- ${view}: `);
    const names = port.tools().map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(['goTo', 'answerQuestion', 'sendFeedback']));
    expect(names).not.toContain('fileSupportTicket');
    expect(port.tools().find(({ name }) => name === 'answerQuestion')?.payload).toMatchObject({
      required: expect.arrayContaining(['questionId'])
    });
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
