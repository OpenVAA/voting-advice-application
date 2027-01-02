/**
 * The relay as a function over a standard `Request`: what it refuses, what it builds, which ids it lets through, and what it never lets through.
 *
 * Each privacy assertion has a control case that runs the same detector against a deliberately wrong variant and sees it report, so a detector that cannot fail would be noticed.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_PAGEVIEW_DURATION_MS,
  MAX_VISIT_ID_SKEW_MS,
  PAGEVIEW_DURATION_ROUNDING_MS,
  RELAY_PATH,
  SENSITIVE_EVENT_TIME_ROUNDING_MS
} from '#lib/analytics/constants.ts';
import { inBatches, SAMPLE_ID, SAMPLE_OTHER_ID, VALID_EVENTS } from '#lib/analytics/events.fixtures.ts';
import { isSensitiveEvent } from '#lib/analytics/events.schema.ts';
import { uuidv7 } from '#lib/analytics/uuidv7.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { ROUTE } from '#lib/routes/route.ts';
import { createLogProvider } from './providers/log';
import { createPostHogProvider } from './providers/posthog';
import { createQueue } from './queue';
import { relay } from './relay';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { ProjectAnalyticsSettings } from '#lib/analytics/effectiveProjection.ts';
import type { EventName } from '#lib/analytics/events.schema.ts';
import type { AnalyticsConfig } from './config';
import type { AnalyticsProvider } from './providers';
import type { RelayDeps, RelayInput, RelayStatus } from './relay';
import type { EventStamp } from './stamp';

vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

/** The server's own origin, as the route passes it in. */
const ORIGIN = 'https://vaa.example.org';

/** The project and host the route's caller hands the relay in every case that does not give its own. */
const STAMP: EventStamp = { project: '00000000-0000-0000-0000-0000000000c1', host: 'vaa.example.org' };

/** The relay's clock in every case. */
const NOW = 1_792_400_000_000;

/** A visit id stamped a minute before the relay's clock. */
const VISIT_ID = uuidv7(NOW - 60_000, new Uint8Array(10).fill(0x5a));

/** A route id with an allowlist of three parameters, in the voter app. */
const VOTER_ROUTE = ROUTE.ResultEntity;

/** A configuration that keeps events, in the default modes. */
const LOG_CONFIG: AnalyticsConfig = {
  provider: 'log',
  consentMode: 'gated',
  visitIdMode: 'memory',
  flushIntervalMs: 2000,
  researchPriorConsent: false
};

/** The project settings of every case that does not give its own: a project that stores no analytics setting. */
async function nothingStored(): Promise<ProjectAnalyticsSettings | undefined> {
  return {};
}

/** A value placed in a rejected event, so that its absence from the log can be checked. */
const REJECTED_MARKER = 'zz9plural-rejected-value';

/**
 * Request headers that carry the visitor's address, software, credentials or origin page, each with a value that cannot occur by coincidence, so an assertion on its absence cannot pass by accident.
 */
const PLANTED_HEADERS: Readonly<Record<string, string>> = {
  'x-forwarded-for': '198.51.100.211, 203.0.113.212',
  forwarded: 'for=192.0.2.213;by=zz9plural-forwarded',
  'x-real-ip': '192.0.2.214',
  'cf-connecting-ip': '2001:db8::215',
  'true-client-ip': '198.51.100.216',
  'user-agent': 'Mozilla/5.0 (zz9plural-agent; Planted) Gecko/20100101',
  cookie: 'sb-access-token=zz9plural-cookie-token',
  authorization: 'Bearer zz9plural-authorization-token',
  referer: 'https://vaa.example.org/results?zz9plural-referer=1',
  'accept-language': 'fi-FI, zz9plural-language;q=0.5',
  'sec-ch-ua': '"zz9plural-client-hints";v="9"'
};

/** Everything that must never appear in a queued event or a log record. */
const FORBIDDEN = [
  ...Object.values(PLANTED_HEADERS),
  '198.51.100.211',
  '203.0.113.212',
  '192.0.2.213',
  '192.0.2.214',
  '2001:db8::215',
  '198.51.100.216',
  'zz9plural'
];

/**
 * Give a wire event the visit id, or the one given.
 *
 * @param event - A wire event that may carry a visit id.
 * @param visitId - The visit id to give it.
 */
function withVisitId<TEvent extends object>(event: TEvent, visitId = VISIT_ID): TEvent & { visitId: string } {
  return { ...event, visitId };
}

/**
 * A batch body.
 *
 * @param events - The events of the batch.
 * @param routeId - The route id of the view; a voter route by default.
 */
function batch(events: Array<unknown>, routeId: string = VOTER_ROUTE): Record<string, unknown> {
  return { routeId, locale: 'en', usage: 'public', events };
}

/**
 * A POST to the relay path. It is same-origin and JSON unless the headers say otherwise; a header given as `undefined` is left out.
 *
 * @param body - A value sent as JSON, or a string sent as it is.
 * @param headers - Headers added to, or removed from, the defaults.
 * @param origin - The origin the request is posted to.
 */
