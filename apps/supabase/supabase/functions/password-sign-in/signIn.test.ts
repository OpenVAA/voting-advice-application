import { describe, expect, it, vi } from 'vitest';
import { networkAddressOf, signInForVisitor, visitorClientOptions } from './signIn';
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

describe('signInForVisitor with the bot check on', () => {
  it('signs in when the token passes, checked for the visitor address', async () => {
    const botCheck = vi.fn(async () => 'passed' as const);
    const d = deps({
      botCheck,
      readBody: vi.fn(async () => ({ ...CREDENTIALS, visitor_address: '203.0.113.7', bot_check_token: 'token' }))
    });
    expect((await signInForVisitor(d)).status).toBe(200);
    expect(botCheck).toHaveBeenCalledExactlyOnceWith('token', '203.0.113.7');
  });

  it.each([
    ['failed', 422, 'bot-check-failed'],
    ['unavailable', 503, 'bot-check-unavailable']
  ] as const)('asks the auth service nothing when the check is %s', async (result, status, word) => {
    const d = deps({ botCheck: vi.fn(async () => result) });
    await expect(signInForVisitor(d)).resolves.toEqual({ status, body: { status: word } });
    expect(d.signIn).not.toHaveBeenCalled();
  });
});

describe('visitorClientOptions', () => {
  it('names the visitor address to the auth service', () => {
    expect(visitorClientOptions('203.0.113.7')).toEqual({ global: { headers: { 'Sb-Forwarded-For': '203.0.113.7' } } });
  });

  it('names no address when none is known', () => {
    expect(visitorClientOptions(undefined)).toEqual({});
  });
});

describe('networkAddressOf', () => {
  it.each([
    '203.0.113.7',
    '0.0.0.0',
    '::',
    '::1',
    '2001:db8::1',
    '2001:db8:0:0:0:0:0:1',
    '1:2:3:4:5:6:7::',
    '64:ff9b::192.0.2.1'
  ])('gives %s as it is', (value) => {
    expect(networkAddressOf(value)).toBe(value);
  });

  it.each(['::ffff:203.0.113.7', '::FFFF:203.0.113.7'])('gives %s in its IPv4 form', (value) => {
    expect(networkAddressOf(value)).toBe('203.0.113.7');
  });

  it.each([
    '',
    'localhost',
    '1.2.3',
    '1.2.3.256',
    '01.2.3.4',
    '1::2::3',
    ':::',
    '2001:db8:12345::1',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7:8::',
    '::ffff:1.2.3.256',
    '::1.2.3',
    'fe80::1%eth0',
    'a b',
    7,
    null
  ])('refuses %j', (value) => {
    expect(networkAddressOf(value)).toBeUndefined();
  });
});
