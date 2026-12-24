/**
 * Tests for `invokeIdentityCallback`: the call it makes to the `identity-callback` Edge Function, and how it reads every answer the function gives into an arrival and a token or one closed code with a cause.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { errorName, invokeIdentityCallback } from './identityCallback';

const SERVER_SECRET = 'test-server-secret';
const TOKEN = 'function-sign-in-token';
const ARGS = { serverSecret: SERVER_SECRET, idToken: 'test.id.token', projectId: 'project-1', entityType: 'candidate' };

/** A client whose `functions.invoke` resolves with `answer`. */
function clientAnswering(answer: { data?: unknown; error?: unknown }) {
  const invoke = vi.fn().mockResolvedValue({ data: answer.data ?? null, error: answer.error ?? null });
  return { invoke, client: { functions: { invoke } } as never };
}

/** The error `functions.invoke` returns for a non-2xx answer, keeping the response as its `context`. */
function httpError(status: number, body: unknown) {
  return { name: 'FunctionsHttpError', context: new Response(JSON.stringify(body), { status }) };
}

describe('invokeIdentityCallback', () => {
  it("invokes identity-callback once with the server's secret in the credential header, the token, the project and the type", async () => {
    const { invoke, client } = clientAnswering({ data: { result: 'created', token: TOKEN } });
    await invokeIdentityCallback({ supabase: client, ...ARGS });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('identity-callback', {
      headers: { 'x-identity-callback-secret': SERVER_SECRET },
      body: { id_token: 'test.id.token', project_id: 'project-1', entity_type: 'candidate' }
    });
  });

  it.each([
    ['created', 'created'],
    ['found', 'existing'],
    ['no_entity', 'existing']
  ])('reads the result %s as the arrival %s, with its token', async (result, arrival) => {
    const { client } = clientAnswering({ data: { result, token: TOKEN } });
    await expect(invokeIdentityCallback({ supabase: client, ...ARGS })).resolves.toEqual({
      ok: true,
      arrival,
      token: TOKEN
    });
  });

  it('refuses the sign-in result signed_in to a registration', async () => {
    const { client } = clientAnswering({ data: { result: 'signed_in', token: TOKEN } });
    await expect(invokeIdentityCallback({ supabase: client, ...ARGS })).resolves.toMatchObject({
      ok: false,
      error: 'registration_failed'
    });
  });

  describe('a sign-in', () => {
    const SIGN_IN = { serverSecret: SERVER_SECRET, idToken: 'test.id.token', projectId: 'project-1' } as const;

    it('asks for a sign-in and names no entity type', async () => {
      const { invoke, client } = clientAnswering({ data: { result: 'signed_in', token: TOKEN } });
      await invokeIdentityCallback({ supabase: client, ...SIGN_IN, intent: 'sign_in' });
      expect(invoke.mock.calls).toEqual([
        [
          'identity-callback',
          {
            headers: { 'x-identity-callback-secret': SERVER_SECRET },
            body: { id_token: 'test.id.token', project_id: 'project-1', intent: 'sign_in' }
          }
        ]
      ]);
    });

    it('reads signed_in as a success that leaves no arrival marker, with its token', async () => {
      const { client } = clientAnswering({ data: { result: 'signed_in', token: TOKEN } });
      await expect(invokeIdentityCallback({ supabase: client, ...SIGN_IN, intent: 'sign_in' })).resolves.toEqual({
        ok: true,
        arrival: null,
        token: TOKEN
      });
    });

    it('answers no_account as no_account', async () => {
      const { client } = clientAnswering({ error: httpError(404, { result: 'no_account' }) });
      await expect(invokeIdentityCallback({ supabase: client, ...SIGN_IN, intent: 'sign_in' })).resolves.toEqual({
        ok: false,
        error: 'no_account',
        cause: 'function result no_account, status 404'
      });
    });

    it.each(['created', 'found', 'no_entity'])('refuses the registration result %s', async (result) => {
      const { client } = clientAnswering({ data: { result, token: TOKEN } });
      await expect(invokeIdentityCallback({ supabase: client, ...SIGN_IN, intent: 'sign_in' })).resolves.toMatchObject({
        ok: false,
        error: 'registration_failed'
      });
    });

    it('answers signed_in without a sign-in token as registration_failed', async () => {
      const { client } = clientAnswering({ data: { result: 'signed_in' } });
      await expect(invokeIdentityCallback({ supabase: client, ...SIGN_IN, intent: 'sign_in' })).resolves.toMatchObject({
        ok: false,
        error: 'registration_failed'
      });
    });
  });

  it('answers a successful result without a sign-in token as registration_failed', async () => {
    const { client } = clientAnswering({ data: { result: 'created' } });
    await expect(invokeIdentityCallback({ supabase: client, ...ARGS })).resolves.toEqual({
      ok: false,
      error: 'registration_failed',
      cause: 'function result created, status 2xx, with no sign-in token'
    });
  });

  it("reads a failed answer's result and status from the response the error keeps", async () => {
    const { client } = clientAnswering({ error: httpError(403, { result: 'mode_not_allowed', message: 'secret' }) });
    const outcome = await invokeIdentityCallback({ supabase: client, ...ARGS });
    expect(outcome).toEqual({
      ok: false,
      error: 'mode_not_allowed',
      cause: 'function result mode_not_allowed, status 403'
    });
    expect(JSON.stringify(outcome)).not.toContain('secret');
  });

  it('names the differing secret in the cause of a refused answer', async () => {
    const { client } = clientAnswering({ error: httpError(401, { result: 'refused' }) });
    const outcome = await invokeIdentityCallback({ supabase: client, ...ARGS });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.cause).toContain('the secret differs between the root .env and the function env');
  });

  it('does not take a result inherited from Object.prototype as an arrival', async () => {
    const { client } = clientAnswering({ data: { result: 'toString', token: TOKEN } });
    const outcome = await invokeIdentityCallback({ supabase: client, ...ARGS });
    expect(outcome.ok).toBe(false);
  });

  it('answers a function that was never reached as registration_failed, with an unreachable status', async () => {
    const { client } = clientAnswering({ error: { name: 'FunctionsFetchError', context: new Error('down') } });
    await expect(invokeIdentityCallback({ supabase: client, ...ARGS })).resolves.toEqual({
      ok: false,
      error: 'registration_failed',
      cause: 'function result undefined, status unreachable'
    });
  });

  describe('a request the edge runtime refused before the function ran', () => {
    /** The runtime's answer for a request it could hand to no worker, as when the worker had retired. */
    const RUNTIME_REFUSAL = {
      data: null,
      error: httpError(500, {
        code: 'Internal Server Error',
        message: 'Request failed due to an internal server error'
      })
    };

    it('sends the request again once, and reads the answer of the second', async () => {
      const invoke = vi
        .fn()
        .mockResolvedValueOnce(RUNTIME_REFUSAL)
        .mockResolvedValueOnce({ data: { result: 'created', token: TOKEN }, error: null });
      const outcome = await invokeIdentityCallback({ supabase: { functions: { invoke } } as never, ...ARGS });
      expect(outcome).toEqual({ ok: true, arrival: 'created', token: TOKEN });
      expect(invoke).toHaveBeenCalledTimes(2);
      expect(invoke.mock.calls[1]).toStrictEqual(invoke.mock.calls[0]);
    });

    it('sends a sign-in again once after a worker that failed to boot', async () => {
      const invoke = vi
        .fn()
        .mockResolvedValueOnce({
          data: null,
          error: httpError(503, { code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' })
        })
        .mockResolvedValueOnce({ data: { result: 'signed_in', token: TOKEN }, error: null });
      const outcome = await invokeIdentityCallback({
        supabase: { functions: { invoke } } as never,
        serverSecret: SERVER_SECRET,
        idToken: 'test.id.token',
        projectId: 'project-1',
        intent: 'sign_in'
      });
      expect(outcome).toEqual({ ok: true, arrival: null, token: TOKEN });
      expect(invoke).toHaveBeenCalledTimes(2);
    });

    it('answers registration_failed when the second request is refused too, and sends no third', async () => {
      const invoke = vi.fn().mockResolvedValue(RUNTIME_REFUSAL);
      const outcome = await invokeIdentityCallback({ supabase: { functions: { invoke } } as never, ...ARGS });
      expect(outcome).toEqual({
        ok: false,
        error: 'registration_failed',
        cause: 'function result undefined, status 500'
      });
      expect(invoke).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["the function's own failure", 500, { result: 'registration_failed' }],
      [
        'a function that failed while it ran',
        500,
        { code: 'WORKER_ERROR', message: 'Function exited due to an error' }
      ],
      ['a function stopped at a resource limit', 546, { code: 'WORKER_LIMIT', message: 'Worker failed to respond' }]
    ])('sends nothing again after %s', async (_name, status, body) => {
      const invoke = vi.fn().mockResolvedValue({ data: null, error: httpError(status, body) });
      const outcome = await invokeIdentityCallback({ supabase: { functions: { invoke } } as never, ...ARGS });
      expect(outcome.ok).toBe(false);
      expect(invoke).toHaveBeenCalledTimes(1);
    });
  });

  it('answers an invoke that rejects as registration_failed, naming only the error', async () => {
    const invoke = vi.fn().mockRejectedValue(new TypeError('a message that must not be logged'));
    const outcome = await invokeIdentityCallback({ supabase: { functions: { invoke } } as never, ...ARGS });
    expect(outcome).toEqual({ ok: false, error: 'registration_failed', cause: 'the invoke threw TypeError' });
  });
});

describe('errorName', () => {
  it('names an error by its name and anything else generically, never by a message', () => {
    expect(errorName(new RangeError('message'))).toBe('RangeError');
    expect(errorName('message')).toBe('a non-error value');
  });
});
