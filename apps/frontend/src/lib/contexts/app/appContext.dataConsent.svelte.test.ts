import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// Which stored consent choice `AppContextProvider` writes and hands to the tracking service.
//
// Each app keeps its own choice: the voter app `dataCollection`, the Contestant App `contestantConsent`, the Admin App `adminConsent`. A choice made in one app never answers another's prompt nor covers its events, and a route outside the three apps has no choice to write. The user-preferences stub is LIVE and the page's route id is mutable, so a case can set the route, write a choice and read back which member holds it.
// ─────────────────────────────────────────────────────────────────────────────

type Choice = { consent: string; date: string };
type Prefs = {
  dataCollection?: Choice;
  contestantConsent?: Choice;
  adminConsent?: Choice;
  contestantDataConsent?: Choice;
};

const { stubs, prefsHolder, route, environment, trackingInputs } = vi.hoisted(() => {
  const prefsHolder: { value: Record<string, unknown> } = { value: {} };
  const route: { id: string | null } = { id: null };
  const environment = { browser: false };
  const trackingInputs: { routeId?: () => string | null | undefined } = {};
  return {
    prefsHolder,
    route,
    environment,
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
        startView: (_routeId: string | null, _params: unknown) => {},
        track: vi.fn((_name: string, _data?: unknown) => {}),
        submitAllEvents: () => {},
        resetAllEvents: vi.fn(() => {}),
        refreshView: vi.fn(() => {}),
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
      return {};
    },
    params: {},
    route,
    url: new URL('http://localhost/')
  }
}));

vi.mock('$app/environment', () => ({
  get browser() {
    return environment.browser;
  }
}));
vi.mock('../component', () => ({ getComponentContext: () => stubs.component }));
vi.mock('../data', () => ({ getDataContext: () => stubs.data }));
vi.mock('./tracking', () => ({
  trackingService: (inputs: { routeId?: () => string | null | undefined }) => {
    trackingInputs.routeId = inputs.routeId;
    return stubs.tracking;
  }
}));
vi.mock('./survey.svelte', () => ({ surveyLink: () => stubs.survey }));
vi.mock('./popup', () => ({ popupState: () => stubs.popup }));
vi.mock('./getRoute.svelte', () => ({ createGetRoute: () => stubs.getRoute }));
vi.mock('../utils/persistedState.svelte', () => ({
  localStorageState: () => stubs.userPreferences
}));

const { AppContextProvider } = await import('./appContext.svelte');

describe('AppContextProvider — the stored consent choice of each app', () => {
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    prefsHolder.value = {};
    route.id = null;
    environment.browser = false;
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.clearAllMocks();
  });

  function setup(): InstanceType<typeof AppContextProvider> {
    let instance!: InstanceType<typeof AppContextProvider>;
    cleanup = $effect.root(() => {
      instance = new AppContextProvider();
    });
    flushSync();
    return instance;
  }

  function prefs(): Prefs {
    return prefsHolder.value as Prefs;
  }

  it('on a Contestant App route writes contestantConsent only', () => {
    const ctx = setup();
    route.id = '/contestant/(protected)';
    ctx.setDataConsent('granted');
    expect(prefs()).toEqual({ contestantConsent: { consent: 'granted', date: expect.any(String) } });
  });

  it('on an Admin App route writes adminConsent only', () => {
    const ctx = setup();
    route.id = '/admin/(protected)';
    ctx.setDataConsent('granted');
    expect(prefs()).toEqual({ adminConsent: { consent: 'granted', date: expect.any(String) } });
  });

  it('on a voter app route writes dataCollection only and leaves the other choices untouched', () => {
    prefsHolder.value = {
      contestantConsent: { consent: 'granted', date: '2026-10-19' },
      adminConsent: { consent: 'denied', date: '2026-10-19' }
    };
    const ctx = setup();
    route.id = '/(voters)/privacy';
    ctx.setDataConsent('granted');
    expect(prefs().dataCollection?.consent).toBe('granted');
    expect(prefs().contestantConsent?.consent).toBe('granted');
    expect(prefs().adminConsent?.consent).toBe('denied');
  });

  it('with an app given, writes that app choice whatever the current route', () => {
    const ctx = setup();
    route.id = '/(voters)/(located)/results';
    ctx.setDataConsent('granted', 'admin');
    expect(prefs()).toEqual({ adminConsent: { consent: 'granted', date: expect.any(String) } });
  });

  it('outside the three apps writes nothing, and still refreshes the view', () => {
    const ctx = setup();
    route.id = '/auth/confirm';
    ctx.setDataConsent('granted');
    expect(prefs()).toEqual({});
    route.id = null;
    ctx.setDataConsent('denied');
    expect(prefs()).toEqual({});
    expect(stubs.tracking.refreshView).toHaveBeenCalledTimes(2);
  });

  it('drops a choice stored under the old opt-out key at construction, and never reads it as consent', () => {
    environment.browser = true;
    prefsHolder.value = {
      dataCollection: { consent: 'granted', date: '2026-10-19' },
      contestantDataConsent: { consent: 'granted', date: '2026-10-19' }
    };
    setup();
    expect(prefs()).not.toHaveProperty('contestantDataConsent');
    expect(prefs().contestantConsent).toBeUndefined();
  });

  it('keeps a stored voter grant', () => {
    environment.browser = true;
    prefsHolder.value = { dataCollection: { consent: 'granted', date: '2026-10-19' } };
    setup();
    expect(prefs()).toEqual({ dataCollection: { consent: 'granted', date: '2026-10-19' } });
  });

  it('empties the event buffer on every change and tracks a grant', () => {
    const ctx = setup();
    route.id = '/contestant/privacy';
    ctx.setDataConsent('granted');
    expect(stubs.tracking.resetAllEvents).toHaveBeenCalledTimes(1);
    expect(stubs.tracking.refreshView).toHaveBeenCalledTimes(1);
    expect(stubs.tracking.track).toHaveBeenCalledWith('dataConsent_granted');
    // The grant is tracked after the refresh, so it rides the first batch of the view the refresh started.
    expect(stubs.tracking.refreshView.mock.invocationCallOrder[0]).toBeLessThan(
      stubs.tracking.track.mock.invocationCallOrder[0]
    );
  });

  it('hands the tracking service the current route id, read at each call', () => {
    setup();
    expect(trackingInputs.routeId).toBeTypeOf('function');
    route.id = '/contestant/privacy';
    expect(trackingInputs.routeId?.()).toBe('/contestant/privacy');
    route.id = '/(voters)/questions';
    expect(trackingInputs.routeId?.()).toBe('/(voters)/questions');
  });
});
