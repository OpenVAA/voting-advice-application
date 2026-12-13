/**
 * The Contestant App's entity layout, mounted for real against a fake contestant context, with the real `ReadFailure` below it.
 *
 * What this file holds: a load that answers a failed read, and data the layout cannot use, are both shown as the read-failure view in place of the page, and nothing is applied to the data root or the user data; usable data renders the page and applies both. A navigation the application makes inside the entity to another section of it invalidates the entity load's key; a navigation within a section, the entry, a Back or Forward through the history and a navigation that changes or leaves the entity do not. Data that arrives identical to what is applied applies nothing again. A refresh that fails while the page shows resolved data keeps that data, logged once, unless the URL has moved on to another entity: the cases drive it through the captured `afterNavigate` callback, a fake `invalidate` that applies the new data before it settles, as SvelteKit does, and a reactive `page.params`. The refresh the layout offers to the pages below it invalidates the same key, keeps the last good data on a failed read as well, and never rejects; one that applies fresh data stands in for the refresh of the first navigation that completes after it starts, and one that fails, or that the page forgets, does not.
 */

import { log } from '@openvaa/app-shared';
import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { EntityRefresh } from '#lib/contestant/utils/entityRefresh.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

const { init, leaveEntity, setDataRoot } = vi.hoisted(() => ({
  init: vi.fn(),
  leaveEntity: vi.fn(),
  setDataRoot: vi.fn()
}));

const { context, box } = fakeContestantContext(
  {
    actAs: undefined as ActAsState | undefined,
    appSettings: {
      admin: { email: 'support@example.org' },
      contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } }
    },
    answersLocked: false,
    unansweredRequiredInfoQuestions: [],
    unansweredOpinionQuestions: []
  },
  () => ({
    getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
    logout: async () => undefined,
    setDataRoot,
    userData: { init, leaveEntity, savedEntityData: undefined }
  })
);

/** The part of a navigation's `from` and `to` the layout reads. */
type NavTarget = { params: Record<string, string> | null; route: { id: string | null } };
type AfterNavigateCallback = (nav: { type: string; from: NavTarget | null; to: NavTarget | null }) => void;

const { afterNavigateCallbacks, invalidate } = vi.hoisted(() => ({
  afterNavigateCallbacks: [] as Array<AfterNavigateCallback>,
  invalidate: vi.fn(async (_resource: string) => undefined)
}));

vi.mock('$app/navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  afterNavigate: (callback: AfterNavigateCallback) => {
    afterNavigateCallbacks.push(callback);
  },
  invalidate
}));

/** The route params `page` answers, replaced whole by a case that moves the URL to another entity. */
const routeParams = $state<{ current: Record<string, string> }>({
  current: { entityType: 'candidate', entityId: '11111111-1111-4111-8111-111111111111' }
});

vi.mock('$app/state', async (importOriginal) => {
  const original = await importOriginal<{ page: Record<string, unknown> }>();
  return {
    ...original,
    page: {
      ...original.page,
      get params() {
        return routeParams.current;
      }
    }
  };
});

vi.mock('#lib/contexts/contestant/contestantContext.svelte.ts', () => ({ getContestantContext: () => context }));

/** The refresh the layout offers to the pages below it, captured as it is provided. */
const offered = vi.hoisted(() => ({ refresh: undefined as EntityRefresh | undefined }));
vi.mock('#lib/contestant/utils/entityRefresh.ts', () => ({
  setEntityRefresh: (refresh: EntityRefresh) => {
    offered.refresh = refresh;
  }
}));
vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

// `ContactSupport` reads the app context, which in the Contestant App is the contestant context's app half.
vi.mock('#lib/contexts/app/index.ts', async () => {
  const { getContestantContext } = await import('#lib/contexts/contestant/index.ts');
  const { asContestantAppContext } = await import('#lib/contexts/app/contestantAppContext.testUtils.ts');
  return { getAppContext: () => asContestantAppContext(getContestantContext()) };
});
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: { current: false } })
}));

