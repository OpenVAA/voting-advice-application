import { log } from '@openvaa/app-shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COOKIE } from '#lib/cookies/index.ts';
import { PREVIEW_HEADER } from '#lib/preview/preview.ts';
import { createSupabaseCookieAdapter, createSupabaseServerClient } from './server';
import { resolveSupabaseCookiePrefix } from './universal';
import type { RequestEvent } from '@sveltejs/kit';

const { createServerClient } = vi.hoisted(() => ({
  createServerClient: vi.fn((_url: string, _key: string, _options: { global: { headers: object } }) => ({}))
}));
vi.mock('@supabase/ssr', () => ({ createServerClient }));
vi.mock('./publishableKey', () => ({ resolvePublishableKey: () => 'the-publishable-key' }));

/**
 * The two halves of the SSR-payload safety property.
 *
 * `routes/+layout.server.ts` and `routes/(voters)/(located)/+layout.server.ts` publish the request's Supabase auth cookies into the HTML of EVERY page in the application, public voter routes included. Two claims make that acceptable, and this spec checks both:
 *
 * 1. **The forwarded cookies are already readable by client JavaScript.** Rather than depend transitively on `@supabase/ssr`'s `DEFAULT_COOKIE_OPTIONS`, `createSupabaseCookieAdapter` pins `httpOnly: false` after the spread, and the first case below writes a cookie whose incoming options say `httpOnly: true` to prove the pin overrides rather than merges.
 * 2. **The filter forwards ONLY those cookies.** A bare `sb-` prefix match would sweep in any future application cookie whose name happens to start with those three characters; the second group asserts the prefix is the whole storage key the client actually uses.
 */

/** Serialize a cookie as its name and value alone. */
function serialize(name: string, value: string): string {
  return `${name}=${value}`;
}

/**
 * A minimal `RequestEvent` exposing only the cookie jar the adapter touches.
 * @returns The stub event and the `set` spy every assertion reads.
 */
function eventWithCookieSpy() {
  const set = vi.fn();
  const event = { cookies: { getAll: vi.fn(() => []), set, serialize } } as unknown as RequestEvent;
  return { event, set };
}

describe('createSupabaseCookieAdapter — the payload safety property is pinned, not inherited', () => {
  it('writes the auth cookies `httpOnly: false` even when the library asks for `httpOnly: true`', () => {
    const { event, set } = eventWithCookieSpy();

    createSupabaseCookieAdapter(event).setAll([
      { name: 'sb-127-auth-token', value: 'the-session', options: { httpOnly: true, sameSite: 'lax' } }
    ]);

    expect(set).toHaveBeenCalledTimes(1);
    const [name, value, options] = set.mock.calls[0];
    expect(name).toBe('sb-127-auth-token');
    expect(value).toBe('the-session');
    // The load-bearing assertion: if this ever reads `true`, the two payload filters are disclosing a credential the `httpOnly` flag was meant to hide.
    expect(options.httpOnly).toBe(false);
    // The pin must not eat the library's other options, nor the path the client depends on.
    expect(options.sameSite).toBe('lax');
    expect(options.path).toBe('/');
  });

  it('writes every cookie in the batch, not just the first', () => {
    const { event, set } = eventWithCookieSpy();

    createSupabaseCookieAdapter(event).setAll([
      { name: 'sb-127-auth-token.0', value: 'chunk-0', options: {} },
      { name: 'sb-127-auth-token.1', value: 'chunk-1', options: {} }
    ]);

    expect(set.mock.calls.map(([name]) => name)).toEqual(['sb-127-auth-token.0', 'sb-127-auth-token.1']);
    expect(set.mock.calls.every(([, , options]) => options.httpOnly === false)).toBe(true);
  });
});

/**
 * A `RequestEvent` exposing the cookie jar and `setHeaders`, each a spy.
 * @returns The stub event and both spies.
 */
function eventWithCookieAndHeaderSpies() {
  const set = vi.fn();
  const setHeaders = vi.fn();
  const event = { cookies: { getAll: vi.fn(() => []), set, serialize }, setHeaders } as unknown as RequestEvent;
  return { event, set, setHeaders };
}

