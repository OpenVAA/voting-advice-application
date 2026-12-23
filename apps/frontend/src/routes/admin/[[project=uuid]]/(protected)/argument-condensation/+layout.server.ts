/**
 * # An Admin App feature subtree's own copy of the Supabase auth cookies
 *
 * ## ⚠ ONE FILE, TWO HOMES
 *
 * This is one copy of a BYTE-IDENTICAL PAIR under `routes/admin/[[project=uuid]]/(protected)/`, one per feature subtree. It names neither feature on purpose — the directory it sits in already does — so a plain `diff` between the two copies is empty and an edit to one is mechanically an edit to both. `routes/admin/[[project=uuid]]/(protected)/subtreeCookieFilter.server.test.ts` drives BOTH copies from one spec so a behavioural divergence fails alongside a textual one.
 *
 * ## Why this exists rather than taking the client from `await parent()`
 *
 * The root builds an isomorphic client and forwards it, and a nested universal load can take it from `await parent()` — but `parent()` does not resolve until the ROOT LOAD HAS FINISHED, and the root load makes four Supabase round-trips. This file returns the filtered Supabase cookies as the load's OWN `data`, which `+layout.ts` receives without `parent()` and therefore without waiting for the root load, so it builds its own client and issues its read in parallel with the root's. It is modelled on `routes/(voters)/(located)/+layout.server.ts`, which does the same for the voter subtree.
 *
 * The cost: the isomorphic client is constructed once per server-load boundary rather than once per request.
 *
 * ## Same filter, same constant, same reason
 *
 * The shape and the security contract are identical to `routes/+layout.server.ts` and to `routes/(voters)/(located)/+layout.server.ts`, deliberately: same `SUPABASE_COOKIE_PREFIX`, same name/value projection, same exclusion of this application's genuinely `httpOnly` cookies. Duplicating the FILTER while sharing the CONSTANT is the point — a future `cookieOptions.name` change moves one name and every array follows it, instead of one array silently emptying and leaving an anonymous client that raises no error.
 *
 * The constant arrives through `#lib/api/dataProvider.ts` rather than from the client module it is defined in, because the adapter-boundary guard bans that module's path at every route outside its allowlist. The seam re-exports the constant and the cookie type for that reason. This file needs no allowlist entry: the guard fires on the banned import paths and on a specific member access, and this file does neither.
 */

import { SUPABASE_COOKIE_PREFIX } from '#lib/api/dataProvider.ts';
import type { UniversalCookie } from '#lib/api/dataProvider.ts';

export async function load({ cookies, locals, params }) {
  // Tracked, so that SvelteKit reruns this load when the URL names another project.
  void params.project;

  // ⚠ THE FILTER BELOW IS A DATA-PROTECTION BOUNDARY, NOT A TIDINESS MEASURE, and the reasoning is the same one written out at `routes/+layout.server.ts`. Everything a server load returns is serialised into the HTML and is readable by client JavaScript. The unfiltered read on the next line also yields the OIDC state and nonce replay/CSRF guards, the entity-type selector and the identity provider's arrival marker — all set `httpOnly: true` — and serialising any of them would defeat that flag outright. `requestCookies` is a LOCAL and never a return value; only `supabaseCookies` leaves this function. The prefix is imported and NEVER spelled: an inline literal would match nothing after a storage-key rename while continuing to compile, lint and run, the array would go empty, the rebuilt client would find no session, and the server-rendered pass would silently become anonymous — no throw, no log, no failing test.
  const requestCookies = cookies.getAll();
  const supabaseCookies: Array<UniversalCookie> = requestCookies
    .filter(({ name }) => name.startsWith(SUPABASE_COOKIE_PREFIX))
    .map(({ name, value }) => ({ name, value }));

  // The request's project, a public id; `null` when the request names none, and the universal load then answers 404.
  return { supabaseCookies, projectId: locals.projectId ?? null };
}