// jsdom has no `window.matchMedia`, and `svelte/motion` reads it when the logout button's modal is imported. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const Layout = (await import('./+layout.svelte')).default;

const READ_FAILURE = '[data-testid="contestant-read-failure"]';
const BANNER = '[data-testid="contestant-act-as-banner"]';
const PAGE = '[data-testid="the-page"]';

const USER = { id: 'user-1' };
const USER_DATA = {
  entity: { type: 'candidate', id: '11111111-1111-4111-8111-111111111111' },
  nominations: []
};

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  afterNavigateCallbacks.length = 0;
  routeParams.current = { entityType: 'candidate', entityId: CANDIDATE_ID };
  box.set({ actAs: undefined });
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

/** The props the layout is mounted with, reactive so that a case can hand it new data as SvelteKit does. */
const props = $state<{ data: Record<string, unknown> }>({ data: {} });

/** Mount the layout over load data a case can replace through `props.data`, and return the element it was mounted into. */
function renderReactive(data: Record<string, unknown>): HTMLElement {
  props.data = data;
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<p data-testid="the-page">page</p>' }));
  const component = mount(Layout, {
    target,
    props: {
      get data() {
        return props.data;
      },
      children
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Mount the layout over the given load data and return the element it was mounted into. */
function render(data: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<p data-testid="the-page">page</p>' }));
  const component = mount(Layout, { target, props: { data, children } as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — a read that failed', () => {
  it.each([
    ['a load that answers a failed read', { user: USER, entityReadFailed: true }],
    [
      'a failed question read',
      { user: USER, questionData: new Error('questions unavailable'), contestantUserData: USER_DATA }
    ],
    [
      'user data without an entity',
      { user: USER, questionData: { categories: [], questions: [] }, contestantUserData: {} }
    ]
  ] as const)('shows the read-failure view in place of the page for %s, and applies nothing', (_, data) => {
    const target = render({ ...data });

    expect(target.querySelector(READ_FAILURE)).not.toBeNull();
    expect(target.querySelector(PAGE)).toBeNull();
    expect(setDataRoot).not.toHaveBeenCalled();
    expect(init).not.toHaveBeenCalled();
  });
});

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — usable data', () => {
  it('renders the page, not the view, and applies the data', () => {
    const target = render({
      user: USER,
      questionData: { categories: [], questions: [] },
      contestantUserData: USER_DATA
    });

    expect(target.querySelector(PAGE)).not.toBeNull();
    expect(target.querySelector(READ_FAILURE)).toBeNull();
    expect(setDataRoot).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledWith(USER_DATA, USER.id);
  });
});

const CANDIDATE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '44444444-4444-4444-8444-444444444444';

/** Usable load data of the candidate, built afresh on every call so that identical data never shares an object. */
function resolvedData(nominations: Array<Record<string, string>> = []): Record<string, unknown> {
  return {
    user: { ...USER },
    questionData: { categories: [], questions: [] },
    contestantUserData: {
      entity: { type: 'candidate', id: CANDIDATE_ID },
      nominations: nominations.map((n) => ({ ...n }))
    }
  };
}

/** A page of an entity, as a navigation's `from` or `to` names it. */
function entityPage(routeId: string, params: Record<string, string> = {}, entityId = CANDIDATE_ID): NavTarget {
  return { params: { entityType: 'candidate', entityId, ...params }, route: { id: routeId } };
}

const HOME_ROUTE = '/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]';
const NOMINATIONS_ROUTE = `${HOME_ROUTE}/nominations`;
const QUESTIONS_ROUTE = `${HOME_ROUTE}/(nominated)/questions`;
const QUESTION_ROUTE = `${QUESTIONS_ROUTE}/[questionId]`;
const PROFILE_ROUTE = `${HOME_ROUTE}/(nominated)/profile`;
const ELECTIONS_STEP_ROUTE = `${NOMINATIONS_ROUTE}/(edit)/elections`;
const CONSTITUENCIES_STEP_ROUTE = `${NOMINATIONS_ROUTE}/(edit)/constituencies`;

/** Call every captured `afterNavigate` callback with the navigation. */
function navigate(type: string, from: NavTarget | null, to: NavTarget | null): void {
  for (const callback of afterNavigateCallbacks) callback({ type, from, to });
}

/** Let a refresh started by a navigation settle: its `invalidate`, and the flush after it. */
async function settle(): Promise<void> {
  await invalidate.mock.results.at(-1)?.value?.catch(() => undefined);
  await tick();
  await tick();
}

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — a refresh on a move to another section of the entity', () => {
  it.each([
    ['from the home to the nominations view', 'link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE)],
    ['from the profile to the questions', 'goto', entityPage(PROFILE_ROUTE), entityPage(QUESTIONS_ROUTE)],
    [
      'from a question to an editor step',
      'link',
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' }),
      entityPage(ELECTIONS_STEP_ROUTE)
    ]
  ] as const)('invalidates the entity key on a navigation %s', async (_, type, from, to) => {
    renderReactive(resolvedData());
    navigate(type, from, to);
    await settle();

    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith('app:contestant-entity');
  });

  it.each([
    ['the entry into the application', 'enter', null, entityPage(HOME_ROUTE)],
    ['a Back through the browser history', 'popstate', entityPage(NOMINATIONS_ROUTE), entityPage(HOME_ROUTE)],
    ['a change of entity', 'link', entityPage(HOME_ROUTE), entityPage(HOME_ROUTE, {}, OTHER_ID)],
    [
      'a navigation out of the entity tree',
      'link',
      entityPage(HOME_ROUTE),
      { params: {}, route: { id: '/contestant/(protected)/settings' } }
    ],
    [
      'a navigation from one question to the next',
      'goto',
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' }),
      entityPage(QUESTION_ROUTE, { questionId: 'q-2' })
    ],
    [
      'a navigation from the question list to a question',
      'link',
      entityPage(QUESTIONS_ROUTE),
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' })
    ],
    [
      'a navigation to the same page with the same params',
      'link',
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' }),
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' })
    ],
    [
      'a navigation from one editor step to the next',
      'goto',
      entityPage(ELECTIONS_STEP_ROUTE),
      entityPage(CONSTITUENCIES_STEP_ROUTE)
    ],
    [
      'a navigation from the nominations view to an editor step',
      'link',
      entityPage(NOMINATIONS_ROUTE),
      entityPage(ELECTIONS_STEP_ROUTE)
    ]
  ] as const)('does not invalidate on %s', async (_, type, from, to) => {
    renderReactive(resolvedData());
    navigate(type, from, to);
    await settle();

    expect(invalidate).not.toHaveBeenCalled();
  });
});

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — only what changed is applied', () => {
  it('applies identical data once, and changed data again', () => {
    renderReactive(resolvedData());
    expect(setDataRoot).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledTimes(1);

    props.data = resolvedData();
    flushSync();
    expect(setDataRoot).toHaveBeenCalledTimes(1);
    expect(init).toHaveBeenCalledTimes(1);

    props.data = resolvedData([{ electionId: 'election-1', constituencyId: 'constituency-1' }]);
    flushSync();
    expect(init).toHaveBeenCalledTimes(2);
    expect(setDataRoot).toHaveBeenCalledTimes(1);

    props.data = { ...resolvedData(), questionData: { categories: [{ id: 'c-1' }], questions: [] } };
    flushSync();
    expect(setDataRoot).toHaveBeenCalledTimes(2);
    expect(init).toHaveBeenCalledTimes(3);
  });
});

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — a refresh that fails', () => {
  it('keeps the last good data when the refreshed load answers a failed read', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = { user: USER, entityReadFailed: true };
    });

    navigate('link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE));
    await settle();

    // The refresh ran and handed the layout the failed read.
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(props.data.entityReadFailed).toBe(true);
    expect(target.querySelector(PAGE)).not.toBeNull();
    expect(target.querySelector(READ_FAILURE)).toBeNull();
    expect(logError).toHaveBeenCalledTimes(1);
    expect(String(logError.mock.calls[0][0])).toContain('the last good data is kept');
  });

  it('keeps the last good data and logs the rejection when the refresh rejects', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = { user: USER, entityReadFailed: true };
      throw new Error('network down');
    });

    navigate('link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE));
    await settle();

    // The refresh ran and handed the layout the failed read.
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(props.data.entityReadFailed).toBe(true);
    expect(target.querySelector(PAGE)).not.toBeNull();
    expect(target.querySelector(READ_FAILURE)).toBeNull();
    expect(logError.mock.calls.some(([message]) => String(message).includes('network down'))).toBe(true);
  });

  it('logs a kept failure once, however often the failed data is handed over again', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = { user: USER, entityReadFailed: true };
      flushSync();
      props.data = { user: USER, entityReadFailed: true };
      flushSync();
    });

    navigate('link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE));
    await settle();

    expect(target.querySelector(PAGE)).not.toBeNull();
    expect(
      logError.mock.calls.filter(([message]) => String(message).includes('the last good data is kept'))
    ).toHaveLength(1);
  });

  it("does not keep one entity's data for another entity whose read fails while the refresh is in flight", async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      routeParams.current = { entityType: 'candidate', entityId: OTHER_ID };
      props.data = { user: USER, entityReadFailed: true };
    });

    navigate('link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE));
    await settle();

    expect(target.querySelector(READ_FAILURE)).not.toBeNull();
    expect(target.querySelector(PAGE)).toBeNull();
  });

  it('shows the read-failure view for a failed read that arrives after the refresh has settled', async () => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    navigate('link', entityPage(HOME_ROUTE), entityPage(NOMINATIONS_ROUTE));
    await settle();

    props.data = { user: USER, entityReadFailed: true };
    flushSync();

    expect(target.querySelector(READ_FAILURE)).not.toBeNull();
    expect(target.querySelector(PAGE)).toBeNull();
  });
});

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — the refresh offered to the pages', () => {
  it('invalidates the entity key, and settles once the refreshed data is applied', async () => {
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = resolvedData();
    });

    await offered.refresh!();

    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith('app:contestant-entity');
    expect(target.querySelector(PAGE)).not.toBeNull();
  });

  it('keeps the last good data when the refreshed load answers a failed read, and does not reject', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    const target = renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = { user: USER, entityReadFailed: true };
    });

    await offered.refresh!();
    flushSync();

    expect(target.querySelector(PAGE)).not.toBeNull();
    expect(target.querySelector(READ_FAILURE)).toBeNull();
    expect(String(logError.mock.calls[0]?.[0])).toContain('the last good data is kept');
  });

  it('stands in for the refresh of the next navigation into another section, and of that one alone', async () => {
    renderReactive(resolvedData());
    invalidate.mockImplementation(async () => {
      props.data = resolvedData();
    });

    await offered.refresh!();
    navigate('goto', entityPage(QUESTION_ROUTE, { questionId: 'q-1' }), entityPage(PROFILE_ROUTE));
    await settle();
    expect(invalidate, 'the navigation after the offered refresh should read nothing more').toHaveBeenCalledTimes(1);

    navigate('link', entityPage(PROFILE_ROUTE), entityPage(HOME_ROUTE));
    await settle();
    expect(invalidate, 'a later move to another section should refresh again').toHaveBeenCalledTimes(2);
  });

  it('stands in for the refresh of a navigation that completes while it is pending, such as the redirect of its load', async () => {
    renderReactive(resolvedData());
    let finish: (() => void) | undefined;
    invalidate.mockImplementationOnce(() => new Promise<undefined>((resolve) => (finish = () => resolve(undefined))));

    const pending = offered.refresh!();
    navigate('goto', entityPage(QUESTION_ROUTE, { questionId: 'q-1' }), entityPage(HOME_ROUTE));
    finish!();
    await pending;
    await tick();

    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('is cleared by a navigation within a section, so the next move to another section refreshes', async () => {
    renderReactive(resolvedData());

    await offered.refresh!();
    navigate(
      'goto',
      entityPage(QUESTION_ROUTE, { questionId: 'q-1' }),
      entityPage(QUESTION_ROUTE, { questionId: 'q-2' })
    );
    navigate('link', entityPage(QUESTION_ROUTE, { questionId: 'q-2' }), entityPage(PROFILE_ROUTE));
    await settle();

    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      'rejects',
      () => {
        invalidate.mockRejectedValueOnce(new Error('offline'));
      }
    ],
    [
      'keeps the last good data over a failed read',
      () => {
        invalidate.mockImplementationOnce(async () => {
          props.data = { user: USER, entityReadFailed: true };
        });
      }
    ]
  ] as const)('leaves the next move to another section its own refresh when it %s', async (_, arrange) => {
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    renderReactive(resolvedData());
    arrange();

    await offered.refresh!();
    props.data = resolvedData();
    flushSync();
    navigate('goto', entityPage(QUESTION_ROUTE, { questionId: 'q-1' }), entityPage(PROFILE_ROUTE));
    await settle();

    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('leaves the next move to another section its own refresh once the page forgets it', async () => {
    renderReactive(resolvedData());

    const refreshed = await offered.refresh!();
    refreshed.forget();
    navigate('link', entityPage(QUESTION_ROUTE, { questionId: 'q-1' }), entityPage(PROFILE_ROUTE));
    await settle();

    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('forgets nothing once a navigation has completed since the refresh, nor the mark of a later refresh', async () => {
    renderReactive(resolvedData());

    // A navigation completes while the refresh is pending, and the page then skips its own and forgets it.
    let finish: (() => void) | undefined;
    invalidate.mockImplementationOnce(() => new Promise<undefined>((resolve) => (finish = () => resolve(undefined))));
    const pending = offered.refresh!();
    navigate('link', entityPage(QUESTION_ROUTE, { questionId: 'q-1' }), entityPage(HOME_ROUTE));
    finish!();
    const first = await pending;
    await tick();
    expect(invalidate, 'the navigation that completed while pending should read nothing more').toHaveBeenCalledTimes(1);

    const second = await offered.refresh!();
    first.forget();
    navigate('goto', entityPage(HOME_ROUTE), entityPage(PROFILE_ROUTE));
    await settle();
    expect(invalidate, 'the later refresh should still stand in for the next move').toHaveBeenCalledTimes(2);

    second.forget();
    navigate('link', entityPage(PROFILE_ROUTE), entityPage(HOME_ROUTE));
    await settle();
    expect(invalidate, 'a forget after its navigation should change nothing').toHaveBeenCalledTimes(3);
  });

  it('logs a refresh that rejects, and does not reject', async () => {
    const logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    renderReactive(resolvedData());
    invalidate.mockRejectedValue(new Error('offline'));

    await expect(offered.refresh!()).resolves.toEqual({ forget: expect.any(Function) });

    expect(logError.mock.calls.some(([message]) => String(message).includes('offline'))).toBe(true);
  });
});

describe('routes/contestant/(protected)/[entityType]/[entityId]/+layout.svelte — an administrator acting as the entity', () => {
  const ACT_AS: ActAsState = { entityType: 'candidate', entityId: CANDIDATE_ID, contestantLock: 'locked' };

  it('renders the act-as banner above the page', () => {
    box.set({ actAs: ACT_AS });
    const target = render(resolvedData());

    const banner = target.querySelector(BANNER);
    const page = target.querySelector(PAGE);
    expect(banner).not.toBeNull();
    expect(page).not.toBeNull();
    expect(banner!.compareDocumentPosition(page!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders the act-as banner above the read-failure view', () => {
    box.set({ actAs: ACT_AS });
    const target = render({ user: USER, entityReadFailed: true });

    const banner = target.querySelector(BANNER);
    const view = target.querySelector(READ_FAILURE);
    expect(banner).not.toBeNull();
    expect(view).not.toBeNull();
    expect(banner!.compareDocumentPosition(view!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders no banner while no administrator acts as the entity', () => {
    const target = render(resolvedData());

    expect(target.querySelector(BANNER)).toBeNull();
    expect(target.querySelector(PAGE)).not.toBeNull();
  });
});
