/**
 * Which view the root layout starts after a navigation, and what its flushes send: the real layout, mounted against fake contexts that carry the real tracking service, with the relay's network call stubbed.
 *
 * The layout starts a view in `afterNavigate` and flushes it in `onNavigate` and when the page becomes hidden. The cases hand the layout's `afterNavigate` callbacks the navigation SvelteKit hands them:
 *
 * - **The enter navigation**, the one a document's hydration makes, handed with only `to.url` set: `to.route.id` is `null` and `to.params` is `undefined`, so the cases show that the layout takes the view from `page` from `$app/state`, which is already the page's own, and never from `to`.
 * - **A client navigation**, whose `to` carries the route id and the parameters of the page it lands on.
 *
 * What this file holds:
 *
 * 1. The page a document opens on starts a view, so its pageview goes out at the first hidden flush, together with an event buffered on it.
 * 2. The pageview of that first page goes out at the flush of the client navigation that leaves it.
 * 3. A client navigation starts the view of the page it lands on, with the parameters the pageview list allows.
 * 4. A navigation that changes only the search parameters stays in the view it is in, whose pageview the first one sends.
 *
 * It also holds that a navigation from a page with no project into a project is made a full load in the page's locale, and no other navigation is.
 *
 * It also holds that a project open to voters with no elections shows the error screen everywhere but in the Admin App, where they are added, in the Contestant App and on the confirm page of mailed links.
 *
 * It also holds that maintenance closes every page but those of the Admin App, where it is ended, the confirm page and the sign-in page an administrator uses on the project's own host, and that a visitor whose preview opens the page's app passes it and sees the Preview button: a grant opens both apps, a preview link the Voter App alone.
 *
 * It also holds that the error screen, shown in place of the page when the app's data could not be read, offers the support form.
 */
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELAY_PATH } from '#lib/analytics/constants.ts';
import { ROUTE } from '#lib/routes/route.ts';
import type { Mock } from 'vitest';
import type { AnalyticsProjection } from '#lib/analytics/modes.ts';
import type { UserPreferences } from '#lib/contexts/app/userPreferences.type.ts';
import type { AfterNavigate, OnNavigate } from '$app/navigation';

const { afterNavigateCallbacks, onNavigateCallbacks, page, appContextHolder, replaceByFullLoad } = vi.hoisted(() => ({
  /** Stands in for the full load the layout makes in `onNavigate`. */
  replaceByFullLoad: vi.fn((_address: string) => new Promise<void>(() => undefined)),
  /** The callbacks the layout registers with `afterNavigate`, in registration order. */
  afterNavigateCallbacks: [] as Array<(navigation: AfterNavigate) => void>,
  /** The callbacks the layout registers with `onNavigate`, in registration order. */
  onNavigateCallbacks: [] as Array<(navigation: OnNavigate) => unknown>,
  /** The page state the layout reads from `$app/state`. A case sets its route before it navigates. */
  page: {
    route: { id: null as string | null },
    params: {} as Record<string, string>,
    url: new URL('http://localhost/'),
    data: {} as Record<string, unknown>
  },
  /** The fake app context the layout gets from `initAppContext`; each case puts a new one here before mounting. */
  appContextHolder: { current: undefined as unknown }
}));

vi.mock('$app/navigation', () => ({
  afterNavigate: (callback: (navigation: AfterNavigate) => void) => {
    afterNavigateCallbacks.push(callback);
  },
  beforeNavigate: () => undefined,
  onNavigate: (callback: (navigation: OnNavigate) => unknown) => {
    onNavigateCallbacks.push(callback);
  }
}));
vi.mock('$app/state', () => ({ page, updated: { current: false } }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  initAppContext: () => appContextHolder.current,
  getAppContext: () => appContextHolder.current
}));
vi.mock('#lib/contexts/auth/index.ts', () => ({ initAuthContext: () => ({}) }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  initComponentContext: () => ({}),
  getComponentContext: () => ({ t: (key: string) => key })
}));
vi.mock('#lib/contexts/data/index.ts', () => ({ initDataContext: () => ({}) }));
vi.mock('#lib/contexts/i18n/index.ts', () => ({ initI18nContext: () => ({ locale: 'en' }) }));
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', () => ({ replaceByFullLoad }));
vi.mock('#lib/contexts/layout/index.ts', () => ({ initLayoutContext: () => ({ routeTitle: { current: '' } }) }));

