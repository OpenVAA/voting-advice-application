import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkCode } from './accountAccessClient';

const RUNTIME_REFUSAL = { code: 'Internal Server Error', message: 'Request failed due to an internal server error' };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('accountAccessClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubEnv('SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable-key');
    vi.stubGlobal('fetch', fetchMock);
  });

  it("answers the second request's answer when the edge runtime refused the first before any worker ran it", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(500, RUNTIME_REFUSAL))
      .mockResolvedValueOnce(jsonResponse(200, { status: 'unknown' }));

    const answer = await checkCode({ projectId: 'project', code: 'ABCD' });

    expect(answer).toStrictEqual({ status: 200, body: { status: 'unknown' } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]).toStrictEqual(fetchMock.mock.calls[0]);
  });

  it('answers a second refusal as it came, and sends no third request', async () => {
    fetchMock.mockImplementation(async () => jsonResponse(500, RUNTIME_REFUSAL));

    const answer = await checkCode({ projectId: 'project', code: 'ABCD' });

    expect(answer).toStrictEqual({ status: 500, body: RUNTIME_REFUSAL });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("answers the function's own error status as it came, with one request", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { error: 'internal' }));

    const answer = await checkCode({ projectId: 'project', code: 'ABCD' });

    expect(answer).toStrictEqual({ status: 500, body: { error: 'internal' } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
