import { log } from '@openvaa/app-shared';
import { createServerClient } from '@supabase/ssr';
import { constants } from '#lib/utils/constants.ts';
import { resolvePublishableKey } from './publishableKey';
import type { SetAllCookies } from '@supabase/ssr';
import type { RequestEvent } from '@sveltejs/kit';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/**
 * The cookie adapter `createSupabaseServerClient` writes this request's auth cookies through.
 *
 * `httpOnly: false` is set here rather than inherited from `@supabase/ssr`'s defaults. `routes/+layout.server.ts` and `routes/(voters)/(located)/+layout.server.ts` forward these cookies into the SSR payload, which is safe only because client JavaScript can already read them. Setting the flag after the spread keeps that contract in this file: making the cookies `httpOnly` means editing this line, whose test then fails, and revisiting both payload filters.
 *
 * `setAll` also forwards the headers `@supabase/ssr` passes with the cookies. It passes `Cache-Control`, `Expires` and `Pragma` values that mark a response writing auth cookies as uncacheable, so no CDN or proxy serves one user's session to another. SvelteKit's `setHeaders` throws when a header is set twice in one request, so a header name is forwarded at most once per adapter, and an adapter belongs to one request.
 *
 * A write that arrives after the response has been generated is dropped as a backstop. `supabaseHandle` in `hooks.server.ts` awaits the session before resolving, so a refresh of an expired session writes its cookies on the response; a write can still come later from work that outlives the response, such as a session load the client starts by itself that nobody awaits. SvelteKit then throws from `cookies.set` and `setHeaders`, and an unawaited rejection would end the Node process. `setAll` drops such a write and logs the cookie names once per request at `warn`, never the values, and rethrows any other error.
 *
 * Kept separate from the client factory so the write path can be tested without constructing a client; see `server.test.ts`.
 * @param event - The request event whose cookie jar is read and written, and whose response headers are set.
 * @returns The `getAll`/`setAll` pair `createServerClient` expects.
 */
export function createSupabaseCookieAdapter(event: RequestEvent) {
  const forwardedHeaders = new Set<string>();
  let lateWriteLogged = false;
  return {
    getAll: () => event.cookies.getAll(),
    setAll: (cookiesToSet: Parameters<SetAllCookies>[0], headers: Parameters<SetAllCookies>[1] = {}) => {
      try {
        cookiesToSet.forEach(({ name, value, options }) => {
          event.cookies.set(name, value, { ...options, httpOnly: false, path: '/' });
        });
        const toForward: Record<string, string> = {};
        for (const [name, value] of Object.entries(headers)) {
          const key = name.toLowerCase();
          if (forwardedHeaders.has(key)) continue;
          forwardedHeaders.add(key);
          toForward[name] = value;
        }
        if (Object.keys(toForward).length > 0) event.setHeaders(toForward);
      } catch (error) {
        if (!isWriteAfterResponse(error)) throw error;
        if (lateWriteLogged) return;
        lateWriteLogged = true;
        log.warn('Auth cookies arrived after the response was generated and were not written.', {
          cookies: cookiesToSet.map(({ name }) => name)
        });
      }
    }
  };
}

/**
 * The codes SvelteKit gives the errors `cookies.set` and `setHeaders` throw once the response has been generated. Each error's message begins with its code and a line break, in development and in production.
 */
const WRITE_AFTER_RESPONSE_CODES = ['cookies_set_after_response', 'set_headers_after_response'];

/**
 * Whether an error is SvelteKit refusing a cookie or header write because the response has already been generated.
 * @param error - The thrown value.
 * @returns `true` for those two errors only.
 */
function isWriteAfterResponse(error: unknown): boolean {
  if (!(error instanceof Error) || error.name !== 'SvelteKit error') return false;
  const code = error.message.split('\n', 1)[0];
  return WRITE_AFTER_RESPONSE_CODES.includes(code);
}

/**
 * Create a Supabase server client with cookie-based auth.
 * Call this once per request in hooks.server.ts and attach to event.locals.
 */
export function createSupabaseServerClient(event: RequestEvent) {
  return createServerClient<SupabaseDatabase>(constants.PUBLIC_SUPABASE_URL, resolvePublishableKey(), {
    cookies: createSupabaseCookieAdapter(event)
  });
}
