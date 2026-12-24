import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// Whether `AppContextProvider` tells the tracking service that an administrator is acting as an entity.
//
// The tracking service records nothing and forwards no client error while its `actingAs` input answers true; that input must read the page's `actAs` data, so an act-as visit is never counted as the entity's user's. The tracking service is stubbed and the page data is mutable, so a case reads the input the provider handed over.
// ─────────────────────────────────────────────────────────────────────────────

const { stubs, prefsHolder, pageData, trackingInputs } = vi.hoisted(() => {
  const prefsHolder: { value: { dataCollection?: unknown; contestantDataConsent?: unknown } } = { value: {} };
  const pageData: { actAs?: unknown } = {};
  const trackingInputs: { actingAs?: () => boolean } = {};
  return {
    prefsHolder,
    pageData,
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
    route: { id: '/contestant/(protected)' },
    url: new URL('http://localhost/')
  }
}));

vi.mock('$app/env', () => ({ browser: false }));
vi.mock('../component', () => ({ getComponentContext: () => stubs.component }));
vi.mock('../data', () => ({ getDataContext: () => stubs.data }));
vi.mock('./tracking', () => ({
  trackingService: (inputs: { actingAs?: () => boolean }) => {
    trackingInputs.actingAs = inputs.actingAs;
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

describe('AppContextProvider — the act-as input of the tracking service', () => {
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    prefsHolder.value = {};
    delete pageData.actAs;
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
});
