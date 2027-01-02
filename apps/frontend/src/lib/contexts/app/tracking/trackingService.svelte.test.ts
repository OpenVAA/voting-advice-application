import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';
import { ROUTE } from '#lib/routes/route.ts';
import type { AnalyticsProjection, AnalyticsUsage, ConsentMode, VisitIdMode } from '#lib/analytics/modes.ts';
import type { ConsentStatus, UserPreferences } from '../userPreferences.type';

/** Minimal rune-shaped `{ current }` handle for a producer input. */
function handle<TValue>(value: TValue): { current: TValue } {
  return { current: value };
}

/** The bodies handed to the mocked transport, in order. */
let sentBodies: Array<string> = [];

/** The forward policies registered with the mocked client error reporter, in order. */
let forwardPolicies: Array<() => boolean> = [];

/** The usage readers registered with it, in order. */
let forwardUsages: Array<() => AnalyticsUsage> = [];

async function importTracking(browser: boolean) {
  vi.doMock('$app/env', () => ({ browser }));
  vi.doMock('./relayTransport', () => ({
    sendBatch: (body: string) => {
      sentBodies.push(body);
    }
  }));
  vi.doMock('#lib/clientErrors/reporter.ts', () => ({
    setClientErrorForwardPolicy: (policy: () => boolean, usage: () => AnalyticsUsage) => {
      forwardPolicies.push(policy);
      forwardUsages.push(usage);
    }
  }));
  const mod = await import('./trackingService.svelte');
  // Imported after the producer, so these are the module instances the producer holds. `vi.resetModules()` also gives the producer a fresh Svelte runtime, so a `$state` of this file is not a dependency it can track; a `SvelteMap` of that same runtime is.
  const { getVisitId } = await import('./visitId');
  const { SvelteMap } = await import('svelte/reactivity');
  /** A `{ current }` handle whose changes reach the producer's `$derived` send-policy input. */
  function reactiveHandle<TValue>(value: TValue): { current: TValue } {
    const store = new SvelteMap<'current', TValue>([['current', value]]);
    return {
      get current() {
        return store.get('current') as TValue;
      },
      set current(next: TValue) {
        store.set('current', next);
      }
    };
  }
  return { ...mod, getVisitId, reactiveHandle };
}

function appSettingsHandle(trackEvents: boolean) {
  return handle({ analytics: { trackEvents } } as unknown as AppSettings);
}

function userPrefsHandle(consent: ConsentStatus | undefined, coversTrackingId?: boolean) {
  return handle({
    dataCollection: consent ? { consent, date: '2026-10-19', coversTrackingId } : undefined
  } as UserPreferences);
}

function activeProjection(consentMode: ConsentMode = 'gated', visitIdMode: VisitIdMode = 'memory') {
  return handle<AnalyticsProjection>({ active: true, consentMode, visitIdMode, researchPriorConsent: false });
}

/** The service inputs: an active gated projection, `trackEvents` on and no consent, unless overridden. */
function inputs(
  overrides: {
    trackEvents?: boolean;
    consent?: ConsentStatus;
    coversTrackingId?: boolean;
    projection?: { current: AnalyticsProjection };
    usage?: () => AnalyticsUsage;
    testCondition?: () => string | undefined;
    trackingId?: () => string | undefined;
  } = {}
) {
  return {
    appSettings: appSettingsHandle(overrides.trackEvents ?? true),
    userPreferences: userPrefsHandle(overrides.consent, overrides.coversTrackingId),
    projection: overrides.projection ?? activeProjection(),
    locale: () => 'en',
    usage: overrides.usage ?? (() => 'public' as const),
    testCondition: overrides.testCondition,
    trackingId: overrides.trackingId
  };
}

type SentEvent = { name: string; ago: number; visitId?: string; attributes: Record<string, unknown> };
type SentBody = {
  routeId: string;
  locale: string;
  usage: AnalyticsUsage;
  testCondition?: string;
  trackingId?: string;
  events: Array<SentEvent>;
};

/** The parsed bodies handed to the transport. */
function bodies(): Array<SentBody> {
  return sentBodies.map((body) => JSON.parse(body) as SentBody);
}