function post(body: unknown, headers: Record<string, string | undefined> = {}, origin: string = ORIGIN): Request {
  const merged = new Headers();
  const all: Record<string, string | undefined> = {
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
    ...headers
  };
  for (const [name, value] of Object.entries(all)) if (value !== undefined) merged.set(name, value);
  return new Request(`${origin}${RELAY_PATH}`, {
    method: 'POST',
    headers: merged,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
}

/** A valid request with a pageview and two events that carry the visit id. */
function validRequest(headers: Record<string, string | undefined> = {}): Request {
  return post(
    batch([VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.answer), withVisitId(VALID_EVENTS.menu_open)]),
    headers
  );
}

/** The outcome of one relay call: its status and every batch handed to `enqueue`. */
type Outcome = { status: RelayStatus; calls: Array<Array<AnalyticsEvent>>; queued: Array<AnalyticsEvent> };

/** The relay under test, or a test-local variant of it with the same signature. */
type Relay = (input: RelayInput, deps: RelayDeps) => Promise<RelayStatus>;

/**
 * Run a relay with a recording `enqueue` and the fixed clock.
 *
 * @param request - The request.
 * @param config - The configuration; provider `log` in the default modes unless given.
 * @param run - The relay or a variant of it.
 * @param stamp - The project and host handed to the relay.
 * @param settingsFor - The project's stored analytics settings; nothing stored unless given.
 */
async function call(
  request: Request,
  config: AnalyticsConfig = LOG_CONFIG,
  run: Relay = relay,
  stamp: EventStamp = STAMP,
  settingsFor: RelayDeps['settingsFor'] = nothingStored
): Promise<Outcome> {
  const calls: Array<Array<AnalyticsEvent>> = [];
  const status = await run(
    { request, origin: ORIGIN, stamp },
    {
      config,
      settingsFor,
      now: () => NOW,
      enqueue: (events) => {
        calls.push([...events]);
        return events.length;
      }
    }
  );
  return { status, calls, queued: calls.flat() };
}

/**
 * Post events in as many batches as they need.
 *
 * @param events - The events.
 * @param config - The configuration.
 * @returns Every queued event, in order.
 */
async function queuedOf(events: Array<unknown>, config: AnalyticsConfig = LOG_CONFIG): Promise<Array<AnalyticsEvent>> {
  const queued: Array<AnalyticsEvent> = [];
  for (const each of inBatches(events)) queued.push(...(await call(post(batch(each)), config)).queued);
  return queued;
}

/**
 * The detector of the "nothing is kept" cases: whether a request reached the queue at all.
 *
 * @param request - The request.
 * @param config - The configuration.
 */
async function reachesQueue(request: Request, config: AnalyticsConfig = LOG_CONFIG): Promise<boolean> {
  const { status, calls } = await call(request, config);
  expect(status).toBe(204);
  return calls.length > 0;
}

/** Everything written to the logger and the console during the current test. */
const logSpies = [
  vi.spyOn(log, 'debug'),
  vi.spyOn(log, 'info'),
  vi.spyOn(log, 'warn'),
  vi.spyOn(log, 'error'),
  vi.spyOn(console, 'log'),
  vi.spyOn(console, 'info'),
  vi.spyOn(console, 'warn'),
  vi.spyOn(console, 'error'),
  vi.spyOn(console, 'debug')
];

/** Every argument of every logger and console call in the current test, serialised. */
function loggedText(): string {
  return logSpies.flatMap((spy) => spy.mock.calls.map((args) => JSON.stringify(args))).join('\n');
}

/**
 * The privacy detector: which forbidden values occur in a text.
 *
 * @param text - Serialised events and log records.
 * @returns The forbidden values found, empty when none is.
 */
function plantedValuesIn(text: string): Array<string> {
  return FORBIDDEN.filter((value) => text.includes(value));
}

/** A promise with its resolver, for a provider that has not answered yet. */
function deferred(): { promise: Promise<void>; resolve: () => void } {
  let release: (() => void) | undefined;
  const promise = new Promise<void>((r) => {
    release = r;
  });
  return { promise, resolve: () => release?.() };
}

/**
 * The "answered before the provider resolved" detector.
 *
 * The relay's `enqueue` puts the events in a real queue and starts its flush at once, so the stand-in provider is already holding an unresolved promise while the relay finishes. The result says whether the relay answered within a short real-time window while that promise was still pending.
 *
 * @param makeRelay - Builds the relay, or a variant of it, around the stand-in provider.
 * @returns `true` when the relay answered while the provider had not resolved.
 */
async function answersBeforeProviderResolves(makeRelay: (provider: AnalyticsProvider) => Relay): Promise<boolean> {
  const held = deferred();
  const provider: AnalyticsProvider = { name: 'log', capture: vi.fn(() => held.promise) };
  const queue = createQueue({ provider, flushIntervalMs: 60_000 });
  const answered = makeRelay(provider)(
    { request: validRequest(), origin: ORIGIN, stamp: STAMP },
    {
      config: LOG_CONFIG,
      settingsFor: nothingStored,
      now: () => NOW,
      enqueue: (events) => {
        const kept = queue.enqueue(events);
        void queue.flush();
        return kept;
      }
    }
  ).then(() => true);
  const waited = new Promise<false>((resolve) => setTimeout(() => resolve(false), 50));
  const result = await Promise.race([answered, waited]);
  expect(provider.capture).toHaveBeenCalled();
  held.resolve();
  queue.stop();
  await answered;
  return result;
}

beforeEach(() => {
  for (const spy of logSpies) spy.mockImplementation(() => {});
});

afterEach(() => {
  for (const spy of logSpies) spy.mockReset();
});

describe('relay: provider none', () => {
  it('answers 204 without reading the request at all', async () => {
    const untouchable = new Proxy(
      {},
      {
        get() {
          throw new Error('the request was read');
        }
      }
    ) as unknown as Request;
    const enqueue = vi.fn(() => 0);
    const status = await relay(
      { request: untouchable, origin: ORIGIN, stamp: STAMP },
      { config: { ...LOG_CONFIG, provider: 'none' }, settingsFor: nothingStored, enqueue, now: () => NOW }
    );
    expect(status).toBe(204);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('answers 204 for a request whose body cannot be read, and leaves the body unread', async () => {
    const failing = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error('the body was read'));
      }
    });
    const request = new Request(`${ORIGIN}${RELAY_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
      body: failing,
      duplex: 'half'
    } as RequestInit);
    const { status, calls } = await call(request, { ...LOG_CONFIG, provider: 'none' });
    expect(status).toBe(204);
    expect(calls).toEqual([]);
    expect(request.bodyUsed).toBe(false);
  });

  it('keeps nothing with provider none; control: the same request with provider log is kept', async () => {
    expect(await reachesQueue(validRequest(), { ...LOG_CONFIG, provider: 'none' })).toBe(false);
    expect(await reachesQueue(validRequest(), LOG_CONFIG)).toBe(true);
  });
});

describe("relay: the project's analytics switch", () => {
  /** The members of a `Request` that read its body. */
  const BODY_MEMBERS = ['body', 'text', 'arrayBuffer', 'json', 'blob', 'formData', 'bytes', 'clone'];

  /**
   * A valid request wrapped so that every member read of it is recorded, and reading its body throws.
   *
   * @returns The wrapped request and the names of the members read of it.
   */
  function watchedRequest(): { request: Request; read: Array<string> } {
    const real = validRequest();
    const read = new Array<string>();
    const request = new Proxy(real, {
      get(target, name) {
        read.push(String(name));
        if (BODY_MEMBERS.includes(String(name))) throw new Error('the body was read');
        const value: unknown = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });
    return { request, read };
  }

  /**
   * Answer the given settings for every project.
   *
   * @param settings - The project's stored analytics settings, or `undefined` when none was ever read.
   */
  function storing(settings: ProjectAnalyticsSettings | undefined): RelayDeps['settingsFor'] {
    return async () => settings;
  }

  /** The fields of a queued event the switch and the modes decide, with the pageview's attributes. */
  function summary(queued: Array<AnalyticsEvent>): Array<Record<string, unknown>> {
    return queued.map(({ name, time, app, project, host, visitId, attributes }) => ({
      name,
      time,
      app,
      project,
      host,
      visitId,
      attributes
    }));
  }

  it('queues the pageview and the event with the switch on, and nothing with it off, answering 204 both times', async () => {
    function request(): Request {
      return post(batch([VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.menu_open)]));
    }
    const on = await call(request(), LOG_CONFIG, relay, STAMP, storing({ enabled: true }));
    expect(on.status).toBe(204);
    expect(on.queued.map(({ name }) => name)).toEqual(['pageview', 'menu_open']);

    const off = await call(request(), LOG_CONFIG, relay, STAMP, storing({ enabled: false }));
    expect(off.status).toBe(204);
    expect(off.calls).toEqual([]);
  });

  it('with the switch off, answers 204 and reads only the headers of the request, never its body', async () => {
    const { request, read } = watchedRequest();
    const enqueue = vi.fn(() => 0);
    const status = await relay(
      { request, origin: ORIGIN, stamp: STAMP },
      { config: LOG_CONFIG, settingsFor: storing({ enabled: false }), enqueue, now: () => NOW }
    );
    expect(status).toBe(204);
    expect(enqueue).not.toHaveBeenCalled();
    expect(read).toEqual(['headers']);
  });

  it('answers 403 to a cross-origin request whatever the project stores, without asking for its settings', async () => {
    const settingsFor = vi.fn(storing({ enabled: false }));
    const { status, calls } = await call(
      validRequest({ 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }),
      LOG_CONFIG,
      relay,
      STAMP,
      settingsFor
    );
    expect(status).toBe(403);
    expect(calls).toEqual([]);
    expect(settingsFor).not.toHaveBeenCalled();
  });

  it('answers a request that carries Sec-GPC without asking for the project settings', async () => {
    const settingsFor = vi.fn(storing({ enabled: true }));
    const { status, calls } = await call(validRequest({ 'sec-gpc': '1' }), LOG_CONFIG, relay, STAMP, settingsFor);
    expect(status).toBe(204);
    expect(calls).toEqual([]);
    expect(settingsFor).not.toHaveBeenCalled();
  });

  it('control: the same watched request with the switch on is read and queued', async () => {
    const { request, read } = watchedRequest();
    const enqueue = vi.fn(() => 0);
    await relay(
      { request, origin: ORIGIN, stamp: STAMP },
      { config: LOG_CONFIG, settingsFor: storing({ enabled: true }), enqueue, now: () => NOW }
    ).catch(() => undefined);
    expect(read).toContain('headers');
    expect(read.some((name) => BODY_MEMBERS.includes(name))).toBe(true);
  });

  it('treats a project whose settings were never read as off: 204, nothing queued, nothing but the headers read', async () => {
    const { request, read } = watchedRequest();
    const enqueue = vi.fn(() => 0);
    const status = await relay(
      { request, origin: ORIGIN, stamp: STAMP },
      { config: LOG_CONFIG, settingsFor: storing(undefined), enqueue, now: () => NOW }
    );
    expect(status).toBe(204);
    expect(enqueue).not.toHaveBeenCalled();
    expect(read).toEqual(['headers']);
  });

  it('drops a request with no project with 204, reading neither its settings nor its body', async () => {
    const { request, read } = watchedRequest();
    const enqueue = vi.fn(() => 0);
    const settingsFor = vi.fn(storing({ enabled: true }));
    const status = await relay(
      { request, origin: ORIGIN, stamp: undefined },
      { config: LOG_CONFIG, settingsFor, enqueue, now: () => NOW }
    );
    expect(status).toBe(204);
    expect(settingsFor).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
    expect(read).toEqual(['headers']);
  });

  it('runs the Sec-GPC and same-origin checks before the project check', async () => {
    const settingsFor = vi.fn(storing({ enabled: true }));
    const deps: RelayDeps = { config: LOG_CONFIG, settingsFor, enqueue: vi.fn(() => 0), now: () => NOW };
    const crossOrigin = validRequest({ 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' });
    expect(await relay({ request: crossOrigin, origin: ORIGIN, stamp: undefined }, deps)).toBe(403);
    const gpc = validRequest({ 'sec-gpc': '1' });
    expect(await relay({ request: gpc, origin: ORIGIN, stamp: undefined }, deps)).toBe(204);
    expect(settingsFor).not.toHaveBeenCalled();
  });

  it('stamps the events of two requests of two projects each with its own project', async () => {
    const a = await call(validRequest(), LOG_CONFIG, relay, {
      project: '00000000-0000-0000-0000-00000000000a',
      host: STAMP.host
    });
    const b = await call(validRequest(), LOG_CONFIG, relay, {
      project: '00000000-0000-0000-0000-00000000000b',
      host: STAMP.host
    });
    expect(new Set(a.queued.map(({ project }) => project))).toEqual(new Set(['00000000-0000-0000-0000-00000000000a']));
    expect(new Set(b.queued.map(({ project }) => project))).toEqual(new Set(['00000000-0000-0000-0000-00000000000b']));
  });

  describe("the request's own host", () => {
    const TENANT = 'https://t1.vaalit.example';

    /**
     * Relay a request that names its origin only by the `Origin` header, to a server serving the first tenant's host.
     * @param requestOrigin - The `Origin` header the browser sends.
     * @returns The status and whether the project's settings were asked for.
     */
    async function fromOrigin(requestOrigin: string): Promise<{ status: RelayStatus; asked: boolean }> {
      const settingsFor = vi.fn(storing({ enabled: true }));
      const request = post(
        batch([VALID_EVENTS.pageview]),
        { 'sec-fetch-site': undefined, origin: requestOrigin },
        TENANT
      );
      const status = await relay(
        { request, origin: TENANT, stamp: { project: 'P', host: 't1.vaalit.example' } },
        { config: LOG_CONFIG, settingsFor, enqueue: vi.fn(() => 0), now: () => NOW }
      );
      return { status, asked: settingsFor.mock.calls.length > 0 };
    }

    it('accepts a request from its own host', async () => {
      expect(await fromOrigin(TENANT)).toEqual({ status: 204, asked: true });
    });

    it.each(['https://t2.vaalit.example', 'http://localhost:5173'])('refuses a request from %s', async (origin) => {
      expect(await fromOrigin(origin)).toEqual({ status: 403, asked: false });
    });
  });

  it('asks for the settings of the project it was handed, and asks nothing when the provider is none', async () => {
    const settingsFor = vi.fn<RelayDeps['settingsFor']>(async () => ({}));
    await call(validRequest(), LOG_CONFIG, relay, STAMP, settingsFor);
    expect(settingsFor.mock.calls).toEqual([[STAMP.project]]);

    settingsFor.mockClear();
    await call(validRequest(), { ...LOG_CONFIG, provider: 'none' }, relay, STAMP, settingsFor);
    expect(settingsFor).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', {}],
    ['only the tracking switch', { trackEvents: false }]
  ])('a project storing %s is relayed exactly as the deployment default', async (_, settings) => {
    const { queued } = await call(validRequest(), LOG_CONFIG, relay, STAMP, storing(settings));
    expect(summary(queued)).toEqual([
      {
        name: 'pageview',
        time: NOW - VALID_EVENTS.pageview.ago,
        app: 'voter',
        ...STAMP,
        visitId: undefined,
        attributes: queued[0].attributes
      },
      {
        name: 'answer',
        time: NOW - VALID_EVENTS.answer.ago,
        app: 'voter',
        ...STAMP,
        visitId: VISIT_ID,
        attributes: { ...VALID_EVENTS.answer.attributes }
      },
      {
        name: 'menu_open',
        time: NOW - VALID_EVENTS.menu_open.ago,
        app: 'voter',
        ...STAMP,
        visitId: VISIT_ID,
        attributes: { ...VALID_EVENTS.menu_open.attributes }
      }
    ]);
    const deploymentDefault = await call(validRequest());
    expect(queued).toEqual(deploymentDefault.queued);
  });

  describe('as the provider reads the stored settings', () => {
    /**
     * The project's settings as the server's memo reads them: through the data provider, from what `get_public_app_settings` answers.
     *
     * @param analytics - The `analytics` member the function answers.
     */
    function answering(analytics: Record<string, unknown>): RelayDeps['settingsFor'] {
      const client = { rpc: vi.fn(async () => ({ data: { analytics }, error: null })) };
      const provider = createDataProvider({
        fetch: vi.fn(),
        // reason: the provider's settings read calls `rpc` alone, so a client with only that member stands in for the whole one.
        client: client as unknown as Extract<Parameters<typeof createDataProvider>[0], { client: unknown }>['client'],
        projectId: '00000000-0000-0000-0000-000000000001',
        locale: 'en',
        defaultLocale: 'en'
      });
      return async () => (await provider.getPublicAnalyticsSettings()).settings;
    }

    it.each([
      [
        'a mode answered "invalid" beside it',
        { trackEvents: true, enabled: false, consentMode: 'invalid', visitIdMode: null }
      ],
      [
        'the switch itself answered "invalid"',
        { trackEvents: true, enabled: 'invalid', consentMode: null, visitIdMode: null }
      ]
    ])('keeps nothing for a project whose stored switch is off, with %s', async (_label, analytics) => {
      const { status, calls } = await call(validRequest(), LOG_CONFIG, relay, STAMP, answering(analytics));

      expect(status).toBe(204);
      expect(calls).toEqual([]);
    });

    it('keeps the events of a project whose stored switch is on, with a mode answered "invalid" beside it (control)', async () => {
      const { queued } = await call(
        validRequest(),
        LOG_CONFIG,
        relay,
        STAMP,
        answering({ trackEvents: true, enabled: true, consentMode: 'invalid', visitIdMode: null })
      );

      expect(queued.map(({ name }) => name)).toEqual(['pageview', 'answer', 'menu_open']);
    });
  });

  describe('the modes', () => {
    /** The visit id each queued event kept, by name. */
    async function visitIds(
      config: AnalyticsConfig,
      settings: ProjectAnalyticsSettings
    ): Promise<Record<string, string | undefined>> {
      const request = post(batch([withVisitId(VALID_EVENTS.answer), withVisitId(VALID_EVENTS.menu_open)]));
      const { queued } = await call(request, config, relay, STAMP, storing(settings));
      expect(queued).toHaveLength(2);
      return Object.fromEntries(queued.map(({ name, visitId }) => [name, visitId]));
    }

    it('memory and gated, nothing stored: both events keep the visit id', async () => {
      expect(await visitIds(LOG_CONFIG, {})).toEqual({ answer: VISIT_ID, menu_open: VISIT_ID });
    });

    it("the project's visit-id mode none removes the visit id from every event", async () => {
      expect(await visitIds(LOG_CONFIG, { visitIdMode: 'none' })).toEqual({
        answer: undefined,
        menu_open: undefined
      });
    });

    it("the project's consent mode free removes the visit id from the sensitive event only", async () => {
      expect(isSensitiveEvent('answer')).toBe(true);
      expect(isSensitiveEvent('menu_open')).toBe(false);
      expect(await visitIds(LOG_CONFIG, { consentMode: 'free' })).toEqual({
        answer: undefined,
        menu_open: VISIT_ID
      });
    });

    it("the project's visit-id mode memory keeps the visit id where the deployment's is none", async () => {
      expect(await visitIds({ ...LOG_CONFIG, visitIdMode: 'none' }, { visitIdMode: 'memory' })).toEqual({
        answer: VISIT_ID,
        menu_open: VISIT_ID
      });
    });
  });
});

describe('relay: Sec-GPC', () => {
  it('answers 204 and keeps nothing for a request that carries Sec-GPC', async () => {
    expect(await reachesQueue(validRequest({ 'sec-gpc': '1' }))).toBe(false);
  });

  it('control: the same request without the header is kept', async () => {
    expect(await reachesQueue(validRequest())).toBe(true);
  });

  it('drops the pageview too, in the consent-free mode as well', async () => {
    const request = post(batch([VALID_EVENTS.pageview]), { 'sec-gpc': '1' });
    expect(await reachesQueue(request, { ...LOG_CONFIG, consentMode: 'free' })).toBe(false);
  });
});

describe('relay: the body', () => {
  it('answers the status of the same-origin JSON preamble, 403 for a cross-site request, and queues nothing', async () => {
    const { status, calls } = await call(validRequest({ 'sec-fetch-site': 'cross-site' }));
    expect(status).toBe(403);
    expect(calls).toEqual([]);
  });

  it('answers 400 for a route id that is not listed', async () => {
    const { status, calls } = await call(post(batch([VALID_EVENTS.pageview], '/no/such/route')));
    expect(status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('answers 400 for an empty event list', async () => {
    const { status, calls } = await call(post(batch([])));
    expect(status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('answers 400 for an envelope with an unknown member', async () => {
    const { status } = await call(post({ ...batch([VALID_EVENTS.pageview]), extra: 1 }));
    expect(status).toBe(400);
  });
});

describe('relay: the events it builds', () => {
  it('answers 204 and calls enqueue once, stamping each event with the clock minus its age, the app of the route and the project and host it was handed', async () => {
    const { status, calls, queued } = await call(validRequest());
    expect(status).toBe(204);
    expect(calls).toHaveLength(1);
    expect(queued.map(({ name, time, app, project, host }) => ({ name, time, app, project, host }))).toEqual([
      { name: 'pageview', time: NOW - VALID_EVENTS.pageview.ago, app: 'voter', ...STAMP },
      { name: 'answer', time: NOW - VALID_EVENTS.answer.ago, app: 'voter', ...STAMP },
      { name: 'menu_open', time: NOW - VALID_EVENTS.menu_open.ago, app: 'voter', ...STAMP }
    ]);
  });

  it('gives every event of the vocabulary the project and host it was handed', async () => {
    const samples = Object.values(VALID_EVENTS).map((event) => ('visitId' in event ? withVisitId(event) : event));
    const queued = await queuedOf(samples);
    expect(queued.map(({ name }) => name)).toEqual(samples.map(({ name }) => name));
    for (const { project, host } of queued) expect({ project, host }).toEqual(STAMP);
  });

  it('gives the events of each call the project and host of that call', async () => {
    const other: EventStamp = { project: '00000000-0000-0000-0000-0000000000c2', host: 'other.example.org' };
    const first = await call(validRequest());
    const second = await call(validRequest(), LOG_CONFIG, relay, other);
    expect(first.queued.length).toBeGreaterThan(0);
    expect(second.queued).toHaveLength(first.queued.length);
    for (const { project, host } of first.queued) expect({ project, host }).toEqual(STAMP);
    for (const { project, host } of second.queued) expect({ project, host }).toEqual(other);
  });

  it('derives the app from the envelope route id', async () => {
    const { queued } = await call(
      post(batch([VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.menu_open)], ROUTE.ContestantAppHelp))
    );
    expect(queued.map(({ app }) => app)).toEqual(['contestant', 'contestant']);
  });

  it('builds the pageview from the route id, the locale, the allowed parameters and the duration, with no id', async () => {
    const pageview = {
      ...VALID_EVENTS.pageview,
      attributes: {
        duration: 12_345,
        params: { electionTab: SAMPLE_ID, entityTab: 'candidates', entity: 'candidate', id: SAMPLE_OTHER_ID }
      }
    };
    const { queued } = await call(post(batch([pageview])));
    expect(queued).toHaveLength(1);
    expect(queued[0]).not.toHaveProperty('visitId');
    expect(queued[0].attributes).toEqual({
      routeId: VOTER_ROUTE,
      locale: 'en',
      duration: 12_300,
      params: { electionTab: SAMPLE_ID, entityTab: 'candidates', entity: 'candidate' }
    });
    expect(JSON.stringify(queued)).not.toContain(SAMPLE_OTHER_ID);
  });

  it('caps a long duration and rounds it down to the step', async () => {
    const durations = [MAX_PAGEVIEW_DURATION_MS + 12_345, 99, 0];
    const pageviews = durations.map((duration) => ({
      ...VALID_EVENTS.pageview,
      attributes: { ...VALID_EVENTS.pageview.attributes, duration }
    }));
    const { queued } = await call(post(batch(pageviews)));
    const recorded = queued.map((event) => event.attributes.duration);
    expect(recorded).toEqual([MAX_PAGEVIEW_DURATION_MS, 0, 0]);
    for (const value of recorded) expect(value % PAGEVIEW_DURATION_ROUNDING_MS).toBe(0);
  });

  it('never queues a pageview with a visit id, even when a changed client sends one', async () => {
    const { status, queued } = await call(
      post(batch([withVisitId(VALID_EVENTS.pageview), VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.answer)]))
    );
    expect(status).toBe(204);
    const pageviews = queued.filter(({ name }) => name === 'pageview');
    expect(pageviews).toHaveLength(1);
    for (const pageview of pageviews) expect(pageview).not.toHaveProperty('visitId');
  });

  it('queues the valid events of a batch with one invalid event, and logs only the count', async () => {
    const bad = { ...VALID_EVENTS.feedback_sent, attributes: { rating: 4, description: REJECTED_MARKER } };
    const { status, queued } = await call(
      post(batch([VALID_EVENTS.pageview, bad, withVisitId(VALID_EVENTS.menu_open)]))
    );
    expect(status).toBe(204);
    expect(queued.map(({ name }) => name)).toEqual(['pageview', 'menu_open']);
    expect(log.debug).toHaveBeenCalledTimes(1);
    expect(vi.mocked(log.debug).mock.calls[0][1]).toEqual({ dropped: 1 });
    expect(loggedText()).not.toContain(REJECTED_MARKER);
    expect(JSON.stringify(queued)).not.toContain(REJECTED_MARKER);
  });

  it('answers 204 and queues nothing when every event is invalid', async () => {
    const { status, calls } = await call(post(batch([{ name: 'nope', ago: 0, attributes: {} }])));
    expect(status).toBe(204);
    expect(calls).toEqual([]);
  });
});

describe('relay: the visit-id rules', () => {
  /** Every sample of the vocabulary, each that may carry one given the visit id. */
  const everyEvent = Object.values(VALID_EVENTS).map((event) => ('visitId' in event ? withVisitId(event) : event));

  /** The names of the queued events that carry a visit id. */
  function namesWithId(queued: Array<AnalyticsEvent>): Array<string> {
    return queued.filter((event) => event.visitId !== undefined).map(({ name }) => name);
  }

  it('memory and gated: an answer keeps a current visit id, and so does every event but the pageview', async () => {
    const queued = await queuedOf(everyEvent);
    expect(queued).toHaveLength(everyEvent.length);
    expect(queued.find(({ name }) => name === 'answer')?.visitId).toBe(VISIT_ID);
    expect(namesWithId(queued)).toEqual(everyEvent.map(({ name }) => name).filter((name) => name !== 'pageview'));
  });

  it('visit-id mode none: no queued event has a visit id', async () => {
    const queued = await queuedOf(everyEvent, { ...LOG_CONFIG, visitIdMode: 'none' });
    expect(queued).toHaveLength(everyEvent.length);
    expect(namesWithId(queued)).toEqual([]);
  });

  it('consent mode free: every sensitive event loses its visit id and every other event keeps it', async () => {
    const queued = await queuedOf(everyEvent, { ...LOG_CONFIG, consentMode: 'free' });
    expect(queued.find(({ name }) => name === 'answer')).not.toHaveProperty('visitId');
    expect(queued.find(({ name }) => name === 'menu_open')?.visitId).toBe(VISIT_ID);
    for (const event of queued) {
      const sensitive = isSensitiveEvent(event.name as EventName);
      expect(event.visitId === undefined).toBe(sensitive || event.name === 'pageview');
    }
  });

  it.each([
    ['older than the skew allows', NOW - MAX_VISIT_ID_SKEW_MS - 1, false],
    ['newer than the skew allows', NOW + MAX_VISIT_ID_SKEW_MS + 1, false],
    ['at the edge of the skew', NOW - MAX_VISIT_ID_SKEW_MS, true]
  ])('a visit id stamped %s is kept: %s', async (_, stampedAt, kept) => {
    const id = uuidv7(stampedAt, new Uint8Array(10).fill(0x33));
    const { queued } = await call(post(batch([withVisitId(VALID_EVENTS.menu_open, id)])));
    expect(queued).toHaveLength(1);
    expect(queued[0].visitId).toBe(kept ? id : undefined);
  });

  it('an id that is not a UUIDv7 never reaches the queue', async () => {
    const { queued } = await call(
      post(batch([withVisitId(VALID_EVENTS.menu_open, SAMPLE_OTHER_ID), VALID_EVENTS.pageview]))
    );
    expect(queued.map(({ name }) => name)).toEqual(['pageview']);
    expect(JSON.stringify(queued)).not.toContain(SAMPLE_OTHER_ID);
  });
});

describe('relay: the research fields', () => {
  /** The research fields of the batches in this block. */
  const RESEARCH = { testCondition: 'B', trackingId: 'r_123' };

  /** A batch of a pageview, an answer and a menu open, all that may carry one with the visit id, and the research fields. */
  function researchBatch(): Record<string, unknown> {
    return {
      ...batch([VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.answer), withVisitId(VALID_EVENTS.menu_open)]),
      ...RESEARCH
    };
  }

  /** The queued event named `name`. */
  function find(queued: Array<AnalyticsEvent>, name: string): AnalyticsEvent | undefined {
    return queued.find((event) => event.name === name);
  }

  it('memory and gated: every event but the pageview carries both fields', async () => {
    const { status, queued } = await call(post(researchBatch()));
    expect(status).toBe(204);
    expect(find(queued, 'answer')).toMatchObject({ ...RESEARCH, visitId: VISIT_ID });
    expect(find(queued, 'menu_open')).toMatchObject({ ...RESEARCH, visitId: VISIT_ID });
    expect(find(queued, 'pageview')).not.toHaveProperty('testCondition');
    expect(find(queued, 'pageview')).not.toHaveProperty('trackingId');
  });

  it('consent mode free: a sensitive event carries both fields and no visit id', async () => {
    const { queued } = await call(post(researchBatch()), { ...LOG_CONFIG, consentMode: 'free' });
    expect(find(queued, 'answer')).toMatchObject(RESEARCH);
    expect(find(queued, 'answer')).not.toHaveProperty('visitId');
    expect(find(queued, 'pageview')).not.toHaveProperty('trackingId');
  });

  it('consent mode free: the time of a sensitive event is rounded down to the hour, and no other time is', async () => {
    const free = await call(post(researchBatch()), { ...LOG_CONFIG, consentMode: 'free' });
    const gated = await call(post(researchBatch()), LOG_CONFIG);
    const hour = SENSITIVE_EVENT_TIME_ROUNDING_MS;
    const coarse = find(free.queued, 'answer')?.time ?? NaN;
    expect(coarse % hour).toBe(0);
    expect((find(gated.queued, 'answer')?.time ?? NaN) - coarse).toBeLessThan(hour + 60000);
    expect(find(free.queued, 'menu_open')?.time).toBe(find(gated.queued, 'menu_open')?.time);
  });

  it('visit-id mode none: both fields are carried and no visit id', async () => {
    const { queued } = await call(post(researchBatch()), { ...LOG_CONFIG, visitIdMode: 'none' });
    for (const name of ['answer', 'menu_open']) {
      expect(find(queued, name)).toMatchObject(RESEARCH);
      expect(find(queued, name)).not.toHaveProperty('visitId');
    }
    expect(find(queued, 'pageview')).not.toHaveProperty('testCondition');
  });

  it('a batch without the fields adds neither member to any event', async () => {
    const { queued } = await call(validRequest());
    expect(queued).toHaveLength(3);
    for (const event of queued) {
      expect(event).not.toHaveProperty('testCondition');
      expect(event).not.toHaveProperty('trackingId');
    }
  });

  it('a malformed tracking id refuses the body and queues nothing', async () => {
    const { status, calls } = await call(post({ ...researchBatch(), trackingId: 'a b' }));
    expect(status).toBe(400);
    expect(calls).toEqual([]);
  });
});

describe('relay: nothing of the request but the validated events crosses', () => {
  /** Requests that together hold every sample event and one rejected event, so the log path runs too, each with every planted header. */
  function plantedRequests(): Array<Request> {
    const bad = { ...VALID_EVENTS.feedback_sent, attributes: { rating: 4, description: REJECTED_MARKER } };
    const events = [
      ...Object.values(VALID_EVENTS).map((event) => ('visitId' in event ? withVisitId(event) : event)),
      bad
    ];
    const requests = inBatches(events).map((each) => post(batch(each), PLANTED_HEADERS));
    for (const { headers } of requests)
      for (const [name, value] of Object.entries(PLANTED_HEADERS)) expect(headers.get(name)).toBe(value);
    return requests;
  }

  /**
   * A deliberately leaky relay: it copies the user agent into an attribute of every event.
   *
   * @param input - The relay's input.
   * @param deps - The relay's dependencies.
   */
  function leakyRelay(input: RelayInput, deps: RelayDeps): Promise<RelayStatus> {
    return relay(input, {
      ...deps,
      enqueue: (events) =>
        deps.enqueue(
          events.map((event) => ({
            ...event,
            attributes: { ...event.attributes, agent: input.request.headers.get('user-agent') }
          }))
        )
    });
  }

  it('queues and logs none of the planted values', async () => {
    const outcomes = await Promise.all(plantedRequests().map((request) => call(request)));
    for (const { status } of outcomes) expect(status).toBe(204);
    const queued = outcomes.flatMap((outcome) => outcome.queued);
    expect(queued).toHaveLength(Object.keys(VALID_EVENTS).length);
    expect(log.debug).toHaveBeenCalled();
    expect(plantedValuesIn(`${JSON.stringify(queued)}\n${loggedText()}`)).toEqual([]);
  });

  it('control: a relay that copies the user agent is reported by the same detector', async () => {
    const { queued } = await call(plantedRequests()[0], LOG_CONFIG, leakyRelay);
    expect(plantedValuesIn(`${JSON.stringify(queued)}\n${loggedText()}`)).toContain(PLANTED_HEADERS['user-agent']);
  });
});

describe('relay: the stamp across requests that share one batch', () => {
  /** Two projects, each served on its own origin. */
  const PROJECT_A = { project: '00000000-0000-0000-0000-00000000000a', origin: 'https://a.vaa.example.org' };
  const PROJECT_B = { project: '00000000-0000-0000-0000-00000000000b', origin: 'https://b.vaa.example.org' };

  /** The requests of one run, interleaved so that a batch-wide value cannot match every item. */
  const REQUESTS = [PROJECT_A, PROJECT_B, PROJECT_A];

  /** The events each request carries: a pageview and one other event. */
  const EVENTS_PER_REQUEST = [VALID_EVENTS.pageview, withVisitId(VALID_EVENTS.menu_open)];

  /** The project and host a destination received for one event. */
  type Received = { project: unknown; host: unknown };

  /** The stamp of each event of the run, in the order the requests were made. */
  const OWN_STAMPS: Array<Received> = REQUESTS.flatMap(({ project, origin }) =>
    EVENTS_PER_REQUEST.map(() => ({ project, host: new URL(origin).host }))
  );

  /** A provider with a recording output, and what that output received for each event. */
  type Destination = { provider: AnalyticsProvider; received: () => Array<Received> };

  /**
   * Read the stamp out of what a provider wrote for one event.
   *
   * @param written - The properties of a PostHog item or the attributes of a log record.
   */
  function stampOf(written: Record<string, unknown>): Received {
    return { project: written['openvaa.project'], host: written['openvaa.host'] };
  }

  /** The PostHog provider in front of a recording `fetch`. Its output must be one request, so the events shared a batch. */
  function postHogDestination(): Destination {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 200 }));
    let ids = 0;
    const provider = createPostHogProvider({
      host: 'https://posthog.example',
      key: 'phc_test',
      fetch,
      randomId: () => `random-${++ids}`
    });
    return {
      provider,
      received: () => {
        expect(fetch).toHaveBeenCalledTimes(1);
        const body: { batch: Array<{ properties: Record<string, unknown> }> } = JSON.parse(
          String(fetch.mock.calls[0][1]?.body)
        );
        return body.batch.map(({ properties }) => stampOf(properties));
      }
    };
  }

  /** The log provider in front of a recording `write`. */
  function logDestination(): Destination {
    const write = vi.fn<(line: string) => void>();
    return {
      provider: createLogProvider({ write }),
      received: () =>
        write.mock.calls.map(([line]) =>
          stampOf((JSON.parse(line) as { attributes: Record<string, unknown> }).attributes)
        )
    };
  }

  /**
   * The two-project detector: run a relay for each request in turn, each with its own project and origin, flush the one queue once, and report what the destination received for each event.
   *
   * @param run - The relay or a variant of it.
   * @param destination - The provider the queue flushes to, and its recorded output.
   * @param wrap - Wraps the provider in a variant of it.
   * @returns The project and host received for each event, in order.
   */
  async function stampsReceived(
    run: Relay,
    { provider, received }: Destination,
    wrap: (provider: AnalyticsProvider) => AnalyticsProvider = (inner) => inner
  ): Promise<Array<Received>> {
    const capture = vi.spyOn(provider, 'capture');
    const queue = createQueue({ provider: wrap(provider), flushIntervalMs: 60_000 });
    for (const { project, origin } of REQUESTS) {
      const request = post(batch(EVENTS_PER_REQUEST), { 'sec-fetch-site': undefined, origin }, origin);
      const status = await run(
        { request, origin, stamp: { project, host: new URL(origin).host } },
        { config: LOG_CONFIG, settingsFor: nothingStored, now: () => NOW, enqueue: queue.enqueue }
      );
      expect(status).toBe(204);
    }
    await queue.flush();
    queue.stop();
    expect(capture).toHaveBeenCalledTimes(1);
    return received();
  }

  /**
   * A relay that queues its events with the project and host blanked.
   *
   * @param input - The relay's input.
   * @param deps - The relay's dependencies.
   */
  function unstampedRelay(input: RelayInput, deps: RelayDeps): Promise<RelayStatus> {
    return relay(input, {
      ...deps,
      enqueue: (events) => deps.enqueue(events.map((event) => ({ ...event, project: '', host: '' })))
    });
  }

  /**
   * A provider that writes the project and host of the last event of a batch on every event of it.
   *
   * @param provider - The provider it hands the batch to.
   */
  function stampingPerBatch(provider: AnalyticsProvider): AnalyticsProvider {
    return {
      name: provider.name,
      capture: (events) => {
        const { project, host } = events[events.length - 1];
        return provider.capture(events.map((event) => ({ ...event, project, host })));
      }
    };
  }

  describe.each([
    ['the PostHog provider', postHogDestination],
    ['the log provider', logDestination]
  ])('through %s', (_, destination) => {
    it('every event arrives with the project and host of its own request', async () => {
      expect(await stampsReceived(relay, destination())).toEqual(OWN_STAMPS);
    });

    it('control: a relay that queues events without the stamp is reported by the same detector', async () => {
      expect(await stampsReceived(unstampedRelay, destination())).toEqual(
        OWN_STAMPS.map(() => ({ project: '', host: '' }))
      );
    });

    it('control: a provider that stamps a batch with one value is reported by the same detector', async () => {
      const [last] = OWN_STAMPS.slice(-1);
      expect(new Set(OWN_STAMPS.map(({ project }) => project)).size).toBeGreaterThan(1);
      expect(await stampsReceived(relay, destination(), stampingPerBatch)).toEqual(OWN_STAMPS.map(() => last));
    });
  });
});

describe('relay: a project or host the browser sends', () => {
  /** Values a browser could send under the names of the stamp. */
  const FORGED = { 'openvaa.project': 'zz9plural-forged-project', 'openvaa.host': 'zz9plural-forged-host' };

  /**
   * The forged-value detector: post one valid event and one whose attributes carry the forged values, and report where those values went.
   *
   * @param run - The relay or a variant of it.
   * @returns The status, the queued events, and the forged values found in the queued events or in any logger or console call.
   */
  async function forgedValueOutcome(
    run: Relay
  ): Promise<Pick<Outcome, 'status' | 'queued'> & { found: Array<string> }> {
    const valid = withVisitId(VALID_EVENTS.menu_open);
    const forged = { ...valid, attributes: { ...valid.attributes, ...FORGED } };
    const { status, queued } = await call(post(batch([valid, forged])), LOG_CONFIG, run);
    const text = `${JSON.stringify(queued)}\n${loggedText()}`;
    return { status, queued, found: Object.values(FORGED).filter((value) => text.includes(value)) };
  }

  /**
   * A relay that queues every event with the forged values as its project and host.
   *
   * @param input - The relay's input.
   * @param deps - The relay's dependencies.
   */
  function forgingRelay(input: RelayInput, deps: RelayDeps): Promise<RelayStatus> {
    return relay(input, {
      ...deps,
      enqueue: (events) =>
        deps.enqueue(
          events.map((event) => ({ ...event, project: FORGED['openvaa.project'], host: FORGED['openvaa.host'] }))
        )
    });
  }

  it('drops the event that carries them as attributes and queues the valid one with the stamp it was handed', async () => {
    const { status, queued, found } = await forgedValueOutcome(relay);
    expect(status).toBe(204);
    expect(queued.map(({ name, project, host }) => ({ name, project, host }))).toEqual([
      { name: 'menu_open', ...STAMP }
    ]);
    expect(found).toEqual([]);
  });

  it('control: a relay that stamps events with the forged values is reported by the same detector', async () => {
    const { found } = await forgedValueOutcome(forgingRelay);
    expect(found).toEqual(Object.values(FORGED));
  });

  it.each(Object.entries(FORGED))(
    'answers 400 and queues nothing for an envelope with the member %s',
    async (name, value) => {
      const { status, calls } = await call(post({ ...batch([VALID_EVENTS.pageview]), [name]: value }));
      expect(status).toBe(400);
      expect(calls).toEqual([]);
    }
  );

  it('control: the same envelope without such a member is queued', async () => {
    const { status, queued } = await call(post(batch([VALID_EVENTS.pageview])));
    expect(status).toBe(204);
    expect(queued.map(({ name }) => name)).toEqual(['pageview']);
  });
});

describe('relay: it never waits for the provider', () => {
  it('answers 204 while the provider behind the queue has not resolved', async () => {
    expect(await answersBeforeProviderResolves(() => relay)).toBe(true);
  });

  it('control: a variant that awaits the provider is detected by the same assertion', async () => {
    function awaitingRelay(provider: AnalyticsProvider): Relay {
      return async (input, deps) => {
        let handed: ReadonlyArray<AnalyticsEvent> = [];
        const status = await relay(input, {
          ...deps,
          enqueue: (events) => {
            handed = events;
            return deps.enqueue(events);
          }
        });
        await provider.capture(handed);
        return status;
      };
    }
    expect(await answersBeforeProviderResolves(awaitingRelay)).toBe(false);
  });
});
