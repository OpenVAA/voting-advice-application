/**
 * The analytics runtime: only a PostHog deployment queues client error events, through the one queue the runtime builds, and every usage request is handed to the relay with its own project and host.
 *
 * The runtime builds its provider and queue when the module loads, so each case loads a fresh copy with the configuration, the providers and the queue replaced.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RELAY_PATH } from '#lib/analytics/constants.ts';
import { VALID_EVENTS, VALID_EXCEPTION_EVENT } from '#lib/analytics/events.fixtures.ts';
import { ROUTE } from '#lib/routes/route.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { AnalyticsConfig } from './config';
import type { RelayDeps, RelayInput } from './relay';

/** A client error event. */
const EVENT = VALID_EXCEPTION_EVENT;

const enqueue = vi.fn((events: ReadonlyArray<AnalyticsEvent>) => events.length);
const createQueue = vi.fn(() => ({ enqueue, flush: vi.fn(), size: vi.fn(), stop: vi.fn() }));

/**
 * Load a fresh runtime under the given provider.
 *
 * @param provider - The configured analytics provider.
 */
async function loadRuntime(provider: AnalyticsConfig['provider']) {
  const config: AnalyticsConfig = {
    provider,
    consentMode: 'gated',
    visitIdMode: 'memory',
    flushIntervalMs: 2000,
    researchPriorConsent: false,
    ...(provider === 'posthog' ? { posthog: { host: 'https://posthog.example', key: 'k' } } : {})
  };
  vi.doMock('./env', () => ({ analyticsConfig: config }));
  vi.doMock('./providers', () => ({ createProvider: vi.fn(() => ({ name: provider, capture: vi.fn() })) }));
  vi.doMock('./queue', () => ({ createQueue, registerShutdownFlush: vi.fn() }));
  return import('./runtime');
}

beforeEach(() => {
  vi.resetModules();
  enqueue.mockClear();
  createQueue.mockClear();
});

afterEach(() => {
  vi.doUnmock('./env');
  vi.doUnmock('./providers');
  vi.doUnmock('./queue');
  vi.doUnmock('./stamp');
  vi.doUnmock('./relay');
  vi.doUnmock('./projectAnalytics');
});

describe('enqueueClientErrorEvents', () => {
  it('queues the events through the one queue when the provider is posthog', async () => {
    const { enqueueClientErrorEvents } = await loadRuntime('posthog');
    expect(enqueueClientErrorEvents([EVENT])).toBe(1);
    expect(enqueue).toHaveBeenCalledExactlyOnceWith([EVENT]);
    expect(createQueue).toHaveBeenCalledTimes(1);
  });

  it('keeps nothing when the provider is log', async () => {
    const { enqueueClientErrorEvents } = await loadRuntime('log');
    expect(enqueueClientErrorEvents([EVENT])).toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('keeps nothing and builds no queue when the provider is none', async () => {
    const { enqueueClientErrorEvents } = await loadRuntime('none');
    expect(enqueueClientErrorEvents([EVENT])).toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
    expect(createQueue).not.toHaveBeenCalled();
  });
});

describe('handleUsageRequest', () => {
  const ORIGIN = 'https://vaa.example.org';
  const STAMP_A = { project: '00000000-0000-0000-0000-00000000000a', host: 'a.vaa.example.org' };
  const STAMP_B = { project: '00000000-0000-0000-0000-00000000000b', host: 'b.vaa.example.org' };

  it("asks for the stamp of each request's own project and hands the relay that request's project and host", async () => {
    const requestStamp = vi.fn().mockReturnValueOnce(STAMP_A).mockReturnValueOnce(STAMP_B);
    const relay = vi.fn<(input: RelayInput) => Promise<number>>(async () => 204);
    vi.doMock('./stamp', () => ({ requestStamp }));
    vi.doMock('./relay', () => ({ relay }));
    const { handleUsageRequest } = await loadRuntime('log');

    expect(
      await handleUsageRequest(new Request(`${ORIGIN}/api/usage`, { method: 'POST' }), ORIGIN, STAMP_A.project)
    ).toBe(204);
    expect(
      await handleUsageRequest(new Request(`${ORIGIN}/api/usage`, { method: 'POST' }), ORIGIN, STAMP_B.project)
    ).toBe(204);

    expect(requestStamp.mock.calls).toEqual([
      [STAMP_A.project, ORIGIN],
      [STAMP_B.project, ORIGIN]
    ]);
    expect(relay.mock.calls.map(([{ stamp }]) => stamp)).toEqual([STAMP_A, STAMP_B]);
  });

  it("hands the relay the process's memo of each project's analytics settings", async () => {
    const settingsFor = vi.fn<RelayDeps['settingsFor']>(async () => ({}));
    const relay = vi.fn<(input: RelayInput, deps: RelayDeps) => Promise<number>>(async () => 204);
    vi.doMock('./stamp', () => ({ requestStamp: () => STAMP_A }));
    vi.doMock('./relay', () => ({ relay }));
    vi.doMock('./projectAnalytics', () => ({ projectAnalytics: { settingsFor } }));
    const { handleUsageRequest } = await loadRuntime('log');

    await handleUsageRequest(new Request(`${ORIGIN}/api/usage`, { method: 'POST' }), ORIGIN, STAMP_A.project);

    expect(relay).toHaveBeenCalledTimes(1);
    expect(relay.mock.calls[0][1].settingsFor).toBe(settingsFor);
  });

  it('queues the events of two usage requests of projects A and B each stamped with its own project', async () => {
    vi.doMock('./projectAnalytics', () => ({ projectAnalytics: { settingsFor: async () => ({}) } }));
    const { handleUsageRequest } = await loadRuntime('log');

    /** A same-origin batch with one pageview. */
    function usage(): Request {
      return new Request(`${ORIGIN}${RELAY_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
        body: JSON.stringify({
          routeId: ROUTE.Questions,
          locale: 'en',
          usage: 'public',
          events: [VALID_EVENTS.pageview]
        })
      });
    }
    expect(await handleUsageRequest(usage(), ORIGIN, STAMP_A.project)).toBe(204);
    expect(await handleUsageRequest(usage(), ORIGIN, STAMP_B.project)).toBe(204);

    expect(enqueue.mock.calls.map(([events]) => events.map(({ project }) => project))).toEqual([
      [STAMP_A.project],
      [STAMP_B.project]
    ]);
  });
});