// The components the layout renders around its page, none of which these cases look at. Each stand-in renders nothing.
vi.mock('#layouts/main/index.ts', () => ({ MaintenancePage: () => undefined }));
vi.mock('#lib/components/errorMessage/index.ts', () => ({ ErrorMessage: () => undefined }));
vi.mock('#lib/components/loading/index.ts', () => ({ Loading: () => undefined }));
vi.mock('#lib/dynamic-components/feedback/modal/index.ts', () => ({ FeedbackModal: () => undefined }));
vi.mock('#lib/dynamic-components/support/index.ts', () => ({ SupportModal: () => undefined }));
vi.mock('#lib/utils/focusNavigationTarget.ts', () => ({ focusNavigationTarget: () => () => undefined }));

const { trackingService } = await import('#lib/contexts/app/tracking/index.ts');
const RootLayout = (await import('./+layout.svelte')).default;

/** The loader data of a project with no elections, which the layout accepts because the fake settings close the voter app. */
const LAYOUT_DATA = { appSettingsData: {}, appCustomizationData: {}, electionData: [], constituencyData: [] };

/** An active deployment in the default modes. */
const PROJECTION: AnalyticsProjection = {
  active: true,
  consentMode: 'gated',
  visitIdMode: 'memory',
  researchPriorConsent: false
};

/** A visitor who has granted consent, so the buffered events travel with the pageview. */
const PREFERENCES = { dataCollection: { consent: 'granted', date: '2026-10-19' } } as UserPreferences;

type SentBody = {
  routeId: string;
  locale: string;
  events: Array<{ name: string; attributes: Record<string, unknown> }>;
};

/** The part of `fetch` the relay transport calls. */
type RelayFetch = (input: string, init?: RequestInit) => Promise<undefined>;

let fetchSpy: Mock<RelayFetch>;
let service: ReturnType<typeof trackingService>;
let openSupportModal: Mock<(input?: unknown) => void>;
let teardown: (() => void) | undefined;

/** The order in which the layout's `afterNavigate` hook applied the research parameters and started the view. */
let hookCalls: Array<string> = [];

/** The bodies of the requests made to the relay, in order. */
function relayBodies(): Array<SentBody> {
  return fetchSpy.mock.calls
    .filter(([input]) => input === RELAY_PATH)
    .map(([, init]) => JSON.parse(String(init?.body)) as SentBody);
}

/** The event names of each request made to the relay, one list per request. */
function namesPerBody(): Array<Array<string>> {
  return relayBodies().map((body) => body.events.map((event) => event.name));
}

/** Point the page state at a route, as SvelteKit does before it calls the `afterNavigate` callbacks. */
function setPage(routeId: string, params: Record<string, string>, url: string): void {
  page.route = { id: routeId };
  page.params = params;
  page.url = new URL(url, 'http://localhost');
}

/** Call the layout's `afterNavigate` callbacks with the enter navigation of a document, carrying the page's url and no route id or parameters. */
function enter(): void {
  const navigation = {
    from: null,
    to: { params: undefined, route: { id: null }, url: page.url, scroll: { x: 0, y: 0 } },
    willUnload: false,
    type: 'enter',
    complete: Promise.resolve()
  } as unknown as AfterNavigate;
  for (const callback of afterNavigateCallbacks) callback(navigation);
}

