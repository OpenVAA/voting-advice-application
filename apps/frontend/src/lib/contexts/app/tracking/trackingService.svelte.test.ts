import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INACTIVE_PROJECTION } from '$lib/analytics/modes';
import { ROUTE } from '$lib/routes/route';
import type { AnalyticsProjection, ConsentMode, VisitIdMode } from '$lib/analytics/modes';
import type { ConsentStatus, UserPreferences } from '../userPreferences.type';

/** Minimal rune-shaped `{ current }` handle for a producer input. */
function handle<TValue>(value: TValue): { current: TValue } {
  return { current: value };
}

/** The bodies handed to the mocked transport, in order. */
let sentBodies: Array<string> = [];

async function importTracking(browser: boolean) {
  vi.doMock('$app/environment', () => ({ browser }));
  vi.doMock('./relayTransport', () => ({
    sendBatch: (body: string) => {
      sentBodies.push(body);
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

/** The voter app's access settings: open and not under maintenance unless overridden. */
type Access = { voterApp: boolean; underMaintenance?: boolean };

function appSettingsHandle(trackEvents: boolean, access: Access = { voterApp: true, underMaintenance: false }) {
  return handle({ analytics: { trackEvents }, access } as unknown as AppSettings);
}

function userPrefsHandle(consent: ConsentStatus | undefined) {
  return handle({ dataCollection: consent ? { consent, date: '2026-10-19' } : undefined } as UserPreferences);
}

function activeProjection(consentMode: ConsentMode = 'gated', visitIdMode: VisitIdMode = 'memory') {
  return handle<AnalyticsProjection>({ active: true, consentMode, visitIdMode });
}

/** The service inputs: an active gated projection, `trackEvents` on, no consent, an open voter app and a voter app route, unless overridden. */
function inputs(
  overrides: {
    trackEvents?: boolean;
    consent?: ConsentStatus;
    projection?: { current: AnalyticsProjection };
    access?: Access;
  } = {}
) {
  return {
    appSettings: appSettingsHandle(overrides.trackEvents ?? true, overrides.access),
    userPreferences: userPrefsHandle(overrides.consent),
    projection: overrides.projection ?? activeProjection(),
    locale: () => 'en',
    routeId: (): string | null | undefined => VOTER_ROUTE
  };
}

type SentEvent = { name: string; ago: number; visitId?: string; attributes: Record<string, unknown> };
type SentBody = { routeId: string; locale: string; events: Array<SentEvent> };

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
/** A voter app route, whose consent choice is `dataCollection`. */
const VOTER_ROUTE = '/(voters)/(located)/questions';
const CONTESTANT_ROUTE = '/contestant/(protected)';
const ADMIN_ROUTE = '/admin/(protected)';
const QUESTION_ID = 'question-1';

/** The stand-in clock the producer reads through `performance.now()`. */
let clock = 0;

describe('trackingService (pure-rune producer)', () => {
  beforeEach(() => {
    vi.resetModules();
    sentBodies = [];
    clock = 1_000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.doUnmock('./relayTransport');
    Reflect.deleteProperty(navigator, 'globalPrivacyControl');
  });

  it('sends nothing when the projection is inactive', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted', projection: handle(INACTIVE_PROJECTION) }));
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.track('maintenance_shown');
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  describe('each consent state (gated mode, trackEvents on unless stated)', () => {
    /** Report the page as visible, so a started view counts its time from its start. */
    function pageVisible(): void {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    }

    /** The service on a reactive copy of the voter app's stored choice, so a test can change the choice. */
    async function withConsent(consent: ConsentStatus | undefined, overrides: Parameters<typeof inputs>[0] = {}) {
      const tracking = await importTracking(true);
      const prefs = tracking.reactiveHandle({
        dataCollection: consent ? { consent, date: '2026-10-19' } : undefined
      } as UserPreferences);
      /** Store `next` as the voter app's choice. */
      function choose(next: ConsentStatus): void {
        prefs.current = { ...prefs.current, dataCollection: { consent: next, date: '2026-10-19' } };
      }
      return { ...tracking, prefs, choose, makeInputs: () => ({ ...inputs(overrides), userPreferences: prefs }) };
    }

    it('with no choice starts no view and sends nothing', async () => {
      pageVisible();
      const { trackingService, makeInputs } = await withConsent(undefined);
      const cleanup = $effect.root(() => {
        const svc = trackingService(makeInputs());
        svc.startView(HOME, {});
        svc.track('menu_open');
        clock = 5_000;
        svc.submitAllEvents();
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('with a refusal sends nothing, and the events tracked under it are never sent later', async () => {
      pageVisible();
      const { trackingService, makeInputs, choose } = await withConsent('denied');
      const cleanup = $effect.root(() => {
        const svc = trackingService(makeInputs());
        svc.startView(HOME, {});
        svc.track('menu_open');
        svc.track('answer_delete', { questionId: QUESTION_ID });
        svc.submitAllEvents();
        expect(sentBodies).toHaveLength(0);

        choose('granted');
        svc.refreshView();
        svc.submitAllEvents();
        svc.track('answer_resetAll');
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['view'], ['answer_resetAll']]);
      });
      cleanup();
    });

    it('with a grant sends the view first, with its visible duration and ago 0, then the tracked events', async () => {
      pageVisible();
      clock = 0;
      const { trackingService, makeInputs } = await withConsent('granted');
      const cleanup = $effect.root(() => {
        const svc = trackingService(makeInputs());
        svc.startView(HOME, {});
        svc.track('menu_open');
        clock = 5_000;
        svc.submitAllEvents();
        const [body] = bodies();
        expect(body.routeId).toBe(HOME);
        expect(body.events.map((event) => event.name)).toEqual(['view', 'menu_open']);
        expect(body.events[0]).toMatchObject({ name: 'view', ago: 0, attributes: { params: {}, duration: 5_000 } });
      });
      cleanup();
    });

    it('counts the duration of the view current at a grant from the grant', async () => {
      pageVisible();
      clock = 0;
      const { trackingService, makeInputs, choose } = await withConsent(undefined);
      const cleanup = $effect.root(() => {
        const svc = trackingService(makeInputs());
        svc.startView(HOME, {});
        clock = 3_000;
        choose('granted');
        svc.refreshView();
        clock = 5_000;
        svc.submitAllEvents();
        const [body] = bodies();
        expect(body.routeId).toBe(HOME);
        expect(body.events[0]).toMatchObject({ name: 'view', attributes: { duration: 2_000 } });
      });
      cleanup();
    });

    it('drops the view and the buffered events at a refusal, so the next flush sends nothing', async () => {
      pageVisible();
      const { trackingService, makeInputs, choose } = await withConsent('granted');
      const cleanup = $effect.root(() => {
        const svc = trackingService(makeInputs());
        svc.startView(HOME, {});
        svc.track('menu_open');
        choose('denied');
        svc.refreshView();
        svc.submitAllEvents();
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('in free mode sends the view with no choice; with trackEvents off or Global Privacy Control set sends nothing', async () => {
      pageVisible();
      const free = await withConsent(undefined, { projection: activeProjection('free') });
      const cleanupFree = $effect.root(() => {
        const svc = free.trackingService(free.makeInputs());
        svc.startView(HOME, {});
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['view']]);
      });
      cleanupFree();

      sentBodies = [];
      for (const consentMode of ['gated', 'free'] as const) {
        vi.resetModules();
        const off = await withConsent('granted', { trackEvents: false, projection: activeProjection(consentMode) });
        const cleanupOff = $effect.root(() => {
          const svc = off.trackingService(off.makeInputs());
          svc.startView(HOME, {});
          svc.track('menu_open');
          svc.refreshView();
          svc.submitAllEvents();
        });
        cleanupOff();
      }
      expect(sentBodies).toHaveLength(0);

      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
      vi.resetModules();
      const gpc = await withConsent('granted', { projection: activeProjection('free') });
      const cleanupGpc = $effect.root(() => {
        const svc = gpc.trackingService(gpc.makeInputs());
        svc.startView(HOME, {});
        svc.track('menu_open');
        svc.refreshView();
        svc.submitAllEvents();
      });
      cleanupGpc();
      expect(sentBodies).toHaveLength(0);
    });
  });

  it('with consent granted sends the view and the events, each with the visit id', async () => {
    const { trackingService, getVisitId } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.submitAllEvents();
      const [body] = bodies();
      expect(body.events.map((event) => event.name)).toEqual(['view', 'menu_open', 'answer_delete']);
      expect(body.events[0].visitId).toBe(getVisitId());
      expect(body.events[1].visitId).toBe(getVisitId());
      expect(body.events[2].visitId).toBe(getVisitId());
    });
    cleanup();
  });

  it('in free mode with no consent sends the events, the sensitive one and the view without an id', async () => {
    const { trackingService, getVisitId } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ projection: activeProjection('free') }));
      svc.startView(HOME, {});
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.track('menu_open');
      svc.submitAllEvents();
      const [body] = bodies();
      const byName = Object.fromEntries(body.events.map((event) => [event.name, event]));
      expect(Object.keys(byName)).toEqual(['view', 'answer_delete', 'menu_open']);
      expect(byName.view.visitId).toBeUndefined();
      expect(byName.answer_delete.visitId).toBeUndefined();
      expect(byName.menu_open.visitId).toBe(getVisitId());
    });
    cleanup();
  });

  it('in visit-id mode none attaches no id to any event', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted', projection: activeProjection('gated', 'none') }));
      svc.startView(HOME, {});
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
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.submitAllEvents();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  it('puts the view event of a view in the first flush only', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startView(HOME, {});
      svc.submitAllEvents();
      svc.track('menu_open');
      svc.submitAllEvents();
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['view'], ['menu_open']]);
    });
    cleanup();
  });

  it('resetAllEvents clears the events and keeps the view', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.resetAllEvents();
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['view']]);
    });
    cleanup();
  });

  it('track() buffers: it sends nothing by itself and its event is in the next flush', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startView(HOME, {});
      svc.track('maintenance_shown');
      expect(sentBodies).toHaveLength(0);
      svc.submitAllEvents();
      expect(namesPerBody()).toEqual([['view', 'maintenance_shown']]);
    });
    cleanup();
  });

  // The root layout flushes in `onDestroy`, which also runs after a server render, outside the request whose `page.data` the send-policy input reads.
  it('a flush with no view reads no send-policy input', async () => {
    const { trackingService } = await importTracking(false);
    const cleanup = $effect.root(() => {
      const svc = trackingService({
        ...inputs(),
        projection: {
          get current(): AnalyticsProjection {
            throw new Error('the send-policy input was read');
          }
        }
      });
      svc.track('menu_open');
      expect(() => svc.submitAllEvents()).not.toThrow();
      expect(sentBodies).toHaveLength(0);
    });
    cleanup();
  });

  it('startView(null, null) starts no view, so a flush sends nothing', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      svc.startView(null, null);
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
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.track('maintenance_shown');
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
      svc.startView(HOME, {});
      svc.track('answer_delete', { questionId: QUESTION_ID });
      svc.track('maintenance_shown');
      svc.submitAllEvents();
      svc.startView(null, null);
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

  describe("the consent choice of the current route: each app reads its own and never another app's", () => {
    /** Preferences holding only the given members, each granted. */
    function grantedOnly(...keys: Array<'dataCollection' | 'contestantConsent' | 'adminConsent'>) {
      return handle(
        Object.fromEntries(
          keys.map((key) => [key, { consent: 'granted', date: '2026-10-19' }])
        ) as unknown as UserPreferences
      );
    }

    /** Start a view, track an event and flush, on a service with the given preferences and route. */
    function viewAndFlush(
      trackingService: Awaited<ReturnType<typeof importTracking>>['trackingService'],
      userPreferences: { current: UserPreferences },
      routeId: string | null,
      access?: Access
    ): void {
      const svc = trackingService({ ...inputs({ access }), userPreferences, routeId: () => routeId });
      svc.startView(HOME, {});
      svc.track('menu_open');
      svc.submitAllEvents();
    }

    it('with a voter grant stored, an Admin App route sends nothing', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService({
          ...inputs(),
          userPreferences: grantedOnly('dataCollection'),
          routeId: () => ADMIN_ROUTE
        });
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
        expect(svc.analyticsPolicy.current.app).toBe('admin');
        viewAndFlush(trackingService, grantedOnly('dataCollection'), ADMIN_ROUTE);
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('with a voter grant stored, a Contestant App route sends nothing', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        viewAndFlush(trackingService, grantedOnly('dataCollection'), CONTESTANT_ROUTE);
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('with the Contestant and Admin grants stored, a voter route sends nothing', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        viewAndFlush(trackingService, grantedOnly('contestantConsent', 'adminConsent'), VOTER_ROUTE);
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('with every grant stored, no route and a route outside the apps send nothing', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const all = grantedOnly('dataCollection', 'contestantConsent', 'adminConsent');
        viewAndFlush(trackingService, all, null);
        viewAndFlush(trackingService, all, '/auth/confirm');
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('each app sends under its own grant', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        viewAndFlush(trackingService, grantedOnly('adminConsent'), ADMIN_ROUTE);
        viewAndFlush(trackingService, grantedOnly('contestantConsent'), CONTESTANT_ROUTE);
        viewAndFlush(trackingService, grantedOnly('dataCollection'), VOTER_ROUTE);
        expect(namesPerBody()).toEqual([
          ['view', 'menu_open'],
          ['view', 'menu_open'],
          ['view', 'menu_open']
        ]);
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
            contestantConsent: { consent: 'granted', date: '2026-10-19' }
          } as UserPreferences),
          routeId: () => route.current
        });
        expect(svc.analyticsPolicy.current.consent).toBe('granted');
        route.current = VOTER_ROUTE;
        expect(svc.analyticsPolicy.current.consent).toBe('denied');
        route.current = ADMIN_ROUTE;
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
        route.current = null;
        expect(svc.analyticsPolicy.current.consent).toBeUndefined();
        expect(svc.analyticsPolicy.current.app).toBeUndefined();
      });
      cleanup();
    });
  });

  describe('a closed voter app sends nothing, even with a stored grant', () => {
    it('sends nothing while access.voterApp is false', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(inputs({ consent: 'granted', access: { voterApp: false } }));
        expect(svc.analyticsPolicy.current.appOpen).toBe(false);
        svc.startView(HOME, {});
        svc.track('menu_open');
        svc.submitAllEvents();
        expect(sentBodies).toHaveLength(0);
        expect(svc.visitId.current).toBeUndefined();
      });
      cleanup();
    });

    it('sends nothing while the app is under maintenance', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(inputs({ consent: 'granted', access: { voterApp: true, underMaintenance: true } }));
        svc.startView(HOME, {});
        svc.submitAllEvents();
        expect(sentBodies).toHaveLength(0);
      });
      cleanup();
    });

    it('sends the view while the voter app is open', async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        const svc = trackingService(
          inputs({ consent: 'granted', access: { voterApp: true, underMaintenance: false } })
        );
        expect(svc.analyticsPolicy.current.appOpen).toBe(true);
        svc.startView(HOME, {});
        svc.submitAllEvents();
        expect(namesPerBody()).toEqual([['view']]);
      });
      cleanup();
    });

    it("keeps the Contestant and Admin Apps open whatever the voter app's access", async () => {
      const { trackingService } = await importTracking(true);
      const cleanup = $effect.root(() => {
        viewAndFlushClosed(trackingService);
        expect(sentBodies).toHaveLength(2);
      });
      cleanup();

      function viewAndFlushClosed(make: typeof trackingService): void {
        for (const [routeId, key] of [
          [CONTESTANT_ROUTE, 'contestantConsent'],
          [ADMIN_ROUTE, 'adminConsent']
        ] as const) {
          const svc = make({
            ...inputs({ access: { voterApp: false } }),
            userPreferences: handle({
              [key]: { consent: 'granted', date: '2026-10-19' }
            } as unknown as UserPreferences),
            routeId: () => routeId
          });
          svc.startView(routeId, {});
          svc.submitAllEvents();
        }
      }
    });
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
      expect(typeof spread.refreshView).toBe('function');
    });
    cleanup();
  });

  // EXACT own-enumerable surface lock, deliberately not a superset check. `appContext` forwards an explicit list of these members and withholds `visitId`, which it reads producer to producer. Add a member here on purpose, and decide explicitly whether it joins appContext's forward and the `AppContext` type.
  it('exposes EXACTLY eight own-enumerable members', async () => {
    const { trackingService } = await importTracking(true);
    const cleanup = $effect.root(() => {
      const svc = trackingService(inputs({ consent: 'granted' }));
      const expected = [
        'startView',
        'track',
        'submitAllEvents',
        'resetAllEvents',
        'setPageVisible',
        'refreshView',
        'analyticsPolicy',
        'visitId'
      ];
      expect(Object.keys(svc).sort()).toEqual([...expected].sort());
    });
    cleanup();
  });
});