const CACHE_HEADERS = { 'Cache-Control': 'private, no-store', Expires: '0' };

describe('createSupabaseCookieAdapter — the cache headers that come with auth cookies reach the response', () => {
  it('sets the cookies and forwards every header passed with them', () => {
    const { event, set, setHeaders } = eventWithCookieAndHeaderSpies();

    createSupabaseCookieAdapter(event).setAll(
      [{ name: 'sb-127-auth-token', value: 'the-session', options: { sameSite: 'lax' } }],
      CACHE_HEADERS
    );

    expect(set).toHaveBeenCalledTimes(1);
    expect(set.mock.calls[0][2]).toMatchObject({ sameSite: 'lax', httpOnly: false, path: '/' });
    expect(setHeaders).toHaveBeenCalledTimes(1);
    expect(setHeaders).toHaveBeenCalledWith(CACHE_HEADERS);
  });

  it('does not set a header again in the same request, because SvelteKit throws on a repeated header', () => {
    const { event, set, setHeaders } = eventWithCookieAndHeaderSpies();
    const adapter = createSupabaseCookieAdapter(event);

    adapter.setAll([{ name: 'sb-127-auth-token', value: 'first', options: {} }], CACHE_HEADERS);
    adapter.setAll([{ name: 'sb-127-auth-token', value: 'second', options: {} }], {
      'cache-control': 'private, no-store',
      EXPIRES: '0'
    });

    expect(set).toHaveBeenCalledTimes(2);
    expect(setHeaders).toHaveBeenCalledTimes(1);
  });

  it('calls `setHeaders` not at all when no headers come with the cookies', () => {
    const { event, set, setHeaders } = eventWithCookieAndHeaderSpies();
    const adapter = createSupabaseCookieAdapter(event);

    adapter.setAll([{ name: 'sb-127-auth-token', value: 'the-session', options: {} }]);
    adapter.setAll([{ name: 'sb-127-auth-token', value: 'the-session', options: {} }], {});

    expect(set).toHaveBeenCalledTimes(2);
    expect(setHeaders).not.toHaveBeenCalled();
  });
});