/** Make a client navigation to `routeId`: the `onNavigate` callbacks, the new page state, then the `afterNavigate` callbacks, in SvelteKit's order. */
function navigate(routeId: string, params: Record<string, string>, url: string): void {
  const from = { params: page.params, route: { id: page.route.id }, url: page.url };
  const to = { params, route: { id: routeId }, url: new URL(url, 'http://localhost') };
  const onNavigation = {
    from,
    to,
    willUnload: false,
    type: 'link',
    complete: Promise.resolve()
  } as unknown as OnNavigate;
  for (const callback of onNavigateCallbacks) callback(onNavigation);
  setPage(routeId, params, url);
  const afterNavigation = { ...onNavigation, to: { ...to, scroll: { x: 0, y: 0 } } } as unknown as AfterNavigate;
  for (const callback of afterNavigateCallbacks) callback(afterNavigation);
}

/** Reach the hidden flush point, as the E2E specs do: report the document hidden, dispatch `visibilitychange`, then show the real value again. */
function hide(): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  Reflect.deleteProperty(document, 'visibilityState');
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  hookCalls = [];
  afterNavigateCallbacks.length = 0;
  onNavigateCallbacks.length = 0;
  replaceByFullLoad.mockClear();
  page.data = {};
  fetchSpy = vi.fn<RelayFetch>(() => Promise.resolve(undefined));
  vi.stubGlobal('fetch', fetchSpy);

  service = trackingService({
    appSettings: { current: { analytics: { trackEvents: true } } as unknown as AppSettings },
    userPreferences: { current: PREFERENCES },
    projection: { current: PROJECTION },
    locale: () => 'en',
    usage: () => 'public'
  });
  openSupportModal = vi.fn();
  appContextHolder.current = {
    appType: { current: 'voter' },
    getRoute: { current: (route: string) => `/route/${route}` },
    openSupportModal: { current: openSupportModal },
    appSettings: { projectClosed: true, access: {}, header: { background: 'base-300' } },
    appCustomization: { current: {} },
    t: (key: string) => key,
    setDataRoot: () => undefined,
    openFeedbackModal: { set: () => undefined },
    popupQueue: { current: undefined, shift: () => undefined },
    startPageview: (...args: Parameters<typeof service.startPageview>) => {
      hookCalls.push('startPageview');
      service.startPageview(...args);
    },
    applyResearchParams: (url: URL) => {
      hookCalls.push(`applyResearchParams ${url.pathname}${url.search}`);
    },
    track: service.track,
    submitAllEvents: service.submitAllEvents,
    resetAllEvents: service.resetAllEvents,
    setPageVisible: service.setPageVisible,
    analyticsPolicy: service.analyticsPolicy
  };

  teardown = mountLayout(LAYOUT_DATA).teardown;
});

/** Mount the layout with the given loader data around a page. */
function mountLayout(data: Record<string, unknown>): { target: HTMLElement; teardown: () => void } {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<div data-testid="page"></div>' }));
  const component = mount(RootLayout, { target, props: { data: data as never, children } });
  flushSync();
  return {
    target,
    teardown: () => {
      void unmount(component);
      target.remove();
    }
  };
}

afterEach(() => {
  teardown?.();
  teardown = undefined;
  vi.unstubAllGlobals();
});

