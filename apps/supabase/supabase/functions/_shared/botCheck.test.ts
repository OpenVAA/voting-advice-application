import { describe, expect, it, vi } from 'vitest';
import { BOT_CHECK_VERIFY_URL, botCheckOf } from './botCheck.ts';

function provider(answer: unknown, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(answer), { status })) as unknown as typeof fetch;
}

describe('botCheckOf', () => {
  it('is off while the secret is unset', () => {
    expect(botCheckOf(undefined, vi.fn())).toBeUndefined();
    expect(botCheckOf('', vi.fn())).toBeUndefined();
  });

  it('passes a token the provider accepts, and names the secret, the token and the address', async () => {
    const request = provider({ success: true });
    expect(await botCheckOf('s3cret', vi.fn(), request)!('token', '203.0.113.7')).toBe('passed');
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
    await botCheckOf('s3cret', vi.fn(), request)!('token');
    expect((vi.mocked(request).mock.calls[0][1]!.body as URLSearchParams).has('remoteip')).toBe(false);
  });

  it('fails a token the provider refuses', async () => {
    expect(
      await botCheckOf('s', vi.fn(), provider({ success: false, 'error-codes': ['timeout-or-duplicate'] }))!('t')
    ).toBe('failed');
  });

  it.each([undefined, null, '', 7, 'x'.repeat(2049)])('fails %j without asking the provider', async (token) => {
    const request = provider({ success: true });
    expect(await botCheckOf('s', vi.fn(), request)!(token)).toBe('failed');
    expect(request).not.toHaveBeenCalled();
  });

  it.each(['missing-input-secret', 'invalid-input-secret', 'internal-error'])(
    'admits nobody, and logs the cause, when the provider answers %s',
    async (code) => {
      const log = vi.fn();
      const request = provider({ success: false, 'error-codes': ['invalid-input-response', code] });
      expect(await botCheckOf('s', log, request)!('t', '203.0.113.7')).toBe('unavailable');
      expect(log).toHaveBeenCalledExactlyOnceWith('the bot check could not be made', { code, status: 200 });
    }
  );

  it('admits nobody when the provider cannot be asked, and logs the status or the failure', async () => {
    const log = vi.fn();
    expect(await botCheckOf('s', log, provider({ 'error-codes': ['bad-request'] }, 500))!('t')).toBe('unavailable');
    expect(log).toHaveBeenLastCalledWith('the bot check could not be made', { code: 'bad-request', status: 500 });
    const broken = vi.fn(async () => {
      throw new TypeError('no route for token t');
    }) as unknown as typeof fetch;
    expect(await botCheckOf('s', log, broken)!('t')).toBe('unavailable');
    expect(log).toHaveBeenLastCalledWith('the bot check could not be made', { name: 'TypeError' });
  });

  it('logs nothing for a token the provider accepts or refuses', async () => {
    const log = vi.fn();
    await botCheckOf('s', log, provider({ success: true }))!('t');
    await botCheckOf('s', log, provider({ success: false, 'error-codes': ['invalid-input-response'] }))!('t');
    expect(log).not.toHaveBeenCalled();
  });
});
