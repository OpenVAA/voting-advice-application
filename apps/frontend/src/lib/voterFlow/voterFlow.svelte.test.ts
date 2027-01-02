/**
 * The Voter App's flow over a fake voter context and a fake address: what it reads of them and what it answers to the layouts, the menu and the buttons.
 */

import { dynamicSettings, mergeSettings, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';

const { page, goto, invalidate } = vi.hoisted(() => ({
  page: {
    route: { id: null as string | null },
    params: {} as Record<string, string>,
    url: new URL('http://localhost/')
  },
  goto: vi.fn(async () => undefined),
  invalidate: vi.fn(async () => undefined)
}));
vi.mock('$app/state', () => ({ page }));
vi.mock('$app/navigation', () => ({ goto, invalidate }));

const { flowOf } = await import('./voterFlow.testUtils.svelte');
const { SELECTION_DEPENDENCY } = await import('./selectionCookie');

type Question = { id: string; category: { id: string } };

const QUESTIONS: Array<Question> = [
  { id: 'q1', category: { id: 'c1' } },
  { id: 'q2', category: { id: 'c1' } },
  { id: 'q3', category: { id: 'c2' } }
];

/** The data of two elections held in one group of constituencies. */
function dataRootWith(constituencyIds: Array<string>): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.provideElectionData(['a', 'b'].map((id) => ({ id, name: id, constituencyGroupIds: ['regions'] })));
  dataRoot.provideConstituencyData({
    groups: [{ id: 'regions', name: 'Regions', constituencyIds }],
    constituencies: constituencyIds.map((id) => ({ id, name: id }))
  });
  return dataRoot;
}

const CHOSEN = { electionId: ['a'], constituencyId: [] };

/** A fake voter context with two elections to choose from, the one constituency both are held in, and three questions in two categories. */
function contextOf(overrides: Record<string, unknown> = {}) {
  const dataRoot = dataRootWith(['country']);
  return {
    dataRoot,
    getRoute: { current: (to: { route: string; questionId?: string }) => `/${to.route}/${to.questionId ?? ''}` },
    electionsSelectable: true,
    constituenciesSelectable: false,
    chosenSelection: { electionId: [], constituencyId: [] },
    selectedElections: [] as Array<unknown>,
    opinionQuestions: QUESTIONS,
    selectedQuestionBlocks: { blocks: [QUESTIONS.slice(0, 2), QUESTIONS.slice(2)] },
    selectedQuestionCategoryIds: ['c1', 'c2'],
    ...overrides
  };
}

/** The shipped settings with the given ones merged over them. */
function settingsWith(settings: object): AppSettings {
  return mergeSettings({ ...staticSettings, ...dynamicSettings }, settings) as AppSettings;
}

/** States the address. */
function at(route: keyof typeof ROUTE | null, params: Record<string, string> = {}): void {
  page.route.id = route ? ROUTE[route] : null;
  page.params = params;
}

/** A flow of a visit that was let in and whose data is read. */
function locatedFlow(overrides?: Record<string, unknown>) {
  return Object.assign(flowOf(contextOf({ chosenSelection: CHOSEN, ...overrides })), {
    visit: 'admitted' as const,
    data: 'ready' as const
  });
}

beforeEach(() => {
  at('Home');
  goto.mockClear();
});

describe('what the flow reads', () => {
  it('reads the intent from the address', () => {
    at('Question', { questionId: 'q2' });
    expect(flowOf(contextOf()).intent).toEqual({ view: 'question', questionId: 'q2' });
    at(null);
    expect(flowOf(contextOf()).intent).toBeUndefined();
  });

  it('knows nothing of the selection before the elections are read', () => {
    const flow = flowOf(contextOf({ dataRoot: new DataRoot() }));
    expect(flow.facts.selection).toBeUndefined();
    expect(flow.menuItem('results').open).toBe(false);
  });

  it('reads a selection with a choice left as needed, and a named or implied one as settled', () => {
    expect(flowOf(contextOf()).facts.selection).toMatchObject({
      first: 'elections',
      elections: 'needed',
      constituencies: 'implied'
    });
    expect(flowOf(contextOf({ chosenSelection: CHOSEN })).facts.selection).toMatchObject({
      elections: 'chosen',
      constituencies: 'implied'
    });
  });

  it('reads it the same at the address of a view that needs it, where the step left is shown in place', () => {
    at('Results');
    const flow = flowOf(contextOf());
    expect(flow.facts.selection?.elections).toBe('needed');
    expect(flow.resolution).toMatchObject({ view: 'elections', unmet: 'electionsSettled' });
    expect(flow.step).toBe('elections');
    at('Elections');
    expect(flowOf(contextOf()).step).toBeUndefined();
  });

  it('reads which questions are answered', () => {
    const flow = flowOf(contextOf({ answers: { answers: { q1: { value: 1 }, q2: { value: null } } } }));
    expect(flow.facts.questions?.all).toEqual([
      { id: 'q1', categoryId: 'c1', answered: true },
      { id: 'q2', categoryId: 'c1', answered: false },
      { id: 'q3', categoryId: 'c2', answered: false }
    ]);
  });
});