describe('createSupabaseCookieAdapter — the written cookies reach a response SvelteKit did not make', () => {
  it('appends the last write of each cookie and marks the response uncacheable', () => {
    const { event } = eventWithCookieAndHeaderSpies();
    const adapter = createSupabaseCookieAdapter(event);
    adapter.setAll([
      { name: 'sb-127-auth-token.0', value: 'first', options: {} },
      { name: 'sb-127-auth-token.1', value: 'chunk-1', options: {} }
    ]);
    adapter.setAll([{ name: 'sb-127-auth-token.0', value: 'second', options: {} }]);

    const response = new Response(null, { status: 404 });
    adapter.appendWrittenCookies(response);

    expect(response.headers.getSetCookie()).toEqual(['sb-127-auth-token.0=second', 'sb-127-auth-token.1=chunk-1']);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('leaves the response alone when no cookie was written', () => {
    const response = new Response(null, { headers: { 'cache-control': 'public' } });
    createSupabaseCookieAdapter(eventWithCookieAndHeaderSpies().event).appendWrittenCookies(response);

    expect(response.headers.getSetCookie()).toEqual([]);
    expect(response.headers.get('cache-control')).toBe('public');
  });
});

/**
 * The error SvelteKit throws from `cookies.set` or `setHeaders` once the response has been generated, as its message helper builds it.
 * @param code - The error's code.
 * @returns The error.
 */
function writeAfterResponseError(code: 'cookies_set_after_response' | 'set_headers_after_response'): Error {
  const error = new Error(
    `${code}\nCannot use it after the response has been generated\nhttps://svelte.dev/e/kit/${code}`
  );
  error.name = 'SvelteKit error';
  return error;
}

describe('createSupabaseCookieAdapter — a write after the response is dropped, not thrown', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not throw when `cookies.set` refuses a write after the response, and logs the names but never the values', () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    const { event, set } = eventWithCookieAndHeaderSpies();
    set.mockImplementation(() => {
      throw writeAfterResponseError('cookies_set_after_response');
    });

    expect(() =>
      createSupabaseCookieAdapter(event).setAll(
        [{ name: 'sb-127-auth-token', value: 'the-refreshed-session', options: {} }],
        CACHE_HEADERS
      )
    ).not.toThrow();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toEqual({ cookies: ['sb-127-auth-token'] });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('the-refreshed-session');
  });

  it('does not throw when `setHeaders` refuses a write after the response', () => {
    vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    const { event, setHeaders } = eventWithCookieAndHeaderSpies();
    setHeaders.mockImplementation(() => {
      throw writeAfterResponseError('set_headers_after_response');
    });

    expect(() =>
      createSupabaseCookieAdapter(event).setAll(
        [{ name: 'sb-127-auth-token', value: 'the-session', options: {} }],
        CACHE_HEADERS
      )
    ).not.toThrow();
  });

  it("logs a request's late writes once", () => {
    const warn = vi.spyOn(log, 'warn').mockImplementation(() => undefined);
    const { event, set } = eventWithCookieAndHeaderSpies();
    set.mockImplementation(() => {
      throw writeAfterResponseError('cookies_set_after_response');
    });
    const adapter = createSupabaseCookieAdapter(event);

    adapter.setAll([{ name: 'sb-127-auth-token', value: 'first', options: {} }]);
    adapter.setAll([{ name: 'sb-127-auth-token', value: 'second', options: {} }]);

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('rethrows any other error', () => {
    const { event, set } = eventWithCookieAndHeaderSpies();
    const other = new Error('cookies_set_after_response is not the code of this one');
    set.mockImplementation(() => {
      throw other;
    });

    expect(() =>
      createSupabaseCookieAdapter(event).setAll([{ name: 'sb-127-auth-token', value: 'the-session', options: {} }])
    ).toThrow(other);
  });
});

describe('resolveSupabaseCookiePrefix — the filter is the storage key, not `sb-`', () => {
  it('derives the key `@supabase/supabase-js` computes from the project URL', () => {
    // Transcribed from the installed client: `sb-${hostname.split('.')[0]}-auth-token`.
    expect(resolveSupabaseCookiePrefix('https://abcdefgh.supabase.co')).toBe('sb-abcdefgh-auth-token');
    expect(resolveSupabaseCookiePrefix('http://127.0.0.1:54321')).toBe('sb-127-auth-token');
  });

  it('still covers the chunked and PKCE companion cookies the client writes', () => {
    const prefix = resolveSupabaseCookiePrefix('http://127.0.0.1:54321');
    for (const name of ['sb-127-auth-token', 'sb-127-auth-token.0', 'sb-127-auth-token-code-verifier'])
      expect(name.startsWith(prefix)).toBe(true);
  });

  it('does NOT match an unrelated application cookie that merely begins with `sb-`', () => {
    const prefix = resolveSupabaseCookiePrefix('http://127.0.0.1:54321');
    expect('sb-feature-flags'.startsWith(prefix)).toBe(false);
  });

  it('never throws on an unparseable URL, because both callers evaluate it at module scope', () => {
    expect(resolveSupabaseCookiePrefix('')).toBe('sb-');
    expect(resolveSupabaseCookiePrefix('not a url')).toBe('sb-');
  });
});

describe('createSupabaseServerClient — the secret of an opened preview link reaches the database', () => {
  const SECRET = 'a'.repeat(64);

  it.each([
    ['sends the header for a request that carries the cookie', [{ name: COOKIE.preview, value: SECRET }], SECRET],
    ['sends none for a request without it', [{ name: 'sb-127-auth-token', value: 'the-session' }], undefined]
  ])('%s', (_label, cookies, expected) => {
    createServerClient.mockClear();
    createSupabaseServerClient({ cookies: { getAll: () => cookies } } as unknown as RequestEvent);

    expect(createServerClient).toHaveBeenCalledTimes(1);
    const { headers } = createServerClient.mock.calls[0][2].global;
    expect(headers).toEqual(expected ? { [PREVIEW_HEADER]: expected } : {});
  });
});