/** The event names of every body handed to the transport, one list per body. */
function namesPerBody(): Array<Array<string>> {
  return bodies().map((body) => body.events.map((event) => event.name));
}

/** A listed pageview route with no parameters. */
const HOME = ROUTE.Home;
const QUESTION_ID = 'question-1';

/** The stand-in clock the producer reads through `performance.now()`. */
let clock = 0;

describe('trackingService (pure-rune producer)', () => {
  beforeEach(() => {
    vi.resetModules();
    sentBodies = [];
    forwardPolicies = [];
    forwardUsages = [];
    clock = 1_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock('./relayTransport');
    vi.doUnmock('#lib/clientErrors/reporter.ts');
    Reflect.deleteProperty(navigator, 'globalPrivacyControl');
  });

  it('sends nothing when the projection is inactive', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted', projection: handle(INACTIVE_PROJECTION) }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('maintenance_shown', { reason: 'closed' });
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  it('sends only the pageview when trackEvents is off', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ trackEvents: false, consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview']]);
    });
    cleanup();
  });

  it('in gated mode with no consent sends only the pageview, and never flushes the earlier events later', async () => {
    const { trackingService, reactiveHandle } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const prefs = reactiveHandle({ dataCollection: undefined } as UserPreferences);
      const svc = trackingService({ ...inputs(), userPreferences: prefs });
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview']]);

      prefs.current = { ...prefs.current, dataCollection: { consent: 'granted', date: '2026-10-19' } };
      svc.submitAllEvents();
      svc.track('answer_resetAll');
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview'], ['answer_resetAll']]);
    });
    cleanup();
  });

  it('with consent granted sends the pageview with no id and the events with the visit id', async () => {
    const { trackingService, getVisitId } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.submitAllEvents();
      const [body] = bodies();
      expect(body.events.map((event) => event.name)).toEqual(['pageview', 'menu_open', 'answer_delete']);
      expect(body.events[0].visitId).toBeUndefined();
      expect(body.events[1].visitId).toBe(getVisitId());
      expect(body.events[2].visitId).toBe(getVisitId());
    });
    cleanup();
  });

  it('in free mode with no consent sends the events, the sensitive one without an id', async () => {
    const { trackingService, getVisitId } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ projection: activeProjection('free') }));
      svc.startPageview(HOME, {});
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.track('menu_open');
      svc.submitAllEvents();
      const [body] = bodies();
      const byName = Object.fromEntries(body.events.map((event) => [event.name, event]));
      expect(Object.keys(byName)).toEqual(['pageview', 'answer_delete', 'menu_open']);
      expect(byName.answer_delete.visitId).toBeUndefined();
      expect(byName.menu_open.visitId).toBe(getVisitId());
    });
    cleanup();
  });

  it('in visit-id mode none attaches no id to any event', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted', projection: activeProjection('gated', 'none') }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.submitAllEvents();
      const [body] = bodies();
      expect(body.events).toHaveLength(3);
      for (const event of body.events) expect(event.visitId).toBeUndefined();
    });
    cleanup();
  });

  it('sends nothing when Global Privacy Control is set', async () => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted', projection: activeProjection('free') }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  it('puts the usage, read at each flush, on every batch and on the reports of client errors', async () => {
    const { trackingService } = await importTracking(true);
    let usage: AnalyticsUsage = 'preview';
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ usage: () => usage }));
      svc.startPageview(HOME, {});
      svc.submitAllEvents();
      expect(forwardUsages.map((read) => read())).toEqual(['preview']);
      usage = 'admin';
      svc.startPageview(ROUTE.AdminAppHome, {});
      svc.submitAllEvents();
    });
    cleanup();
    expect(namesPerBody()).toEqual([['pageview'], ['pageview']]);
    expect(bodies().map((body) => body.usage)).toEqual(['preview', 'admin']);
  });

  describe('the research fields', () => {
    const research = { testCondition: () => 'B', trackingId: () => 'r_1' };

    /** Track one event on a fresh view and flush, under the given inputs. */
    async function flushOnce(overrides: Parameters<typeof inputs>[0]) {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(inputs({ ...research, ...overrides }));
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
      });
      cleanup();
    }

    it('go on the batch in gated mode with a consent that covers a tracking id', async () => {
      await flushOnce({ consent: 'granted', coversTrackingId: true });
      const [body] = bodies();
      expect(body.testCondition).toBe('B');
      expect(body.trackingId).toBe('r_1');
    });

    it('stay off the pageview-only batch in gated mode without consent', async () => {
      await flushOnce({});
      expect(namesPerBody()).toEqual([['pageview']]);
      const [body] = bodies();
      expect(Object.hasOwn(body, 'testCondition')).toBe(false);
      expect(Object.hasOwn(body, 'trackingId')).toBe(false);
    });

    it('stay off when trackEvents is off', async () => {
      await flushOnce({ consent: 'granted', coversTrackingId: true, trackEvents: false });
      expect(namesPerBody()).toEqual([['pageview']]);
      const [body] = bodies();
      expect(Object.hasOwn(body, 'testCondition')).toBe(false);
      expect(Object.hasOwn(body, 'trackingId')).toBe(false);
    });

    it('consent-free mode sends the events and the test condition without consent, never the tracking id', async () => {
      await flushOnce({ projection: activeProjection('free') });
      const [body] = bodies();
      expect(body.events.map(({ name }: { name: string }) => name)).toContain('menu_open');
      expect(body.testCondition).toBe('B');
      expect(Object.hasOwn(body, 'trackingId')).toBe(false);
    });

    it('consent-free mode sends the tracking id under a consent that covers it', async () => {
      await flushOnce({ consent: 'granted', coversTrackingId: true, projection: activeProjection('free') });
      expect(bodies()[0].trackingId).toBe('r_1');
    });

    it('a declared prior consent sends the tracking id without a stored choice, and a refusal still stands', async () => {
      const prior = handle<AnalyticsProjection>({
        active: true,
        consentMode: 'gated',
        visitIdMode: 'memory',
        researchPriorConsent: true
      });
      await flushOnce({ projection: prior });
      expect(bodies()[0].trackingId).toBe('r_1');
      sentBodies = [];
      await flushOnce({ consent: 'denied', projection: prior });
      expect(namesPerBody()).toEqual([['pageview']]);
    });

    it('go on the batch in visit-id mode none, which carries no visit id', async () => {
      await flushOnce({
        consent: 'granted',
        coversTrackingId: true,
        projection: activeProjection('gated', 'none')
      });
      const [body] = bodies();
      expect(body.testCondition).toBe('B');
      expect(body.trackingId).toBe('r_1');
      for (const event of body.events) expect(event.visitId).toBeUndefined();
    });

    it('are not sent under Global Privacy Control', async () => {
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
      await flushOnce({ consent: 'granted', projection: activeProjection('free') });
      expect(sentBodies).toHaveLength(0);
    });

    it('are read at the flush', async () => {
      const { trackingService } = await importTracking(true);
      let trackingId: string | undefined = undefined;
      const cleanup = $effect.root(() => {
        const svc = trackingService(
          inputs({ consent: 'granted', coversTrackingId: true, trackingId: () => trackingId })
        );
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        trackingId = 'later';
        svc.submitAllEvents();
      });
      cleanup();
      const [body] = bodies();
      expect(body.trackingId).toBe('later');
      expect(Object.hasOwn(body, 'testCondition')).toBe(false);
    });
  });

  describe('a consent given without a tracking id', () => {
    const VOTER_ROUTE = '/(voters)/(located)/questions';
    const CONTESTANT_ROUTE = '/contestant/(protected)';

    it('sends only the pageview, no visit id and no forwarded error while the tab holds one', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(inputs({ consent: 'granted', trackingId: () => 'r_1' }));
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
        expect(svc.visitId.current).toBeUndefined();
        expect(forwardPolicies.map((policy) => policy())).toEqual([false]);
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
      });
      cleanup();
      expect(namesPerBody()).toEqual([['pageview']]);
      expect(Object.hasOwn(bodies()[0], 'trackingId')).toBe(false);
    });

    it('stops applying when a tracking id arrives, and applies again once accepted anew', async () => {
      const { trackingService, reactiveHandle } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const prefs = reactiveHandle(userPrefsHandle('granted').current);
        const held = reactiveHandle<string | undefined>(undefined);
        const svc = trackingService({
          ...inputs({ trackingId: () => held.current }),
          userPreferences: prefs,
          routeId: () => VOTER_ROUTE
        });
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['pageview', 'menu_open']]);

        held.current = 'r_1';
        svc.track('answer_resetAll');
        svc.submitAllEvents();
        expect(sentBodies, 'an event was sent before the voter answered').toHaveLength(1);

        prefs.current = userPrefsHandle('granted', true).current;
        svc.track('maintenance_shown', { reason: 'closed' });
        svc.submitAllEvents();
        expect(namesPerBody()[1]).toEqual(['maintenance_shown']);
        expect(bodies()[1].trackingId).toBe('r_1');
      });
      cleanup();
    });

    it("still applies on a Contestant route, whose choice is the Contestant App's own", async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs({ trackingId: () => 'r_1' }),
          userPreferences: handle({
            contestantDataConsent: { consent: 'granted', date: '2026-10-19' }
          } as UserPreferences),
          routeId: () => CONTESTANT_ROUTE
        });
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
      });
      cleanup();
      expect(namesPerBody()).toEqual([['pageview', 'menu_open']]);
      expect(bodies()[0].trackingId).toBe('r_1');
    });
  });

  it('puts the pageview of a view in the first flush only', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.submitAllEvents();
      svc.track('menu_open');
      svc.submitAllEvents();
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview'], ['menu_open']]);
    });
    cleanup();
  });

  it('resetAllEvents clears the events and keeps the pageview of the view', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.resetAllEvents();
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview']]);
    });
    cleanup();
  });

  it('track() buffers: it sends nothing by itself and its event is in the next flush', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('maintenance_shown', { reason: 'closed' });
      expect(sentBodies).toHaveLength(0);
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['pageview', 'maintenance_shown']]);
    });
    cleanup();
  });

  it('startPageview(null, null) starts no view, so a flush sends no pageview', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(null, null);
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  describe('visitId', () => {
    it('is the visit id in visit-id mode memory when events may be sent', async () => {
      const { trackingService, getVisitId } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(inputs({ consent: 'granted' }));
        expect(svc.visitId.current).toBe(getVisitId());
      });
      cleanup();
    });

    it('is undefined in every other case', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const cases = [
          inputs({ consent: 'granted', projection: activeProjection('gated', 'none') }),
          inputs({ consent: undefined }),
          inputs({ consent: 'denied' }),
          inputs({ trackEvents: false, consent: 'granted' }),
          inputs({ consent: 'granted', projection: handle(INACTIVE_PROJECTION) })
        ];
        for (const input of cases) expect(trackingService(input).visitId.current).toBeUndefined();
      });
      cleanup();
    });

    it('is undefined when Global Privacy Control is set', async () => {
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        expect(trackingService(inputs({ consent: 'granted' })).visitId.current).toBeUndefined();
      });
      cleanup();
    });
  });

  it('never writes to a browser store', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.track('maintenance_shown', { reason: 'closed' });
      expect(svc.visitId.current).toBeTypeOf('string');
      svc.submitAllEvents();
    });
    cleanup();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('passes no event name or payload to a log call', async () => {
    const methods = ['debug', 'info', 'log', 'warn', 'error'] as const;
    const spies = methods.map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startPageview(HOME, {});
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.track('maintenance_shown', { reason: 'closed' });
      svc.submitAllEvents();
      svc.startPageview(null, null);
      svc.track('menu_open');
      svc.submitAllEvents();
    });
    cleanup();
    const logged = spies.flatMap((spy) => spy.mock.calls).map((args) => JSON.stringify(args));
    for (const line of logged) {
      for (const needle of ['answer_delete', 'maintenance_shown', 'menu_open', QUESTION_ID])
        expect(line).not.toContain(needle);
    }
  });

  describe('the consent choice of the current route', () => {
    const CONTESTANT_ROUTE = '/contestant/(protected)';
    const VOTER_ROUTE = '/(voters)/(located)/questions';

    /** Preferences with only the Contestant App's own choice stored. */
    function contestantOnly(consent: ConsentStatus) {
      return handle({ contestantDataConsent: { consent, date: '2026-10-19' } } as UserPreferences);
    }

    it('on a voter route ignores a grant stored by the Contestant App, so no voter event is sent', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs(),
          userPreferences: contestantOnly('granted'),
          routeId: () => VOTER_ROUTE
        });
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
        svc.startPageview(HOME, {});
        svc.track('answer_delete', { questionId: QUESTION_ID });
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['pageview']]);
      });
      cleanup();
    });

    it('with no route reads the voter choice only', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({ ...inputs(), userPreferences: contestantOnly('granted') });
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
      });
      cleanup();
    });

    it('on a Contestant route reads contestantDataConsent and not the voter choice', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs(),
          userPreferences: handle({
            dataCollection: { consent: 'denied', date: '2026-10-19' },
            contestantDataConsent: { consent: 'granted', date: '2026-10-19' }
          } as UserPreferences),
          routeId: () => CONTESTANT_ROUTE
        });
        expect(svc.analyticsPolicy.current.consent).toBe('granted');
        svc.startPageview(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['pageview', 'menu_open']]);
      });
      cleanup();
    });

    it('follows navigation between the apps', async () => {
      const { trackingService, reactiveHandle } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const route = reactiveHandle<string | null>(CONTESTANT_ROUTE);
        const svc = trackingService({
          ...inputs(),
          userPreferences: handle({
            dataCollection: { consent: 'denied', date: '2026-10-19' },
            contestantDataConsent: { consent: 'granted', date: '2026-10-19' }
          } as UserPreferences),
          routeId: () => route.current
        });
        expect(svc.analyticsPolicy.current.consent).toBe('granted');
        route.current = VOTER_ROUTE;
        expect(svc.analyticsPolicy.current.consent).toBe('denied');
        route.current = null;
        expect(svc.analyticsPolicy.current.consent).toBe('denied');
      });
      cleanup();
    });
  });

  describe('the client error forward policy', () => {
    it('is registered in the browser and follows the event send policy', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        trackingService(inputs({ consent: 'granted' }));
        trackingService(inputs({ consent: 'denied' }));
        trackingService(inputs({ trackEvents: false, consent: 'granted' }));
        expect(forwardPolicies.map((policy) => policy())).toEqual([true, false, false]);
      });
      cleanup();
    });

    it("reads the Contestant App's own consent on a Contestant route", async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        trackingService({
          ...inputs(),
          userPreferences: handle({
            dataCollection: { consent: 'granted', date: '2026-10-19' },
            contestantDataConsent: { consent: 'denied', date: '2026-10-19' }
          } as UserPreferences),
          routeId: () => '/contestant/(protected)'
        });
        expect(forwardPolicies.map((policy) => policy())).toEqual([false]);
      });
      cleanup();
    });

    it('forwards nothing while an administrator acts as an entity', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        let actingAs = true;
        trackingService({ ...inputs({ consent: 'granted' }), actingAs: () => actingAs });
        const [policy] = forwardPolicies;
        expect(policy()).toBe(false);
        actingAs = false;
        expect(policy()).toBe(true);
      });
      cleanup();
    });

    it('is not registered on the server', async () => {
      const { trackingService } = await importTracking(false);
      const cleanup = $effect.root(() => {
        trackingService(inputs({ consent: 'granted' }));
        expect(forwardPolicies).toEqual([]);
      });
      cleanup();
    });
  });

  describe("the project's stored analytics settings", () => {
    it('enabled false makes an active projection inactive', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs(),
          appSettings: handle({ analytics: { trackEvents: true, enabled: false } } as unknown as AppSettings)
        });
        expect(svc.analyticsPolicy.current.projection.active).toBe(false);
      });
      cleanup();
    });

    it("a stored consentMode replaces the deployment's", async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs({ projection: activeProjection('gated') }),
          appSettings: handle({
            analytics: { trackEvents: true, enabled: true, consentMode: 'free' }
          } as unknown as AppSettings)
        });
        expect(svc.analyticsPolicy.current.projection.consentMode).toBe('free');
      });
      cleanup();
    });

    it('the shipped settings leave the projection as it is', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const projection = activeProjection('free', 'none');
        const svc = trackingService({
          ...inputs({ projection }),
          appSettings: handle({ analytics: { trackEvents: false, enabled: true } } as unknown as AppSettings)
        });
        expect(svc.analyticsPolicy.current.projection).toEqual(projection.current);
      });
      cleanup();
    });

    it('follows a change of the settings', async () => {
      const { trackingService, reactiveHandle } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const appSettings = reactiveHandle({
          analytics: { trackEvents: true, enabled: true }
        } as unknown as AppSettings);
        const svc = trackingService({ ...inputs(), appSettings });
        expect(svc.analyticsPolicy.current.projection.active).toBe(true);
        appSettings.current = { analytics: { trackEvents: true, enabled: false } } as unknown as AppSettings;
        expect(svc.analyticsPolicy.current.projection.active).toBe(false);
      });
      cleanup();
    });
  });

  describe('consentPreferenceKey', () => {
    it('picks contestantDataConsent on Contestant App routes only', async () => {
      const { consentPreferenceKey } = await import('./sendPolicy');
      expect(consentPreferenceKey('/contestant')).toBe('contestantDataConsent');
      expect(consentPreferenceKey('/contestant/(protected)/questions')).toBe('contestantDataConsent');
      expect(consentPreferenceKey('/contestants')).toBe('dataCollection');
      expect(consentPreferenceKey('/(voters)/privacy')).toBe('dataCollection');
      expect(consentPreferenceKey('/admin/[[project=uuid]]/(protected)')).toBe('dataCollection');
      expect(consentPreferenceKey(null)).toBe('dataCollection');
      expect(consentPreferenceKey(undefined)).toBe('dataCollection');
    });
  });

  it('records no pageview and no event while an administrator acts as an entity', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService({ ...inputs({ consent: 'granted' }), actingAs: () => true });
      svc.startPageview(ROUTE.ContestantAppEntityHome, { entityType: 'candidate', entityId: 'candidate-1' });
      svc.track('contestantAnswer_saved', { from: 'list' });
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  it('sends nothing recorded while acting as an entity at a flush made after acting ends, and counts the next view', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      let actingAs = true;
      const svc = trackingService({ ...inputs({ consent: 'granted' }), actingAs: () => actingAs });
      svc.startPageview(ROUTE.ContestantAppEntityHome, { entityType: 'candidate', entityId: 'candidate-1' });
      svc.track('contestantAnswer_saved', { from: 'question' });
      actingAs = false;
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);

      svc.startPageview(HOME, {});
      svc.track('menu_open');
      svc.submitAllEvents();
      expect(bodies().map((body) => body.routeId)).toEqual([HOME]);
      expect(namesPerBody()).toEqual([['pageview', 'menu_open']]);
    });
    cleanup();
  });

  // The members `appContext` takes from this producer travel on through the three downstream `{ ...appContext }` spreads, and the forward itself is an `Object.assign`, which, like spread, copies OWN-ENUMERABLE properties only. Svelte 5 compiles bare `$state`/`$derived` CLASS fields to PROTOTYPE accessors that are not own-enumerable and would be dropped by both.
  it('reactive members and methods survive `{ ...svc }` spread', async () => {
    const { trackingService, getVisitId } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      const spread = { ...svc };
      expect(spread.analyticsPolicy?.current.projection.active).toBe(true);
      expect(spread.visitId?.current).toBe(getVisitId());
      expect(typeof spread.track).toBe('function');
      expect(typeof spread.setPageVisible).toBe('function');
      expect(typeof spread.submitAllEvents).toBe('function');
    });
    cleanup();
  });

  // EXACT own-enumerable surface lock, deliberately not a superset check. `appContext` forwards an explicit list of these members and withholds `visitId`, which it reads producer to producer. Add a member here on purpose, and decide explicitly whether it joins appContext's forward and the `AppContext` type.
  it('exposes EXACTLY seven own-enumerable members', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      const expected = [
        'startPageview',
        'track',
        'submitAllEvents',
        'resetAllEvents',
        'setPageVisible',
        'analyticsPolicy',
        'visitId'
      ];
      expect(Object.keys(svc).sort()).toEqual([...expected].sort());
    });
    cleanup();
  });
});