describe('what the flow shows', () => {
  it('shows a closed project as closed at any address', () => {
    at('About');
    expect(flowOf(contextOf({ appSettings: settingsWith({ projectClosed: true }) })).resolution.view).toBe(
      'maintenance'
    );
  });

  it('decides an address that is no view of its own as the front page', () => {
    at(null);
    expect(flowOf(contextOf()).resolution.view).toBe('home');
  });

  it('shows a located view once the visit is let in and the data is read', () => {
    at('Results');
    const flow = flowOf(contextOf({ chosenSelection: CHOSEN }));
    expect(flow.located.pending).toBeDefined();
    flow.visit = 'admitted';
    expect(flow.located.pending).toBeDefined();
    flow.data = 'ready';
    expect(flow.located).toMatchObject({ view: 'results' });
    expect(flow.located.pending).toBeUndefined();
  });

  it('shows in place that the project is full, and that the data could not be read', () => {
    at('Results');
    const flow = flowOf(contextOf({ chosenSelection: CHOSEN }));
    flow.visit = 'full';
    expect(flow.located.view).toBe('full');
    flow.visit = 'admitted';
    flow.data = 'error';
    expect(flow.located.view).toBe('loadError');
  });

  it('asks where the answers are saved in place of a question', () => {
    at('Question', { questionId: 'q1' });
    const asking = { appSettings: settingsWith({ answerSaving: { prompt: 'beforeQuestions' } }) };
    expect(locatedFlow({ ...asking, answerSaving: { choice: undefined } }).resolution.view).toBe('answerSaving');
    expect(locatedFlow({ ...asking, answerSaving: { choice: 'session' } }).resolution.view).toBe('question');
  });
});

describe('where the flow leads', () => {
  it('leads the browser past a questions intro the project does not show', () => {
    at('Questions');
    const flow = locatedFlow({ appSettings: settingsWith({ questions: { questionsIntro: { show: false } } }) });
    expect(flow.forward).toEqual({ view: 'categoryIntro', categoryId: 'c1' });
  });

  it('leads nowhere from a view that is shown', () => {
    at('Questions');
    expect(locatedFlow().forward).toBeUndefined();
  });

  it('starts at the intro, or at the selection when the project skips the intro', () => {
    expect(flowOf(contextOf()).steps.next?.intent).toEqual({ view: 'intro' });
    const skipping = flowOf(contextOf({ appSettings: settingsWith({ frontPage: { skipIntro: true } }) }));
    expect(skipping.steps.next?.intent).toEqual({ view: 'elections' });
  });

  it('steps through the questions, by way of the intro of a category, and on to the results', () => {
    at('Question', { questionId: 'q2' });
    expect(locatedFlow().steps).toMatchObject({
      next: { intent: { view: 'categoryIntro', categoryId: 'c2' }, label: 'skip' },
      previous: { intent: { view: 'question', questionId: 'q1' } }
    });
    at('Question', { questionId: 'q3' });
    expect(locatedFlow().steps.next?.intent).toEqual({ view: 'results' });
  });

  it('offers no steps from a view shown in place of the asked one', () => {
    at('Results');
    const flow = flowOf(contextOf({ chosenSelection: CHOSEN }));
    flow.visit = 'full';
    at('Question', { questionId: 'q1' });
    expect(flow.steps).toEqual({});
  });

  it('writes the address of an intent and goes there', async () => {
    const flow = flowOf(contextOf());
    expect(flow.href({ view: 'question', questionId: 'q2' })).toBe('/Question/q2');
    await flow.go({ view: 'results' }, { replace: true });
    expect(goto).toHaveBeenCalledExactlyOnceWith('/Results/', { replace: true });
  });
});

describe('a selection that changes while a view is on the screen', () => {
  it('is read anew for a view that needs it, and by the next navigation elsewhere', async () => {
    at('Elections');
    await flowOf(contextOf()).readSelectionAnew();
    expect(invalidate).not.toHaveBeenCalled();
    at('Results');
    await flowOf(contextOf()).readSelectionAnew();
    expect(invalidate).toHaveBeenCalledExactlyOnceWith(SELECTION_DEPENDENCY);
  });
});

