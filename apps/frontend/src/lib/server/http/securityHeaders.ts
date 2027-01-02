import { BOT_CHECK_ORIGIN } from '#lib/botCheck/index.ts';
import { isAdminRoute, isApiRoute, isContestantRoute, ROUTE } from '#lib/routes/index.ts';
import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Set {@link securityHeaders} on every response the server gives. A response whose headers cannot be changed is answered as a copy that carries them.
 * @param supabaseUrl - Reads `PUBLIC_SUPABASE_URL` at request time.
 * @param botCheckOn - Tells at request time whether the bot check is on.
 */
export function securityHeadersHandle(supabaseUrl: () => string, botCheckOn: () => boolean = () => false): Handle {
  return async ({ event, resolve }) => {
    const response = await resolve(event);
    const pairs = securityHeaders({
      url: event.url,
      routeId: event.route.id,
      headers: response.headers,
      supabaseUrl: supabaseUrl(),
      botCheckOn: botCheckOn()
    });
    try {
      for (const [name, value] of pairs) response.headers.set(name, value);
      return response;
    } catch {
      const headers = new Headers(response.headers);
      for (const [name, value] of pairs) headers.set(name, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
  };
}

/** What {@link securityHeaders} decides a response's headers from. */
export type SecurityHeadersInput = {
  /** The request's URL. */
  url: URL;
  /** The id of the route the request matched, `event.route.id`: `null` when it matched none. */
  routeId: string | null;
  /** The response's headers, as the application produced them. */
  headers: Headers;
  /** `PUBLIC_SUPABASE_URL`. */
  supabaseUrl: string;
  /** Whether the bot check is on, so that a page may load its provider. */
  botCheckOn?: boolean;
};

/**
 * The security headers of one response, as header name and value pairs to set on it.
 *
 * - `x-content-type-options: nosniff` and `referrer-policy: strict-origin-when-cross-origin` on every response.
 * - `strict-transport-security` for a year on every response to an `https:` request. Subdomains are not included: the site's name may be a domain whose other subdomains this deployment does not serve.
 * - A `content-type` of `text/html` gets `charset=utf-8`.
 * - With the bot check on, the policy also lets the check's provider run its script and draw its widget in a frame.
 * - A response that carries the `content-security-policy` SvelteKit builds from `kit.csp` gets the Supabase origin added to the directives that load from it, and its WebSocket form to `connect-src`, since that origin is known only at run time.
 * - A route of the Admin App, the Contestant App or the API, the confirm page, and a request that matched no route get `frame-ancestors 'none'`, in the policy or as a policy of its own, and `x-frame-options: DENY`: no other site may frame the apps people sign in to. They also get `cache-control: no-store` unless the response states its own caching, so that no browser or proxy keeps a page shown to a signed-in user. Every other route, the Voter App's, stays frameable, so that a publisher can embed it.
 */
export function securityHeaders({
  url,
  routeId,
  headers,
  supabaseUrl,
  botCheckOn = false
}: SecurityHeadersInput): Array<[string, string]> {
  const out: Array<[string, string]> = [
    ['x-content-type-options', 'nosniff'],
    ['referrer-policy', 'strict-origin-when-cross-origin']
  ];
  if (url.protocol === 'https:') out.push(['strict-transport-security', `max-age=${HSTS_MAX_AGE}`]);

  const contentType = headers.get('content-type');
  if (contentType && /^text\/html\s*$/i.test(contentType)) out.push(['content-type', 'text/html; charset=utf-8']);

  const unframeable =
    routeId === null ||
    isAdminRoute(routeId) ||
    isContestantRoute(routeId) ||
    isApiRoute(routeId) ||
    routeId === ROUTE.AuthConfirm;
  let policy = headers.get('content-security-policy');
  if (policy) {
    const origin = supabaseOrigin(supabaseUrl);
    if (origin) {
      policy = withSources(policy, SUPABASE_DIRECTIVES, [origin]);
      policy = withSources(policy, ['connect-src'], [origin.replace(/^http/, 'ws')]);
    }
    if (botCheckOn) policy = withBotCheck(policy);
  }
  if (unframeable) {
    policy = withFrameAncestorsNone(policy);
    out.push(['x-frame-options', 'DENY']);
    if (!headers.has('cache-control')) out.push(['cache-control', 'no-store']);
  }
  if (policy) out.push(['content-security-policy', policy]);
  return out;
}

/** The policy's directives that must name the Supabase origin: the browser reads data, images, media and uploaded fonts and stylesheets from it. */
const SUPABASE_DIRECTIVES = ['connect-src', 'img-src', 'media-src', 'font-src', 'style-src'];

/** One year, in seconds. */
const HSTS_MAX_AGE = 31536000;

/**
 * The origin of the Supabase API, or nothing when the address is not an `http(s)` URL.
 */
function supabaseOrigin(supabaseUrl: string): string | undefined {
  try {
    const { origin, protocol } = new URL(supabaseUrl);
    return protocol === 'http:' || protocol === 'https:' ? origin : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Add sources to the named directives of a policy. A directive the policy does not hold is left out, so the policy's own fallback keeps deciding it.
 */
function withSources(policy: string, directives: Array<string>, sources: Array<string>): string {
  return policy
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [name, ...values] = part.split(/\s+/);
      if (!directives.includes(name)) return part;
      return [name, ...values, ...sources.filter((s) => !values.includes(s))].join(' ');
    })
    .join('; ');
}

/**
 * The policy with the bot check's provider allowed to run its script and to draw its widget in a frame. The policy has no `frame-src` of its own, so one is added that keeps what `default-src` allowed.
 */
function withBotCheck(policy: string): string {
  const withScript = withSources(policy, ['script-src'], [BOT_CHECK_ORIGIN]);
  return /(^|;)\s*frame-src\s/i.test(withScript)
    ? withSources(withScript, ['frame-src'], [BOT_CHECK_ORIGIN])
    : `${withScript}; frame-src 'self' ${BOT_CHECK_ORIGIN}`;
}

/** The policy with `frame-ancestors 'none'` as its only `frame-ancestors` directive; no policy becomes one that holds only it. */
function withFrameAncestorsNone(policy: string | null): string {
  const kept = (policy ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part && !/^frame-ancestors(\s|$)/i.test(part));
  return [...kept, "frame-ancestors 'none'"].join('; ');
}
