# Findings

Open findings of the security audit, most severe first within each phase's batch. Each is judged at the commit its register rows name. A finding is closed by a change that makes its register rows `pass`, or set aside by an exception under `POLICY.md` § 8.

**Severity.** _High_: a person with ordinary access, or none, can harm other users or their data. _Medium_: a missing layer of defence, or harm limited to availability or cost. _Low_: a gap in documentation or hygiene.

**Status of this file:** in progress. Phases 311 (ASVS V1 to V5) contributed so far.

## F-001 No security response headers — High

**Fails:** ASVS V3.4.1 (HSTS), V3.4.3 (Content-Security-Policy), V3.4.4 (`X-Content-Type-Options`), V3.4.5 (Referrer-Policy), V3.4.6 (`frame-ancestors`).

**What.** No response of the application carries any of these headers. `apps/frontend/kit.config.js` sets no `csp`; `src/hooks.server.ts` sets no headers; the CloudFront distribution (`infra/modules/frontend-service/edge.tf`) has no response headers policy. The one exception is `/admin/programs`, which sets `frame-ancestors 'none'` for itself. A search of the repository for each header name finds nothing else.

**Why it matters.** Any page can be framed by another site (clickjacking of the Admin App), a first visit over `http://` is not pinned to HTTPS, and nothing limits what an injected script or element may load or where it may send data. The session cookie is readable by script by design (F-004), so a Content-Security-Policy is the layer that is meant to stand behind the sanitizer.

