import { dynamicSettings } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// How `AppContextProvider` applies a test condition: from the URL alone in the settings initializer, so the server render and the hydrating client agree, and from the tab's research session once `applyResearchParams` runs after hydration.
//
// The provider is constructed headlessly with the stubs of `appContext.settingsRemerge.svelte.test.ts`, except that the persisted handles are the real ones over jsdom's storage, `browser` is true so they read and write it, and the page URL can be set per case.

const VARIANT_ANSWERS = 2;
const CONDITIONS = { B: { matching: { minimumAnswers: VARIANT_ANSWERS } }, C: { matching: { minimumAnswers: 3 } } };

let appSettingsData = $state.raw<unknown>(undefined);
let navigations = $state.raw(0);
let url = new URL('http://localhost/');

const { route, stubs, trackingLog } = vi.hoisted(() => {
  const route: { id: string | null } = { id: null };
  const trackingLog: { input: { testCondition?: () => string | undefined } | undefined } = { input: undefined };
  return {
    route,
    trackingLog,
    stubs: {
      component: {
        t: (key: string) => key,
        translate: (key: string) => key,
        locale: 'en',
        locales: ['en', 'fi'],
        darkMode: false
      },
      data: {
        get dataRoot(): unknown {
          return {};
        },
        setDataRoot: (_v: unknown) => {}
      },
      tracking: {
        startPageview: () => {},
        track: () => {},
        submitAllEvents: () => {},
        resetAllEvents: () => {},
        setPageVisible: () => {},
        analyticsPolicy: { current: undefined },
        visitId: { current: undefined as string | undefined }
      },
      survey: { current: undefined as string | undefined },
      popup: { current: undefined, push: (_item: unknown) => {}, shift: () => {} },
      getRoute: { current: (() => '/') as unknown }
    }
  };
});

vi.mock('$app/state', () => ({
  page: {
    get data() {
      return { appSettingsData, navigations };
    },
    params: {},
    route,
    get url() {
      return url;
    }
  }
}));

vi.mock('$app/env', () => ({ browser: true }));
vi.mock('../component', () => ({ getComponentContext: () => stubs.component }));
vi.mock('../data', () => ({ getDataContext: () => stubs.data }));
vi.mock('./tracking', () => ({
  trackingService: (input: { testCondition?: () => string | undefined }) => {
    trackingLog.input = input;
    return stubs.tracking;
  }
}));
vi.mock('./survey.svelte', () => ({ surveyLink: () => stubs.survey }));
vi.mock('./popup', () => ({ popupState: () => stubs.popup }));
vi.mock('./getRoute.svelte', () => ({ createGetRoute: () => stubs.getRoute }));

const { AppContextProvider } = await import('./appContext.svelte');

