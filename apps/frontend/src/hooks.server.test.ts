/**
 * The server's hooks: the logger configuration, the Supabase session handler, the error hook and the HTML root's placeholders.
 *
 * `supabaseHandle` reads the request's session before it resolves the request, so a refresh of an expired session writes its cookies on this request's response. The client it builds is the real one from `createSupabaseServerClient`, writing through the real cookie adapter; only the project URL, the publishable key and the global `fetch` are replaced, so no request leaves the test. One case swaps in a client whose session read fails.
 *
 * `handleError` answers the error the error page renders: its `message` is the response's status, which the page replaces with that status's translated message, `error.default` when there is none. A server error is logged through the shared logger and never reaches the page; a missing page is not logged; an error the app throws with `error(...)` is left as it was thrown.
 *
 * `renderHtmlRoot` writes the request's locale, project id and the project's locale routing into the HTML root, and writes no locale attribute value that is not a compiled locale.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleError, renderHtmlRoot, supabaseHandle } from './hooks.server';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { MockInstance } from 'vitest';

const clientOverride = vi.hoisted(() => ({ client: undefined as unknown }));

vi.mock('#lib/supabase/server.ts', async (importOriginal) => {
  const actual = await importOriginal<{ createSupabaseServerClient: (event: RequestEvent) => unknown }>();
  return {
    ...actual,
    createSupabaseServerClient: (event: RequestEvent) =>
      clientOverride.client
        ? { client: clientOverride.client, appendWrittenCookies: () => undefined }
        : actual.createSupabaseServerClient(event)
  };
});

vi.mock('#lib/utils/constants.ts', async (importOriginal) => {
  const actual = await importOriginal<{ constants: Record<string, unknown> }>();
  return {
    ...actual,
    constants: {
      ...actual.constants,
      PUBLIC_LOG_LEVEL: 'info',
      PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_the-test-key'
    }
  };
});

const event = {} as RequestEvent;

describe('the logger configuration', () => {
  it('writes each record as one JSON line, warnings and errors to stderr and the rest to stdout', () => {
    const stdout = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    let written: Array<Array<string>>;
    try {
      log.info('a');
      log.warn('b');
      log.error('c');
      written = [stdout, stderr].map((stream) => stream.mock.calls.map(([line]) => String(line)));
    } finally {
      stdout.mockRestore();
      stderr.mockRestore();
    }

    for (const line of written.flat()) expect(line).toMatch(/^[^\n]+\n$/);
    expect(written.map((lines) => lines.map((line) => JSON.parse(line).msg))).toEqual([['a'], ['b', 'c']]);
  });
});

describe('handleError', () => {
  let logError: MockInstance<typeof log.error>;
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    logError = vi.spyOn(log, 'error').mockImplementation(() => undefined);
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logError.mockRestore();
    consoleError.mockRestore();
  });

  it('answers a page that does not exist with the message 404', async () => {
    const error = { status: 404, message: 'Not Found: /no-such-page' };
    expect(await handleError({ kind: 'framework', error, event })).toEqual({ message: '404' });
  });

  it('answers a server error with the message 500', async () => {
    const error = new Error('the database is unreachable');
    expect(await handleError({ kind: 'unknown', error, event })).toEqual({ message: '500' });
  });

  it('logs a server error through the shared logger, with the error, and returns nothing of it', async () => {
    const error = new Error('the database is unreachable');
    const answer = await handleError({ kind: 'unknown', error, event });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('Server error', { err: error, status: 500 });
    expect(consoleError).not.toHaveBeenCalled();
    expect(JSON.stringify(answer)).not.toContain('unreachable');
  });

  it('logs nothing for a page that does not exist', async () => {
    const error = { status: 404, message: 'Not Found: /no-such-page' };
    await handleError({ kind: 'framework', error, event });
    expect(logError).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('keeps the status and message of an error the app throws with error(...), and logs nothing', async () => {
    const error = { status: 403, message: 'not yours' };
    expect(await handleError({ kind: 'app', error, event })).toBeUndefined();
    expect(logError).not.toHaveBeenCalled();
  });
});

describe('supabaseHandle', () => {
  /** The storage key `@supabase/ssr` derives from the test client's URL. */
  const COOKIE_NAME = 'sb-127-auth-token';

  /** A user as the auth service returns it with a session. */
  const user = { id: '00000000-0000-0000-0000-0000000000aa', aud: 'authenticated', role: 'authenticated' };

  let logWarn: MockInstance<typeof log.warn>;
  let fetchSpy: MockInstance<typeof fetch>;

  beforeEach(() => {
    logWarn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchSpy);
    clientOverride.client = undefined;
  });

  afterEach(() => {
    logWarn.mockRestore();
    vi.unstubAllGlobals();
  });

  /**
   * A request event carrying the given cookies, recording every cookie write and the call to `resolve` in one ordered list.
   * @param cookies - The request's cookies, or the function the cookie jar reads them with.
   * @returns The handle's input, the `resolve` and cookie `set` spies, and the ordered record.
   */
  function requestWith(
    cookies: Array<{ name: string; value: string }> | (() => Array<{ name: string; value: string }>)
  ) {
    const order: Array<string> = [];
    const set = vi.fn((name: string) => {
      order.push(`set ${name}`);
    });
    const event = {
      cookies: { getAll: () => cookies, set, serialize: (name: string, value: string) => `${name}=${value}` },
      setHeaders: vi.fn(),
      locals: {}
    } as unknown as RequestEvent;
    const resolve = vi.fn(async () => {
      order.push('resolve');
      return new Response('ok');
    });
    const input = { event, resolve } as unknown as Parameters<Handle>[0];
    return { input, event, resolve, set, order };
  }

  /**
   * The session cookie `@supabase/ssr` writes, for a session whose `expires_at` passed an hour ago.
   * @returns The cookie.
   */
  function expiredSessionCookie(): { name: string; value: string } {
    const session = {
      access_token: 'the-expired-access-token',
      refresh_token: 'the-old-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) - 3600,
      user
    };
    return { name: COOKIE_NAME, value: `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}` };
  }

  /**
   * The auth service's answer to a refresh, a few milliseconds later, as a network round trip would arrive.
   * @returns The response carrying the new session.
   */
  async function refreshedSession(): Promise<Response> {
    await new Promise((settle) => setTimeout(settle, 5));
    const body = {
      access_token: 'the-new-access-token',
      refresh_token: 'the-new-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user
    };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }

  it('writes the refreshed cookie of an expired session before it resolves the request', async () => {
    fetchSpy.mockImplementation(refreshedSession);
    const { input, order } = requestWith([expiredSessionCookie()]);

    await supabaseHandle(input);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/auth/v1/token?grant_type=refresh_token');
    expect(order).toEqual([`set ${COOKIE_NAME}`, 'resolve']);
    expect(logWarn).not.toHaveBeenCalled();
  });

  it('gives a bare 404 the refreshed cookies', async () => {
    fetchSpy.mockImplementation(refreshedSession);
    const { input, set, resolve } = requestWith([expiredSessionCookie()]);
    resolve.mockResolvedValue(new Response(null, { status: 404 }));

    const response = await supabaseHandle(input);

    expect(response.status).toBe(404);
    const [name, value] = set.mock.calls[0] as unknown as [string, string];
    expect(response.headers.getSetCookie()).toEqual([`${name}=${value}`]);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('adds no second copy to a response that already sets the refreshed cookies', async () => {
    fetchSpy.mockImplementation(refreshedSession);
    const { input, resolve } = requestWith([expiredSessionCookie()]);
    const cookie = `${COOKIE_NAME}=the-new-session; Path=/`;
    resolve.mockResolvedValue(new Response('ok', { headers: { 'set-cookie': cookie } }));

    const response = await supabaseHandle(input);

    expect(response.headers.getSetCookie()).toEqual([cookie]);
  });

  it('makes no auth request and writes no cookie for a request without a session cookie', async () => {
    const { input, resolve, set } = requestWith([]);

    await supabaseHandle(input);

    expect(resolve).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('logs at warn and resolves the request, signed out, when reading the session fails', async () => {
    const failure = new Error('the session store is unreadable');
    const getSession = vi.fn(() => Promise.reject(failure));
    clientOverride.client = { auth: { getSession } };
    const { input, resolve } = requestWith([]);

    const response = await supabaseHandle(input);

    expect(getSession).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(logWarn).toHaveBeenCalledTimes(1);
    expect(logWarn.mock.calls[0][1]).toEqual({ err: failure });
  });

  it('attaches the client and safeGetSession to locals before it resolves the request', async () => {
    const { input, event, resolve } = requestWith([]);
    let seen: Record<string, unknown> | undefined;
    resolve.mockImplementation(async () => {
      seen = { ...event.locals };
      return new Response('ok');
    });

    await supabaseHandle(input);

    expect(seen).toEqual({ supabase: expect.anything(), safeGetSession: expect.any(Function) });
  });
});

describe('renderHtmlRoot', () => {
  const template =
    '<html lang="%lang%" data-default-locale="%defaultLocale%" data-locales="%locales%"><body data-project-id="%projectId%">';

  it("writes the locale, the project id and the project's locale routing", () => {
    const html = renderHtmlRoot(template, {
      lang: 'fi',
      projectId: 'P',
      routing: { defaultLocale: 'fi', locales: ['fi', 'en'] }
    });
    expect(html).toBe('<html lang="fi" data-default-locale="fi" data-locales="fi,en"><body data-project-id="P">');
  });

  it('writes the empty string for a request with no project', () => {
    const html = renderHtmlRoot(template, {
      lang: 'en',
      projectId: undefined,
      routing: { defaultLocale: 'en', locales: ['en'] }
    });
    expect(html).toContain('data-project-id=""');
  });

  it('writes no value that is not a compiled locale', () => {
    const html = renderHtmlRoot(template, {
      lang: 'fi',
      projectId: 'P',
      routing: { defaultLocale: 'x" onload="', locales: ['fi', 'x" onload="', 'en'] }
    });
    expect(html).toContain('data-default-locale=""');
    expect(html).toContain('data-locales="fi,en"');
    expect(html).not.toContain('onload');
  });
});
