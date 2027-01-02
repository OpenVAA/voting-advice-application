import { describe, expect, it, vi } from 'vitest';
import { SupabaseSessionWriter } from './supabaseSessionWriter';
import type { SignInTokenType } from '../../../base/sessionWriter.type';
import type { SessionClient } from './supabaseSessionWriter';

/** A writer over a client whose auth and function calls are the given fakes. */
function writerOver(auth: Record<string, unknown>, invoke: unknown = vi.fn()) {
  return new SupabaseSessionWriter({ auth, functions: { invoke } } as unknown as SessionClient);
}

/** What the auth client answers for a failed call. */
function authError(fields: { status?: number; code?: string }) {
  return { name: 'AuthApiError', message: 'refused', ...fields };
}

describe('SupabaseSessionWriter', () => {
  it('ends the session of this browser alone', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    await expect(writerOver({ signOut }).signOut()).resolves.toEqual({ error: null });
    expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });

  it("answers a failure with the error's name, message and status", async () => {
    const signInWithPassword = vi.fn(async () => ({
      error: authError({ status: 429, code: 'over_request_rate_limit' })
    }));
    const credentials = { email: 'a@example.com', password: 'secret' };
    await expect(writerOver({ signInWithPassword }).signInWithPassword(credentials)).resolves.toEqual({
      error: { name: 'AuthApiError', message: 'refused', status: 429 }
    });
    expect(signInWithPassword).toHaveBeenCalledExactlyOnceWith(credentials);
  });

  describe('a sign-in a server makes for a visitor', () => {
    const credentials = { email: 'a@example.com', password: 'secret' };
    const visitor = { serverCredential: 'credential', address: '203.0.113.7' };
    function refusal(status: number) {
      return { data: null, error: { context: new Response('{}', { status }) } };
    }

    it('takes the session the function answers', async () => {
      const invoke = vi.fn(async () => ({ data: { access_token: 'access', refresh_token: 'refresh' }, error: null }));
      const setSession = vi.fn(async () => ({ error: null }));
      const signInWithPassword = vi.fn();
      const writer = writerOver({ setSession, signInWithPassword }, invoke);
      await expect(writer.signInWithPassword({ ...credentials, visitor })).resolves.toEqual({ error: null });
      expect(invoke).toHaveBeenCalledExactlyOnceWith('password-sign-in', {
        headers: { 'x-identity-callback-secret': 'credential' },
        body: { ...credentials, visitor_address: '203.0.113.7' },
        timeout: 10_000
      });
      expect(setSession).toHaveBeenCalledExactlyOnceWith({ access_token: 'access', refresh_token: 'refresh' });
      expect(signInWithPassword).not.toHaveBeenCalled();
    });

    it.each([400, 429])('answers the refusal %i and does not sign in directly', async (status) => {
      const signInWithPassword = vi.fn();
      const writer = writerOver({ signInWithPassword }, async () => refusal(status));
      await expect(writer.signInWithPassword({ ...credentials, visitor })).resolves.toMatchObject({
        error: { status }
      });
      expect(signInWithPassword).not.toHaveBeenCalled();
    });

    it.each([
      ['answers 401', async () => refusal(401)],
      ['answers 500', async () => refusal(500)],
      ['answers a 503 that is not its own', async () => refusal(503)],
      ['answers no tokens', async () => ({ data: {}, error: null })],
      ['cannot be reached', async () => ({ data: null, error: new Error('unreachable') })]
    ])('signs in directly when the function %s', async (_, invoke) => {
      const signInWithPassword = vi.fn(async () => ({ error: null }));
      const writer = writerOver({ signInWithPassword }, invoke);
      await expect(writer.signInWithPassword({ ...credentials, visitor })).resolves.toEqual({ error: null });
      expect(signInWithPassword).toHaveBeenCalledExactlyOnceWith(credentials);
    });
  });

  describe('a sign-in with a token of the bot check', () => {
    const credentials = { email: 'a@example.com', password: 'secret' };
    const visitor = { serverCredential: 'credential', address: '203.0.113.7' };

    it('hands the token to the function, and names the bot check as the reason of its refusal of the token', async () => {
      const invoke = vi.fn(async () => ({ data: null, error: { context: new Response('{}', { status: 422 }) } }));
      const signInWithPassword = vi.fn();
      const writer = writerOver({ signInWithPassword }, invoke);
      await expect(writer.signInWithPassword({ ...credentials, visitor, botCheckToken: 'token' })).resolves.toEqual({
        error: { name: 'AuthApiError', message: 'bot check failed', reason: 'botCheckFailed', status: 422 }
      });
      expect(invoke).toHaveBeenCalledExactlyOnceWith('password-sign-in', {
        headers: { 'x-identity-callback-secret': 'credential' },
        body: { ...credentials, visitor_address: '203.0.113.7', bot_check_token: 'token' },
        timeout: 10_000
      });
      expect(signInWithPassword).not.toHaveBeenCalled();
    });

    it('answers that the bot check could not be made, and does not sign in directly', async () => {
      const body = JSON.stringify({ status: 'bot-check-unavailable' });
      const invoke = vi.fn(async () => ({ data: null, error: { context: new Response(body, { status: 503 }) } }));
      const signInWithPassword = vi.fn();
      const writer = writerOver({ signInWithPassword }, invoke);
      await expect(writer.signInWithPassword({ ...credentials, visitor, botCheckToken: 'token' })).resolves.toEqual({
        error: {
          name: 'AuthApiError',
          message: 'bot check unavailable',
          reason: 'botCheckUnavailable',
          status: 503
        }
      });
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(signInWithPassword).not.toHaveBeenCalled();
    });

    it('hands the token to the auth service in a direct sign-in, and names the bot check as the reason of its refusal of the token', async () => {
      const signInWithPassword = vi.fn(async () => ({ error: authError({ status: 400, code: 'captcha_failed' }) }));
      const writer = writerOver({ signInWithPassword });
      await expect(writer.signInWithPassword({ ...credentials, botCheckToken: 'token' })).resolves.toEqual({
        error: { name: 'AuthApiError', message: 'refused', reason: 'botCheckFailed', status: 400 }
      });
      expect(signInWithPassword).toHaveBeenCalledExactlyOnceWith({
        ...credentials,
        options: { captchaToken: 'token' }
      });
    });
  });

  describe('isSignedOut', () => {
    const SESSION = { access_token: 'access', refresh_token: 'refresh', expires_at: 1893456000 };

    it.each([
      ['true when the client answers no session and no error', { data: { session: null }, error: null }, true],
      ['false when the client answers a session', { data: { session: SESSION }, error: null }, false],
      [
        'false when the client answers an error',
        { data: { session: null }, error: new Error('The refresh failed.') },
        false
      ]
    ])('is %s', async (_, answer, signedOut) => {
      await expect(writerOver({ getSession: async () => answer }).isSignedOut()).resolves.toBe(signedOut);
    });

    it('is false when the read rejects', async () => {
      const getSession = vi.fn().mockRejectedValue(new Error('network down'));
      await expect(writerOver({ getSession }).isSignedOut()).resolves.toBe(false);
    });
  });

  describe('signInWithToken', () => {
    async function spend(answer: { data?: unknown; error?: unknown }, type: SignInTokenType = 'magiclink') {
      const verifyOtp = vi.fn(async () => ({ data: answer.data ?? null, error: answer.error ?? null }));
      const result = await writerOver({ verifyOtp }).signInWithToken({ token: 'hash', type });
      expect(verifyOtp).toHaveBeenCalledExactlyOnceWith({ token_hash: 'hash', type });
      return result;
    }

    it('tells a verified token that started a session from one that did not', async () => {
      await expect(spend({ data: { session: {} } })).resolves.toEqual({ signedIn: true, error: null });
      await expect(spend({ data: { session: null } })).resolves.toEqual({ signedIn: false, error: null });
    });

    it.each<[string, SignInTokenType, { status: number; code?: string }, boolean]>([
      ['a 500 with no code of an address change', 'email_change', { status: 500 }, true],
      ['a 500 with a code', 'email_change', { status: 500, code: 'unexpected_failure' }, false],
      ['an expired link', 'email_change', { status: 403, code: 'otp_expired' }, false],
      ['a 500 with no code of a sign-in', 'magiclink', { status: 500 }, false]
    ])('reads whether the address is taken from %s', async (_, type, failure, addressTaken) => {
      await expect(spend({ error: authError(failure) }, type)).resolves.toMatchObject({
        signedIn: false,
        error: { addressTaken }
      });
    });
  });

  describe('countVisit', () => {
    const CALL = { serverCredential: 'secret', projectId: 'project-1', timeoutMs: 100 };

    it.each([
      [{ admitted: true }, true],
      [{ admitted: false }, false],
      [null, true]
    ])('reads the answer %j as %s', async (data, admitted) => {
      const invoke = vi.fn(async () => ({ data, error: null }));
      await expect(writerOver({}, invoke).countVisit(CALL)).resolves.toBe(admitted);
      expect(invoke).toHaveBeenCalledExactlyOnceWith('voter-session', {
        headers: { 'x-identity-callback-secret': 'secret' },
        body: { project_id: 'project-1' },
        timeout: 100
      });
    });

    it('throws when the function fails', async () => {
      const failure = new Error('unreachable');
      await expect(writerOver({}, async () => ({ data: null, error: failure })).countVisit(CALL)).rejects.toBe(failure);
    });
  });
});
