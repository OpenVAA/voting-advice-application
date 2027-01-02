import { describe, expect, it, vi } from 'vitest';
import { isNetworkAddress, signInForVisitor } from './signIn';
import type { AuthAnswer } from './signIn';

const SECRET = 'server-secret-fixture-0123456789';
/** The credential the frontend server derives from {@link SECRET}. */
const CREDENTIAL = 'AuPqKxc9AlaT7-NO0KB5Il_zjgrvreiwz-ibflzAZMY';
const CREDENTIALS = { email: 'a@example.com', password: 'a-password' };
const TOKENS: AuthAnswer = { ok: true, accessToken: 'access', refreshToken: 'refresh' };

function deps(over: Partial<Parameters<typeof signInForVisitor>[0]> = {}) {
  return {
    presented: CREDENTIAL as string | null,
    secret: SECRET as string | undefined,
    readBody: vi.fn(async (): Promise<unknown> => ({ ...CREDENTIALS, visitor_address: '203.0.113.7' })),
    signIn: vi.fn(async (): Promise<AuthAnswer> => TOKENS),
    log: vi.fn(),
    ...over
  };
}

describe('signInForVisitor', () => {
  it('answers the tokens of a sign-in counted against the address the server named', async () => {
    const d = deps();
    await expect(signInForVisitor(d)).resolves.toEqual({
      status: 200,
      body: { access_token: 'access', refresh_token: 'refresh' }
    });
    expect(d.signIn).toHaveBeenCalledExactlyOnceWith(CREDENTIALS, '203.0.113.7');
    expect(d.log).not.toHaveBeenCalled();
  });

  it.each([null, '', 'another-secret', SECRET, 'qB5dU-q2lMsWB7UhzdDuTozcgdqkUVLt7Zjy2Fof7_k'])(
    'refuses the credential %j before it reads the body',
    async (presented) => {
      const d = deps({ presented });
      await expect(signInForVisitor(d)).resolves.toEqual({ status: 401, body: { status: 'unauthorized' } });
      expect(d.readBody).not.toHaveBeenCalled();
      expect(d.signIn).not.toHaveBeenCalled();
    }
  );

  it('signs nobody in while the secret is unset', async () => {
    const d = deps({ secret: undefined });
    await expect(signInForVisitor(d)).resolves.toEqual({ status: 500, body: { status: 'internal' } });
    expect(d.signIn).not.toHaveBeenCalled();
  });

  it.each([null, [], {}, { email: 'a@example.com' }, { email: '', password: 'p' }, { email: 1, password: 'p' }])(
    'signs nobody in for the body %j',
    async (body) => {
      const d = deps({ readBody: vi.fn(async () => body) });
      await expect(signInForVisitor(d)).resolves.toEqual({ status: 400, body: { status: 'bad-request' } });
      expect(d.signIn).not.toHaveBeenCalled();
    }
  );

  it.each([undefined, 'unknown', '203.0.113.7, 10.0.0.1', '999.1.1.1'])(
    'forwards no address for %j, and says so',
    async (visitor_address) => {
      const d = deps({ readBody: vi.fn(async () => ({ ...CREDENTIALS, visitor_address })) });
      await expect(signInForVisitor(d)).resolves.toMatchObject({ status: 200 });
      expect(d.signIn).toHaveBeenCalledExactlyOnceWith(CREDENTIALS, undefined);
      expect(d.log).toHaveBeenCalledExactlyOnceWith('no visitor address: the sign-in is counted against this function');
    }
  );

  it.each([
    [400, 400, 'invalid-credentials'],
    [429, 429, 'rate-limited'],
    [500, 500, 'internal'],
    [undefined, 500, 'internal']
  ] as const)('answers an auth refusal of %j as %i %s', async (authStatus, status, word) => {
    const d = deps({ signIn: vi.fn(async (): Promise<AuthAnswer> => ({ ok: false, status: authStatus })) });
    await expect(signInForVisitor(d)).resolves.toEqual({ status, body: { status: word } });
  });

  it('logs a failure without the address or the password', async () => {
    const d = deps({
      signIn: vi.fn(async (): Promise<AuthAnswer> => {
        throw new Error(`no route for ${CREDENTIALS.email} ${CREDENTIALS.password}`);
      })
    });
    await expect(signInForVisitor(d)).resolves.toEqual({ status: 500, body: { status: 'internal' } });
    const written = JSON.stringify(d.log.mock.calls);
    expect(written).not.toContain(CREDENTIALS.email);
    expect(written).not.toContain(CREDENTIALS.password);
  });
});

describe('isNetworkAddress', () => {
  it.each(['203.0.113.7', '::1', '2001:db8::1', '2001:db8:0:0:0:0:0:1'])('accepts %s', (value) => {
    expect(isNetworkAddress(value)).toBe(true);
  });

  it.each(['', 'localhost', '1.2.3', '1.2.3.256', '1::2::3', 'a b', 7, null])('refuses %j', (value) => {
    expect(isNetworkAddress(value)).toBe(false);
  });
});