**Fix (small).** A CloudFront response headers policy in the `frontend-service` module for HSTS (one year, subdomains), `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `frame-ancestors 'none'`; SvelteKit's `kit.csp` in nonce mode for scripts, with `object-src 'none'`, `base-uri 'none'` and the Supabase, storage and analytics origins named. The project's theme `<style>` and uploaded fonts need a place in the policy. A unit test that asserts the headers on a built server's response.

## F-002 A contestant can place forms, images and page-covering elements on a public profile — High

**Fails:** ASVS V1.3.1, V1.3.3 (partial).

**What.** A signed-in candidate may update `info` on their own row (`303-column-grants.sql:38-50`), directly through the database's REST interface, so no form check applies. The Voter App renders it with `{@html sanitizeHtml(nakedEntity.info)}` (`dynamic-components/entityDetails/EntityInfo.svelte:62`). `sanitizeHtml` (`lib/utils/sanitize.ts:9`) uses DOMPurify's whole HTML profile. Run against this sanitizer, these pass unchanged: `<img src="https://other.example/px.gif">`, `<form action="https://other.example"><input type="password">…</form>`, `<div style="position:fixed;inset:0;z-index:9999">…</div>`, `<video src=… autoplay>`. Scripts, iframes and `javascript:` links are removed. The same sanitizer renders candidates' text answers and link lists (`components/infoAnswer/InfoAnswer.svelte`).

**Why it matters.** A candidate, or anyone who takes over a candidate's account, can cover their profile page with a fake sign-in or survey form that posts to their own server, or load an image from their own server and so learn the address and time of every voter who opens the profile. No script is needed for either. Not reproduced in a browser yet; confirmed from the code and by running the sanitizer.

**Fix (small).** Render contestant-written text with the strict sanitizer that already exists for project content (`sanitizeContentHtml`: a dozen text elements, links to `http(s)`, `mailto` and `tel` only, no `style`, no images, no forms), or as plain text. Keep the wide profile only for text an administrator wrote, or drop it. A unit test with the four strings above.

## F-003 Storage takes any file of any type up to 500 MiB from any contestant — Medium

**Fails:** ASVS V5.2.1, V5.2.2, V1.3.4 (partial).

**What.** The buckets are created with a size limit of 500 MiB per object and no `allowed_mime_types` (`400-storage.sql:60-69`). The insert policy lets a contestant write under their own entity's folder in the public bucket (`entity_insert_public_assets`). The extension allowlist and the image-type check live only in the application's upload helper (`adapters/supabase/utils/entityImageUpload.ts`, `lib/admin/imageUpload.ts`), which a direct call to the Storage interface does not pass through. The careful SVG sanitizer (`server/branding/sanitizeSvg.ts`) guards the branding uploads only.

**Why it matters.** A contestant can use the deployment as public file hosting for anything, including HTML or scripted SVG served from the storage host, and can run up storage and transfer cost without limit on the number of objects.

**Fix (small).** `allowed_mime_types` on both buckets (the image types, WOFF2 for fonts, and the video and caption types where a project uploads them), a per-object limit of a few MiB for entity folders (a policy predicate on `metadata->>'size'`, or a separate bucket), and a cap on objects per entity folder.

## F-004 Session cookies are readable by script and carry no name prefix — Medium

**Fails:** ASVS V3.3.1, V3.3.3, V3.3.4.

**What.** The Supabase session cookies are written with `httpOnly: false` (`lib/supabase/server.ts:33`), deliberately: the browser client reads them to call the database directly, and two layouts forward them into the page data. No cookie uses the `__Host-` or `__Secure-` prefix (`lib/cookies/index.ts`; the Supabase cookie's name is the library's `sb-…-auth-token`).

**Why it matters.** Any script injection becomes a session theft, of an administrator's session included. That is the standard trade-off of a browser that talks to Supabase directly; it is acceptable only with a strict Content-Security-Policy and a strict sanitizer behind it, and both are missing today (F-001, F-002).

**Fix.** Fix F-001 and F-002 first. Then decide, as an architecture question for Phase 319: keep the direct browser client and record the exception with CSP as its compensating control, or move signed-in reads and writes behind the server so the cookie can be `HttpOnly` (large). The prefix: rename the application's own cookies to `__Host-…` (small; `assert:cookie-names` already lists them) and set the Supabase client's `cookieOptions.name`.

## F-005 No size or shape limits on what a contestant can store in their public row — Medium

**Fails:** ASVS V2.2.1, V2.4.1 (partial), V2.1.3 (partial).

**What.** A candidate may update `info`, `custom_data`, `short_name`, `first_name`, `last_name`, `color`, `image` and `answers` on their own row. `answers` is validated against the question's type and `color` against a shape, but nothing in the database bounds the length of `info`, of `custom_data`, of the names or of a text answer and its explanation (`102-entities.sql`, `105-answers.sql`, `011-validation-functions.sql` hold no length check; `feedback` and `support_tickets` do). `custom_data` has no shape check at all.

**Why it matters.** Every voter's browser downloads every candidate of their constituency. One candidate storing megabytes in their row slows or breaks the results for all of them, in the last days before an election if they choose. The application's own forms limit lengths, but the database accepts a direct call.

**Fix (small to medium).** Check constraints or a trigger: byte limits on each text column and on the whole of `answers` and `custom_data`, an allowlist of `custom_data` keys a contestant may write, and a per-text-answer limit taken from the question's settings with a default.

## F-006 An unused GraphQL interface is exposed — Low

**Fails:** ASVS V4.3.2.

**What.** `graphql_public` is among the schemas the API exposes (`apps/supabase/supabase/config.toml:16`, `infra/modules/supabase/hosted-settings.json` `db_schema`). The application never calls GraphQL. On a Supabase project the `pg_graphql` extension answers at `/graphql/v1` with introspection on, for anyone holding the publishable key, which is public. To be confirmed against a running stack in the runtime pass.

**Why it matters.** Row-level security still applies, so no data beyond the REST interface's is reachable; but it is a second query language over the same tables, with nested queries, that nobody tests or watches.

**Fix (small).** Remove `graphql_public` from the exposed schemas in both files and drop the extension in a migration.

## F-007 The Edge Functions answer any origin — Low

**Fails:** ASVS V3.4.2 (partial).

**What.** `functions/_shared/cors.ts` sets `Access-Control-Allow-Origin: *` on every function's answer. No cookie is involved (callers send a bearer header), so this is not a session risk; the standard asks that a wildcard never accompany sensitive content, and `account-access` answers questions about codes and addresses.

**Fix (small).** Answer with the request's origin only when it is one of the deployment's own (the served project's verified hosts, which the functions already resolve), and with no CORS header otherwise.

## F-008 The three applications share one origin in a single-project deployment — Low

**Fails:** ASVS V3.5.4 (partial).

**What.** In `single` mode the Voter App, the Contestant App and the Admin App are served from one hostname, so content shown to voters and an administrator's session live in the same origin. In `host` mode the Admin App has the central host to itself.

**Why it matters.** It makes every injection in voter-facing content (F-002) a risk to administrators.

**Fix.** Document `host` mode, or a separate admin hostname, as the recommended production shape; decide in Phase 319 whether `single` mode should refuse to serve the Admin App on the voters' host (medium).

## F-009 API paths redirect plain HTTP instead of refusing it — Low

**Fails:** ASVS V4.1.2.

**What.** Both CloudFront behaviours use `viewer_protocol_policy = "redirect-to-https"` (`infra/modules/frontend-service/edge.tf:116,126`), `/api/*` included. A client that sends a bearer token or form over plain HTTP gets a redirect after the data has already crossed the network in clear.

**Fix (small).** A behaviour for `/api/*` with `https-only`. With HSTS (F-001) browsers stop making the plain request at all.
