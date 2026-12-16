/**
 * The relay transport: one keepalive post per batch, and a post that fails is dropped silently.
 *
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELAY_PATH } from '#lib/analytics/constants.ts';
import { sendBatch } from './relayTransport';

const reporter = vi.hoisted(() => ({ installClientErrorReporter: vi.fn(), reportNavigationError: vi.fn() }));
vi.mock('#lib/clientErrors/reporter.ts', () => reporter);

describe('sendBatch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts the body to the relay path', () => {
    const fetchStub = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchStub);
    const body = '{"routeId":"/(voters)","locale":"en","events":[]}';

    sendBatch(body);

    expect(fetchStub).toHaveBeenCalledTimes(1);
    const [url, init] = fetchStub.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(RELAY_PATH);
    expect(init.body).toBe(body);
  });

  // The relay is a tenant route, so on a central-host page the resolution handle answers it 404.
  it.each([
    ['answered 404', () => Promise.resolve(new Response(null, { status: 404 }))],
    ['rejected', () => Promise.reject(new TypeError('Failed to fetch'))]
  ])('drops a post %s silently, reporting no client error', async (_kind, answer) => {
    // A plain function, not `vi.fn`: a spy attaches its own handler to the promise it returns, which would hide an unhandled rejection.
    let calls = 0;
    vi.stubGlobal('fetch', () => {
      calls += 1;
      return answer();
    });
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      expect(() => sendBatch('{}')).not.toThrow();
      await new Promise((settle) => setTimeout(settle, 0));
      expect(unhandled).not.toHaveBeenCalled();
      expect(calls).toBe(1);
      expect(reporter.reportNavigationError).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
