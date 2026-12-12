/**
 * The analytics runtime's client error queue: only a PostHog deployment queues client error events, through the one queue the runtime builds.
 *
 * The runtime builds its provider and queue when the module loads, so each case loads a fresh copy with the configuration, the providers and the queue replaced.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VALID_EXCEPTION_EVENT } from '#lib/analytics/events.fixtures.ts';
import type { AnalyticsEvent } from '#lib/analytics/analyticsEvent.type.ts';
import type { AnalyticsConfig } from './config';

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
