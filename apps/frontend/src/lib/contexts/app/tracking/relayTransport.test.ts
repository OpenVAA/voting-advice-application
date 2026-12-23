import { afterEach, describe, expect, it, vi } from 'vitest';
import { RELAY_PATH } from '#lib/analytics/constants.ts';
import { sendBatch } from './relayTransport';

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
});
