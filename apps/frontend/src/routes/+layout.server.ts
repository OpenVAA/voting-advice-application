/**
 * # Root server loader — the Supabase cookies a universal load rebuilds its client from
 *
 * ## Why this file exists
 *
 * A universal load runs twice — once on the SSR pass and once in the browser — and it has no `event`, so it cannot reach the per-request, cookie-bearing client `hooks.server.ts` puts on `event.locals`. A bare `fetch` cannot stand in for that client: SvelteKit's load `fetch` forwards cookies same-domain only, Supabase is cross-origin, and PostgREST authenticates on `Authorization` rather than on cookies. So this server load returns the cookie list, which IS serialisable, and `routes/+layout.ts` rebuilds a real cookie-bearing client from it, which is NOT. That is the official `@supabase/ssr` isomorphic shape.
 *
 * ## The payload shape
 *
 * `createServerClient`'s cookie adapter reads `getAll()` and uses only `name` and `value`, so only `name` and `value` cross — the options a cookie was WRITTEN with (`httpOnly`, `secure`, `sameSite`, `maxAge`) are meaningless on the read side and are dropped rather than serialised.
 *
 * The key is `supabaseCookies` and not `cookies` on purpose: it says WHICH cookies, so a reader cannot mistake it for the request's whole jar, and it keeps the payload's name honest about the filter below.
 *
 * ## ⚠ Why there is NO `session` here, and why there must not be
 *
 * This load returns no `Session`. Everything a server load returns is serialised into the hydration payload in the HTML body, so a session returned here would sit in the document of every route in the application, for every authenticated user, carrying `access_token`, **`refresh_token`**, `expires_at` and the full `user` record. The refresh token is the higher-value credential of the pair: it is long-lived, and a document body exposes it to HTML/page caches, to `view-source` sharing, and to DOM-snapshot error reporters.
 *
 * Nothing needs it here either. `routes/+layout.ts` shadows this load and does not forward a session, and `authContext`'s `page.data.session` is supplied by `routes/admin/+layout.server.ts` and `routes/contestant/+layout.server.ts`. Computing it would also cost a `getUser()` round-trip to Supabase Auth on every authenticated request.
 *
 * A consumer that genuinely needs the session at the root gets a PROJECTION — `{ userId, expiresAt }` — and never the token-bearing object. `scripts/assert-no-session-in-loads.mjs` fails the lint chain if any server load returns the verified-session binding itself.
 *
 * ## The analytics projection
 *
 * `analytics` says only whether a relay is active and in which consent and visit-id modes. The provider's name and its key stay on the server, for the reason given above for the session: everything a server load returns is serialised into the hydration payload. This load reads no request URL, so it runs once per document, or again only when the named project changes, and one document sees one mode. On the deployment's own host it is the inactive projection whatever the configuration: usage events are recorded on project hosts only, so the Admin App on the central host sends none.
 *
 * ## The project's locales
 *
 * `localeRouting` is the project's default and offered locales the locale handle applied to this request, plain locale codes and safe to serialise. `routes/+layout.ts` applies both in the browser.
 *
 * ## The request's project
 *
 * `projectId` is the project the project-resolution handle resolved for this request, a public id and safe to serialise; it is already published on the document root's `data-project-id`. It is `null` on a deployment-host request that names no project, and `routes/+layout.ts` then builds no adapter. Every universal load builds its adapters for it. The load reads the `project` route param, the project the Admin App's URL names on the central host, so a switch of it reruns this load and `routes/+layout.ts` after it; the URL itself is never read.
 *
 * ## The preview
 *
 * `appPreview` says why the visitor sees the project's apps while the public may not, `null` for everybody else: see `readPreview`. It is read once per document, and again when every load is rerun.
 *
 * ## ⚠ Shadowing
 *
 * `routes/+layout.ts` EXISTS, so it shadows this file: a missing layout module behaves as `({ data }) => data`, but a present one forwards only what it explicitly returns. Anything a descendant needs from here must appear in that file's return object. Its symptom when forgotten is an app that works on client-side navigation and 403s on refresh.
 */

import { INACTIVE_PROJECTION } from '#lib/analytics/modes.ts';
import { SUPABASE_COOKIE_PREFIX } from '#lib/api/dataProvider.ts';
import { analyticsProjection } from '#lib/server/analytics/env.ts';
import { readPreview } from '#lib/server/preview/readPreview.ts';
import type { UniversalCookie } from '#lib/api/dataProvider.ts';

export async function load({ cookies, fetch, locals, params, untrack, url }) {
  // Tracked so that SvelteKit reruns this load, and the root universal load after it, when the Admin App's URL names another project. On a route without the param it is `undefined` and never changes.
  void params.project;

  // ⚠ THE FILTER BELOW IS A DATA-PROTECTION BOUNDARY, NOT A TIDINESS MEASURE. Everything a server load returns is serialised into the HTML and is therefore readable by client JavaScript. `@supabase/ssr` writes its own auth cookies with `httpOnly: false`, so those are already JS-readable and passing them discloses nothing new — but the unfiltered read on the next line also yields this application's genuinely `httpOnly` cookies: the OIDC `oidc_state` and `oidc_nonce` replay/CSRF guards, the `oidc_entity_type` selector and the `oidc_locale` selector (`api/oidc/authorize/+server.ts`), and the `identity_provider_arrival` marker (`api/oidc/callback/+server.ts`). Serialising ANY of those into the payload defeats the `httpOnly` flag outright, because the whole point of that flag is that client-side JavaScript cannot read the value and an SSR payload is readable by exactly that. `requestCookies` is therefore a LOCAL and never a return value; only `supabaseCookies` leaves this function. The prefix is imported rather than spelled here so that a future `cookieOptions.name` cannot silently empty the array; see `SUPABASE_COOKIE_PREFIX`.
  const requestCookies = cookies.getAll();
  const supabaseCookies: Array<UniversalCookie> = requestCookies
    .filter(({ name }) => name.startsWith(SUPABASE_COOKIE_PREFIX))
    .map(({ name, value }) => ({ name, value }));

  return {
    supabaseCookies,
    analytics: locals.hostClass === 'deployment' ? INACTIVE_PROJECTION : analyticsProjection,
    localeRouting: locals.localeRouting,
    projectId: locals.projectId ?? null,
    appPreview: await readPreview({ cookies, fetch, locals, untrack, url })
  };
}