describe('AppContextProvider — test conditions and the research session', () => {
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    appSettingsData = { testConditions: CONDITIONS };
    url = new URL('http://localhost/');
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    appSettingsData = undefined;
    navigations = 0;
    route.id = null;
    trackingLog.input = undefined;
    sessionStorage.clear();
    localStorage.clear();
  });

  function setup(): InstanceType<typeof AppContextProvider> {
    let instance!: InstanceType<typeof AppContextProvider>;
    cleanup = $effect.root(() => {
      instance = new AppContextProvider();
    });
    flushSync();
    return instance;
  }

  function load(payload: unknown): void {
    appSettingsData = payload;
    navigations += 1;
    flushSync();
  }

  it('applies the variant the URL names at construction, before any session read', () => {
    url = new URL('http://localhost/?testCondition=B');
    const instance = setup();
    expect(instance.appSettings.matching.minimumAnswers).toBe(VARIANT_ANSWERS);
    expect(instance.research.testCondition).toBe('B');
    expect(trackingLog.input?.testCondition?.()).toBe('B');
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps the base settings at construction for a name the deployment does not define', () => {
    url = new URL('http://localhost/?testCondition=X');
    const instance = setup();
    expect(instance.appSettings.matching.minimumAnswers).toBe(dynamicSettings.matching.minimumAnswers);
    expect(instance.research.testCondition).toBeUndefined();
  });

  it('applies and keeps the parameters a URL carries', () => {
    const instance = setup();
    expect(instance.research.holdsTrackingId).toBe(false);
    instance.applyResearchParams(new URL('http://localhost/?testCondition=B&trackingId=r_1'));
    flushSync();
    expect(instance.appSettings.matching.minimumAnswers).toBe(VARIANT_ANSWERS);
    expect(instance.research.testCondition).toBe('B');
    expect(instance.research.holdsTrackingId).toBe(true);
    expect(trackingLog.input?.testCondition?.()).toBe('B');
    expect(sessionStorage.getItem('appContext-testCondition')).toContain('B');
    expect(sessionStorage.getItem('appContext-trackingId')).toContain('r_1');
  });

  it('applies the kept condition after a reload without the parameter', () => {
    const first = setup();
    first.applyResearchParams(new URL('http://localhost/?testCondition=B'));
    cleanup?.();
    const instance = setup();
    expect(instance.appSettings.matching.minimumAnswers).toBe(dynamicSettings.matching.minimumAnswers);
    instance.applyResearchParams(new URL('http://localhost/'));
    flushSync();
    expect(instance.appSettings.matching.minimumAnswers).toBe(VARIANT_ANSWERS);
    expect(instance.research.testCondition).toBe('B');
  });

  it('records on a voter choice whether the tab held a tracking id, and never on a contestant choice', () => {
    const instance = setup();
    instance.setDataConsent('granted');
    expect(instance.userPreferences.current.dataCollection?.consent).toBe('granted');
    expect(instance.userPreferences.current.dataCollection?.coversTrackingId).toBeFalsy();

    instance.applyResearchParams(new URL('http://localhost/?trackingId=r_1'));
    instance.setDataConsent('granted');
    expect(instance.userPreferences.current.dataCollection?.coversTrackingId).toBe(true);

    route.id = '/contestant/privacy';
    instance.setDataConsent('granted');
    expect(instance.userPreferences.current.contestantDataConsent?.consent).toBe('granted');
    expect(instance.userPreferences.current.contestantDataConsent).not.toHaveProperty('coversTrackingId');
  });

  it('assigns no new settings object when the active name does not change', () => {
    url = new URL('http://localhost/?testCondition=B');
    const instance = setup();
    instance.applyResearchParams(url);
    flushSync();
    const settings = instance.appSettings;
    instance.applyResearchParams(new URL('http://localhost/next'));
    flushSync();
    expect(instance.appSettings).toBe(settings);
  });

  it('keeps the stored condition when a URL names an unknown one', () => {
    const instance = setup();
    instance.applyResearchParams(new URL('http://localhost/?testCondition=B'));
    instance.applyResearchParams(new URL('http://localhost/?testCondition=X'));
    flushSync();
    expect(instance.research.testCondition).toBe('B');
    expect(instance.appSettings.matching.minimumAnswers).toBe(VARIANT_ANSWERS);
  });

  it('replaces the condition with a later valid one', () => {
    const instance = setup();
    instance.applyResearchParams(new URL('http://localhost/?testCondition=B'));
    instance.applyResearchParams(new URL('http://localhost/?testCondition=C'));
    flushSync();
    expect(instance.research.testCondition).toBe('C');
    expect(instance.appSettings.matching.minimumAnswers).toBe(3);
  });

  it("keeps the active condition's variant over a new loader payload", () => {
    const instance = setup();
    instance.applyResearchParams(new URL('http://localhost/?testCondition=B'));
    flushSync();
    load({ testConditions: CONDITIONS, access: { contestantApp: false } });
    expect(instance.appSettings.access.contestantApp).toBe(false);
    expect(instance.appSettings.matching.minimumAnswers).toBe(VARIANT_ANSWERS);
  });
});