describe('the place within the results', () => {
  const ELECTIONS = [{ id: 'a' }, { id: 'b' }];
  /** A flow whose voter chose the given elections, each with candidates and parties. */
  function resultsFlow(chosen: Array<string>, selected = ELECTIONS.filter((e) => chosen.includes(e.id))) {
    return locatedFlow({
      getRoute: { current: (to: object) => JSON.stringify(to) },
      chosenSelection: { electionId: chosen, constituencyId: [] },
      // With none chosen, the selection is implied.
      ...(!chosen.length && { appSettings: settingsWith({ elections: { disallowSelection: true } }) }),
      selectedElections: selected,
      electionsWithNominations: selected,
      nominationCounts: Object.fromEntries(selected.map((e) => [e.id, { candidate: 2, organization: 1 }]))
    });
  }

  it('is read from the address and the elections of the selection', () => {
    at('ResultEntity', { electionTab: 'b', entityTab: 'organizations', entity: 'candidate', id: 'x' });
    expect(resultsFlow(['a', 'b']).resultsPlace).toEqual({
      electionId: 'b',
      tab: 'organization',
      entity: { type: 'candidate', id: 'x' }
    });
    at('Question', { questionId: 'q1' });
    expect(resultsFlow(['a']).resultsPlace).toEqual({ electionId: 'a', tab: 'candidate' });
  });

  it('leads the browser to the corrected address once the results are shown', () => {
    at('ResultEntity', {});
    expect(resultsFlow(['a']).forward).toEqual({ view: 'results', electionId: 'a' });
    at('ResultEntity', { electionTab: 'stale' });
    expect(resultsFlow(['a', 'b']).forward).toEqual({ view: 'results' });
    at('ResultEntity', { electionTab: 'a', entityTab: 'candidates', entity: 'candidate' });
    expect(resultsFlow(['a']).forward).toEqual({ view: 'results', electionId: 'a', tab: 'candidate' });
    at('ResultEntity', { electionTab: 'a' });
    expect(resultsFlow(['a']).forward).toBeUndefined();
  });

  it('writes the corrected address, so that the results are opened in one navigation', () => {
    at('Question', { questionId: 'q1' });
    expect(resultsFlow(['a']).href({ view: 'results' })).toBe(
      JSON.stringify({ route: 'ResultEntity', electionTab: 'a' })
    );
    expect(resultsFlow(['a', 'b']).href({ view: 'results' })).toBe(resultsFlow([]).href({ view: 'results' }));
  });

  it('leads nowhere while the results are not shown', () => {
    at('ResultEntity', {});
    const flow = resultsFlow(['a']);
    Object.assign(flow, { data: undefined });
    expect(flow.forward).toBeUndefined();
  });

  it('moves to another list and closes the details, keeping what the move does not name', async () => {
    at('ResultEntity', { electionTab: 'a', entityTab: 'organizations', entity: 'organization', id: 'x' });
    const flow = resultsFlow(['a', 'b']);
    expect(flow.resultsIntent({ entity: undefined })).toEqual({
      view: 'results',
      electionId: 'a',
      tab: 'organization'
    });
    expect(flow.resultsIntent({ tab: 'candidate', entity: undefined })).toEqual({
      view: 'results',
      electionId: 'a',
      tab: 'candidate'
    });
    expect(flow.resultsIntent({ electionId: 'b' })).toEqual({
      view: 'results',
      electionId: 'b',
      tab: 'organization',
      entity: { type: 'organization', id: 'x' }
    });
    await flow.goInResults({ tab: 'candidate', entity: undefined }, { reset: false });
    expect(goto).toHaveBeenCalledExactlyOnceWith(
      JSON.stringify({ route: 'ResultEntity', electionTab: 'a', entityTab: 'candidates' }),
      { reset: false }
    );
  });

  it('writes the implied election into the address of a list, which is read only after its election', () => {
    at('ResultEntity', {});
    const flow = resultsFlow([], [ELECTIONS[0]]);
    expect(flow.forward).toBeUndefined();
    expect(flow.resultsIntent({ tab: 'organization' })).toEqual({
      view: 'results',
      electionId: 'a',
      tab: 'organization'
    });
    expect(flow.resultsIntent({})).toEqual({ view: 'results' });
  });
});

describe('what the menu lists', () => {
  it('lists a step of the selection only while it has a choice', () => {
    const flow = flowOf(contextOf());
    expect(flow.menuItem('elections')).toEqual({ offered: true, open: true });
    expect(flow.menuItem('constituencies').offered).toBe(false);
  });

  it('closes the second step until the first is taken', () => {
    const settings = settingsWith({ elections: { startFromConstituencyGroup: 'regions' } });
    const dataRoot = dataRootWith(['north', 'south']);
    const context = { appSettings: settings, dataRoot, constituenciesSelectable: true };
    expect(flowOf(contextOf(context)).menuItem('elections')).toEqual({ offered: true, open: false });
    expect(flowOf(contextOf(context)).menuItem('constituencies')).toEqual({ offered: true, open: true });
    const taken = flowOf(contextOf({ ...context, chosenSelection: { electionId: [], constituencyId: ['north'] } }));
    expect(taken.menuItem('elections').open).toBe(true);
  });

  it('closes the views that need the selection while a choice is left', () => {
    const open = flowOf(contextOf({ chosenSelection: CHOSEN }));
    const closed = flowOf(contextOf());
    for (const view of ['questionsIntro', 'results', 'bookmarks'] as const) {
      expect(open.menuItem(view).open).toBe(true);
      expect(closed.menuItem(view).open).toBe(false);
    }
  });

  it('lists all nominations only where the project has them', () => {
    for (const showAllNominations of [true, false]) {
      const flow = flowOf(contextOf({ appSettings: settingsWith({ entities: { showAllNominations } }) }));
      expect(flow.menuItem('nominations').offered).toBe(showAllNominations);
    }
  });
});