describe('the root layout starts a view after every navigation', () => {
  it('starts the view of the page a document opens on, so its first hidden flush sends its pageview and the events buffered on it', () => {
    setPage(ROUTE.Home, {}, '/en/');
    enter();
    service.track('menu_open');

    hide();

    expect(namesPerBody(), 'one request, with the front page pageview and the event').toStrictEqual([
      ['pageview', 'menu_open']
    ]);
    expect(relayBodies()[0].routeId).toBe(ROUTE.Home);
  });

  it('sends the pageview of the page a document opens on at the flush of the navigation that leaves it', () => {
    setPage(ROUTE.Home, {}, '/en/');
    enter();

    navigate(ROUTE.Intro, {}, '/en/intro');

    expect(
      relayBodies().map((body) => body.routeId),
      'the front page pageview, sent as the intro opens'
    ).toStrictEqual([ROUTE.Home]);
    expect(namesPerBody()).toStrictEqual([['pageview']]);
  });

  it('starts the view of the page a client navigation lands on, with the parameters the pageview list allows', () => {
    setPage(ROUTE.Home, {}, '/en/');
    enter();
    navigate(ROUTE.Question, { questionId: 'question-1' }, '/en/questions/question-1');
    fetchSpy.mockClear();

    hide();

    const [body] = relayBodies();
    expect(body?.routeId).toBe(ROUTE.Question);
    expect(body?.events[0]).toMatchObject({ name: 'pageview', attributes: { params: { questionId: 'question-1' } } });
  });

  it('stays in the view when only the search parameters change, and sends its pageview once', () => {
    setPage(ROUTE.AdminAppQuestions, {}, '/admin/questions');
    enter();

    navigate(ROUTE.AdminAppQuestions, {}, '/admin/questions?q=ta');
    navigate(ROUTE.AdminAppQuestions, {}, '/admin/questions?q=tax');
    service.track('menu_open');
    hide();

    expect(namesPerBody(), 'the pageview at the first search, then the event of the same view').toStrictEqual([
      ['pageview'],
      ['menu_open']
    ]);
    expect(relayBodies().map((body) => body.routeId)).toStrictEqual([ROUTE.AdminAppQuestions, ROUTE.AdminAppQuestions]);
  });

  it('starts a new view on the page opened after a search', () => {
    setPage(ROUTE.AdminAppQuestions, {}, '/admin/questions');
    enter();
    navigate(ROUTE.AdminAppQuestions, {}, '/admin/questions?q=tax');
    navigate(ROUTE.Home, {}, '/');
    hide();

    expect(relayBodies().map((body) => body.routeId)).toStrictEqual([ROUTE.AdminAppQuestions, ROUTE.Home]);
  });
});

describe('the root layout applies the research parameters after every navigation', () => {
  it('applies the page URL before starting the view, on enter and on a client navigation', () => {
    setPage(ROUTE.Home, {}, '/en/?testCondition=B&trackingId=r_1');
    enter();
    navigate(ROUTE.Intro, {}, '/en/intro');

    expect(hookCalls).toStrictEqual([
      'applyResearchParams /en/?testCondition=B&trackingId=r_1',
      'startPageview',
      'applyResearchParams /en/intro',
      'startPageview'
    ]);
  });
});

describe('a navigation from a page with no project', () => {
  const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
  const SUPPORT = `/admin/${PROJECT_ID}/support?ticket=1`;

  /** Mount the layout with the given project in its data, on the forgot-password page. */
  function mountWithProject(projectId: string | null): void {
    teardown?.();
    onNavigateCallbacks.length = 0;
    teardown = mountLayout({ ...LAYOUT_DATA, projectId }).teardown;
    setPage('/admin/forgot-password', {}, '/admin/forgot-password');
  }

  it('into a project is a full load of the target in the locale of the page', () => {
    mountWithProject(null);
    navigate(ROUTE.AdminAppSupport, { project: PROJECT_ID }, SUPPORT);
    expect(replaceByFullLoad).toHaveBeenCalledExactlyOnceWith(`/en${SUPPORT}`);
  });

  it('to another page with no project stays a client-side navigation', () => {
    mountWithProject(null);
    navigate('/admin/login', {}, '/admin/login');
    expect(replaceByFullLoad).not.toHaveBeenCalled();
  });

  it('is told by the data of the page being left: one from a page with a project stays a client-side navigation', () => {
    mountWithProject(PROJECT_ID);
    navigate(ROUTE.AdminAppSupport, { project: PROJECT_ID }, SUPPORT);
    expect(replaceByFullLoad).not.toHaveBeenCalled();
  });
});

