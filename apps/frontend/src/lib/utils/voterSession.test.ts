import { configureLogger } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { admitVoterSession } from './voterSession';
import type { LogRecord } from '@openvaa/app-shared';

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);
afterEach(() => fetchMock.mockReset());

/** Run `call` with the logger capturing, and answer its result with the records it wrote. */
async function withCapturedLogs<TResult>(call: () => Promise<TResult>) {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    return { result: await call(), records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

describe('admitVoterSession', () => {
  it.each([true, false])('answers what the server says: %s', async (admitted) => {
    fetchMock.mockResolvedValue(Response.json({ admitted }));
    await expect(admitVoterSession()).resolves.toBe(admitted);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      '/api/voter-session',
      expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) })
    );
  });

  it.each([
    ['refused', () => Promise.resolve(new Response(null, { status: 500 }))],
    ['abandoned', () => Promise.reject(new DOMException('signal timed out', 'TimeoutError'))]
  ])('lets the visit in when the call is %s, and logs it', async (_, answer) => {
    fetchMock.mockImplementation(answer);
    const { result, records } = await withCapturedLogs(admitVoterSession);
    expect(result).toBe(true);
    expect(records).toHaveLength(1);
  });
});
