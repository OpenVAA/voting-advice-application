/**
 * The bookmarks layout over real nominations and a fake voter context: opening an entity from either view reports it, with its score when it has one. Messages are their keys, and a route is its name.
 */

import { dynamicSettings } from '@openvaa/app-shared';
import { DataRoot, ENTITY_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { ROUTE } from '#lib/routes/index.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { withFlow } from '#lib/voterFlow/voterFlow.testUtils.svelte.ts';

const root = new DataRoot();
root.provideElectionData([
  { id: 'e', name: 'Election', constituencyGroupIds: ['g'], electionDate: '2027-01-01', electionType: 'general' }
] as never);
root.provideConstituencyData({
  groups: [{ id: 'g', name: 'Group', constituencyIds: ['k'] }],
  constituencies: [{ id: 'k', name: 'Constituency' }]
} as never);
root.provideEntityData([{ type: ENTITY_TYPE.Candidate, id: 'ada', firstName: 'Ada', lastName: 'Alpha' }]);
const PLACE = { entityType: ENTITY_TYPE.Candidate, entityId: 'ada', electionId: 'e', constituencyId: 'k' };
root.provideNominationData([{ id: 'n', ...PLACE }] as never);

const nomination = root.candidateNominations![0];
const ranked = new Match({ distance: 0.2, target: nomination });
const box = { route: ROUTE.Bookmarks as string, entity: nomination as unknown };
const track = vi.fn();

const context = withFlow({
  t: (key: string) => key,
  locale: 'en',
  darkMode: false,
  track,
  appType: { current: 'voter' },
  appSettings: dynamicSettings,
  getRoute: { current: (route: string) => `/${route}` },
  answers: { answers: {} },
  answerSaving: { savesToDevice: true },
  bookmarks: { enabled: true, items: [PLACE], isBookmarked: () => true, canBookmark: () => true },
  pinnedQuestions: { enabled: false, ids: [] },
  questionWeights: { enabled: false, getWeight: () => 1 },
  getOpinionQuestions: () => [],
  voterTools: { bookmarks: true, comparison: true, editInComparison: false },
  dataRoot: root,
  selectedElections: root.elections,
  selectedConstituencies: root.constituencies,
  get matches() {
    return { e: { candidate: [box.entity] } };
  }
});
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { push: () => () => undefined, use: () => undefined },
    useTopBar: () => undefined
  })
}));
vi.mock('$app/state', () => ({
  page: {
    params: {},
    route: {
      get id() {
        return box.route;
      }
    },
    url: new URL('http://localhost/bookmarks')
  }
}));
vi.mock('$app/navigation', () => ({ afterNavigate: () => undefined, beforeNavigate: () => undefined, goto: vi.fn() }));

stubMatchMedia();
polyfillDialogs();
installResizeObserver();

const { default: Layout } = await import('./BookmarksFrame.svelte');

let teardown: (() => void) | undefined;
afterEach(() => {
  teardown?.();
  track.mockClear();
});

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const children = createRawSnippet(() => ({ render: () => '<span></span>' }));
  const component = mount(Layout, { target, props: { children } });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

describe('opening an entity', () => {
  it.each([
    ['list', ROUTE.Bookmarks, 'entity-card-action'],
    ['comparison', ROUTE.BookmarksCompare, 'bookmarks-compare-open-entity']
  ])('is reported from the %s, with the score of a match', (_, route, testId) => {
    const selector = `[data-testid="${testId}"]`;
    Object.assign(box, { route, entity: ranked });
    render().querySelector<HTMLElement>(selector)!.click();
    expect(track).toHaveBeenCalledExactlyOnceWith('results_ranked_entity', { entityType: 'candidate', score: 80 });
    teardown?.();
    track.mockClear();

    box.entity = nomination;
    render().querySelector<HTMLElement>(selector)!.click();
    expect(track).toHaveBeenCalledExactlyOnceWith('results_browse_entity', { entityType: 'candidate' });
  });
});