describe('the error screen', () => {
  it('takes the place of the page and offers a button that opens the support form with the read failure', () => {
    teardown?.();
    const mounted = mountLayout({ ...LAYOUT_DATA, appSettingsData: new Error('down') });
    teardown = mounted.teardown;

    expect(mounted.target.querySelector('[data-testid="page"]')).toBeNull();
    const support = mounted.target.querySelector<HTMLElement>('[data-testid="contestant-contact-support"]');
    expect(support?.tagName).toBe('BUTTON');
    support!.click();
    expect(openSupportModal).toHaveBeenCalledExactlyOnceWith({ failure: 'read-failure', entity: undefined });
  });

  it.each([
    [ROUTE.AdminAppElections, true],
    [ROUTE.AdminAppLogin, true],
    [ROUTE.AuthConfirm, true],
    [ROUTE.ContestantAppHome, true],
    [ROUTE.ContestantAppRegister, true],
    [ROUTE.Home, false]
  ])('on %s, a project open to voters with no elections shows the page: %s', (routeId, shown) => {
    teardown?.();
    (appContextHolder.current as { appSettings: object }).appSettings = {
      access: {},
      header: { background: 'base-300' }
    };
    setPage(routeId, {}, '/');
    const mounted = mountLayout({ ...LAYOUT_DATA, projectId: '11111111-1111-4111-8111-111111111111' });
    teardown = mounted.teardown;
    expect(mounted.target.querySelector('[data-testid="page"]') !== null).toBe(shown);
  });
});

describe('maintenance', () => {
  /**
   * Mount the layout of a project under maintenance in place of the mounted one.
   * @param data - The loader data beside the project's.
   * @returns The element the layout is mounted in.
   */
  function mountUnderMaintenance(data: Record<string, unknown> = {}): HTMLElement {
    teardown?.();
    (appContextHolder.current as { appSettings: object }).appSettings = {
      projectClosed: true,
      access: { underMaintenance: true },
      header: { background: 'base-300' }
    };
    const mounted = mountLayout({ ...LAYOUT_DATA, ...data });
    teardown = mounted.teardown;
    return mounted.target;
  }

  it.each([
    [ROUTE.AdminAppSettings, true],
    [ROUTE.AdminAppLogin, true],
    [ROUTE.AuthConfirm, true],
    [ROUTE.Home, false],
    [ROUTE.ContestantAppHome, false]
  ])('on %s, a project under maintenance shows the page: %s', (routeId, shown) => {
    setPage(routeId, {}, '/');
    const target = mountUnderMaintenance();
    expect(target.querySelector('[data-testid="page"]') !== null).toBe(shown);
  });

  it('shows the page and the Preview button to a visitor with a preview', () => {
    setPage(ROUTE.Home, {}, '/');
    const target = mountUnderMaintenance({ appPreview: { by: 'link', voterAppOpenWithoutPreview: true } });
    expect(target.querySelector('[data-testid="page"]')).not.toBeNull();
    expect(target.querySelector('[data-testid="preview"]')).not.toBeNull();
  });

  it.each([
    ['a holder of a grant', { by: 'grant', voterAppOpenWithoutPreview: true, adminHref: '/admin' }, true],
    ['a visitor with a preview link', { by: 'link', voterAppOpenWithoutPreview: true }, false]
  ])('on a page of the Contestant App, lets %s in: %s', (_, appPreview, shown) => {
    setPage(ROUTE.ContestantAppHelp, {}, '/contestant/help');
    const target = mountUnderMaintenance({ appPreview });
    expect(target.querySelector('[data-testid="page"]') !== null).toBe(shown);
    expect(target.querySelector('[data-testid="preview"]') !== null).toBe(shown);
  });

  it('shows neither the page nor the Preview button to a visitor with no preview', () => {
    setPage(ROUTE.Home, {}, '/');
    const target = mountUnderMaintenance({ appPreview: null });
    expect(target.querySelector('[data-testid="page"]')).toBeNull();
    expect(target.querySelector('[data-testid="preview"]')).toBeNull();
  });

  it('shows the sign-in page an administrator uses on the project\u2019s own host', () => {
    setPage(ROUTE.ContestantAppLogin, {}, '/contestant/login?redirectTo=preview');
    page.data = { adminsSignInHere: true };
    const target = mountUnderMaintenance();
    expect(target.querySelector('[data-testid="page"]')).not.toBeNull();
  });
});
