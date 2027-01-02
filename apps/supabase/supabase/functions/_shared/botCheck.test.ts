import { describe, expect, it, vi } from 'vitest';
import { BOT_CHECK_VERIFY_URL, botCheckOf } from './botCheck.ts';

function provider(answer: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(answer), { status })) as unknown as typeof fetch;
}

describe('botCheckOf', () => {
  it('is off while the secret is unset', () => {
    expect(botCheckOf(undefined)).toBeUndefined();
    expect(botCheckOf('')).toBeUndefined();
  });

  it('passes a token the provider accepts, and names the secret, the token and the address', async () => {
    const request = provider({ success: true });
    expect(await botCheckOf('s3cret', request)!('token', '203.0.113.7')).toBe('passed');
    const [url, init] = vi.mocked(request).mock.calls[0];
    expect(url).toBe(BOT_CHECK_VERIFY_URL);
    expect(Object.fromEntries(init!.body as URLSearchParams)).toEqual({
      secret: 's3cret',
      response: 'token',
      remoteip: '203.0.113.7'
    });
  });

  it('leaves the address out when it is not known', async () => {
    const request = provider({ success: true });
    await botCheckOf('s3cret', request)!('token');
    expect((vi.mocked(request).mock.calls[0][1]!.body as URLSearchParams).has('remoteip')).toBe(false);
  });

  it('fails a token the provider refuses', async () => {
    expect(await botCheckOf('s', provider({ success: false, 'error-codes': ['timeout-or-duplicate'] }))!('t')).toBe(
      'failed'
    );
  });

  it.each([undefined, null, '', 7, 'x'.repeat(2049)])('fails %j without asking the provider', async (token) => {
    const request = provider({ success: true });
    expect(await botCheckOf('s', request)!(token)).toBe('failed');
    expect(request).not.toHaveBeenCalled();
  });

  it('admits nobody when the provider cannot be asked', async () => {
    expect(await botCheckOf('s', provider({}, 500))!('t')).toBe('unavailable');
    const broken = vi.fn(async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    expect(await botCheckOf('s', broken)!('t')).toBe('unavailable');
  });
});
