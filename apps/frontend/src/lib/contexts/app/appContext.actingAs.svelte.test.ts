import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTE } from '#lib/routes/route.ts';

// ─────────────────────────────────────────────────────────────────────────────
// What `AppContextProvider` tells the tracking service of the visit: whether an administrator is acting as an entity, and whose use of the apps it is.
//
// The tracking service records nothing and forwards no client error while its `actingAs` input answers true; that input must read the page's `actAs` data, so an act-as visit is never counted as the entity's user's. The tracking service is stubbed and the page data is mutable, so a case reads the inputs the provider handed over.
//
// Whose use it is follows the page: the Admin App's is `admin`, that of an app the public cannot open is `preview`, and everything else is `public`, a grant holder's visit to an open app included.
// ─────────────────────────────────────────────────────────────────────────────

const { stubs, prefsHolder, pageData, pageRoute, trackingInputs } = vi.hoisted(() => {
  const prefsHolder: { value: { dataCollection?: unknown; contestantDataConsent?: unknown } } = { value: {} };
  const pageData: { actAs?: unknown; appPreview?: unknown; appSettingsData?: unknown } = {};
  const pageRoute: { id: string | null } = { id: '/contestant/(protected)' };
  const trackingInputs: { actingAs?: () => boolean; usage?: () => string } = {};
  return {
    prefsHolder,
    pageData,
    pageRoute,
    trackingInputs,
    stubs: {
      component: {
        t: (key: string) => key,
        translate: (key: string) => key,
        locale: 'en',
        locales: ['en'],
        darkMode: false
      },
      data: {
        get dataRoot(): unknown {
          return undefined;
        },
        setDataRoot: (_v: unknown) => {}
      },
      tracking: {
        startPageview: (_routeId: string | null, _params: unknown) => {},
        track: vi.fn((_name: string, _data?: unknown) => {}),
        submitAllEvents: () => {},
        resetAllEvents: vi.fn(() => {}),
        setPageVisible: (_visible: boolean) => {},
        gate: { current: {} },
        visitId: { current: undefined as string | undefined }
      },
      survey: { current: undefined as string | undefined },
      popup: { current: undefined, push: (_item: unknown) => {}, shift: () => {} },
      getRoute: { current: (() => '/') as unknown },
      userPreferences: {
        get current() {
          return prefsHolder.value;
        },
        set(v: typeof prefsHolder.value) {
          prefsHolder.value = v;
        },
        update(fn: (d: typeof prefsHolder.value) => typeof prefsHolder.value) {
          prefsHolder.value = fn(prefsHolder.value);
        }
      }
    }
  };
});

vi.mock('$app/state', () => ({
  page: {
    get data() {
      return pageData;
    },
    params: {},
    get route() {
      return pageRoute;
    },
    url: new URL('http://localhost/')
  }
}));

vi.mock('$app/env', () => ({ browser: false }));
vi.mock('../component', () => ({ getComponentContext: () => stubs.component }));
vi.mock('../data', () => ({ getDataContext: () => stubs.data }));
vi.mock('./tracking', () => ({
  trackingService: (inputs: { actingAs?: () => boolean; usage?: () => string }) => {
    Object.assign(trackingInputs, { actingAs: inputs.actingAs, usage: inputs.usage });
    return stubs.tracking;
  }
}));
vi.mock('./survey.svelte', () => ({ surveyLink: () => stubs.survey }));
vi.mock('./popup', () => ({ popupState: () => stubs.popup }));
vi.mock('./getRoute.svelte', () => ({ createGetRoute: () => stubs.getRoute }));
vi.mock('../utils/persistedState.svelte', () => ({
  localStorageState: () => stubs.userPreferences,
  // The research session's handles: nothing kept.
  sessionStorageState: () => ({ current: null, set: () => {}, update: () => {} })
}));

const { AppContextProvider } = await import('./appContext.svelte');

/** The preview facts of a grant holder and of a visitor with a preview link, while the Voter App is closed. */
const GRANT = { by: 'grant', voterAppOpenWithoutPreview: false, adminHref: '/admin' };
const LINK = { by: 'link', voterAppOpenWithoutPreview: false };

describe('AppContextProvider — what the tracking service is told of the visit', () => {
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    prefsHolder.value = {};
    delete pageData.actAs;
    delete pageData.appPreview;
    delete pageData.appSettingsData;
    pageRoute.id = '/contestant/(protected)';
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.clearAllMocks();
  });

  function setup(): void {
    cleanup = $effect.root(() => {
      new AppContextProvider();
    });
    flushSync();
  }

  it('answers true while the page data holds an act-as entity and false once it is gone, read at each call', () => {
    setup();
    expect(trackingInputs.actingAs).toBeTypeOf('function');
    pageData.actAs = { entityType: 'candidate', entityId: 'candidate-1', contestantLock: 'open' };
    expect(trackingInputs.actingAs?.()).toBe(true);
    delete pageData.actAs;
    expect(trackingInputs.actingAs?.()).toBe(false);
  });

  it.each([
    ['a voter', ROUTE.Home, undefined, 'public'],
    ['a contestant', ROUTE.ContestantAppHome, undefined, 'public'],
    ['a grant holder in the closed Voter App', ROUTE.Home, GRANT, 'preview'],
    ['a visitor with a preview link in the closed Voter App', ROUTE.Home, LINK, 'preview'],
    ['a grant holder in the open Voter App', ROUTE.Home, { ...GRANT, voterAppOpenWithoutPreview: true }, 'public'],
    ['a grant holder in the closed Contestant App', ROUTE.ContestantAppHelp, GRANT, 'preview'],
    ['a visitor with a preview link at the closed Contestant App', ROUTE.ContestantAppHelp, LINK, 'public'],
    ['an administrator in the Admin App', ROUTE.AdminAppHome, GRANT, 'admin']
  ])('gives the usage of %s', (_, routeId, appPreview, usage) => {
    pageData.appSettingsData = { access: { contestantApp: false } };
    setup();
    pageRoute.id = routeId;
    pageData.appPreview = appPreview;
    expect(trackingInputs.usage?.()).toBe(usage);
  });
});
