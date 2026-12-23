# Phase 272: Central Bank-ID Callback and Multi-Host Probes — Research

**Researched:** 2026-12-20 on `e0e31497c` (`feat/multi-tenant-foundations` = origin; Phase 271 verified, its three human items deferred)
**Domain:** OIDC (Idura JAR + `private_key_jwt`) relayed through one central callback in `host` mode; host-list inputs for the deployed smoke run, the conformance probe and the k6 load check
**Confidence:** HIGH for the tree (every finding was read from it, with file and line); MEDIUM for five behaviours named as assumptions (A1–A5), each settled by the first task that depends on it; LOW for the two provider-side facts (A6, A7), which only the operator's provider registration can settle
**Mode:** subagent research for `/gsd:plan-phase`; no stack and no E2E were run (Docker is down in this container). One unit run: `apps/frontend` vitest over `src/routes/api/oidc`, `src/lib/routes/hostRoutes.test.ts` and `src/lib/server/project`, 8 files and 279 tests passed (the baseline).

<user_constraints>
## User Constraints

There is no `272-CONTEXT.md` yet. The constraints below are the standing ones the planner must honour; they are copied or quoted from their sources.

### Locked by the roadmap, the requirements and the operator rulings
- **INFRA-04** (REQUIREMENTS.md:220-225), verbatim: "Bank-ID sign-in uses one central callback host registered once with the identity provider: the tenant host's authorize step carries the tenant in a signed, browser-bound `state`; the central callback verifies the token and registers the identity in the named project; it returns the browser to the tenant host, which establishes the session on its own origin; the return host is checked against `project_domains`, so the callback is no open redirect; the central host is a reserved name inside the tenant zone. Today's state, nonce and PKCE cookies are bound to the host that set them, so the design either scopes them to the zone or keeps the code exchange on the tenant host; the phase decides which and proves the browser binding."
- **INFRA-05** (REQUIREMENTS.md:226), verbatim: "The deployed probe, the smoke run and the load check accept a list of hosts, and the load check has a multi-project scenario."
- **Roadmap § Phase 272 success criteria** (ROADMAP.md:350-359): SC1 the central `redirect_uri`, signed browser-bound `state`, return to the tenant host which sets the session on its own origin, the callback on the central host (the Admin App's, a reserved name inside the tenant zone); SC2 a `state` naming an unverified host, a tampered `state` and a `state` from another browser are each refused, **each check seen failing when disabled**; SC3 a third subdomain project signs in by bank ID with no change to provider or Supabase settings; SC4 the probe, smoke and load check accept a host list, the load check has a multi-project scenario.
- **RES-01** (REQUIREMENTS.md:53): the central host is a deployment host that "serves the Admin App and the bank-ID callback of INFRA-04"; deployment hosts answer 404 for every voter and contestant route.
- **Rulings 2026-12-13:** one shared identity provider (per-project provider clients are out of scope); `host` mode is Supabase only; the upstream ships no multi-project UI.
- **Standing rules** (ROADMAP.md:25-35): `single` mode unchanged and the default; `deploy-nuortenvaalikone` must need no setting change; every new guard is seen failing (a negative control), and the roadmap names "the open-redirect check on the central callback (INFRA-04)" explicitly; at most one migration per phase, written late; new user-facing strings in all seven locales; WCAG 2.1 AA on any new surface; comment hygiene; the Svelte 5 context destructuring rule.
- **Operator touchpoint** (ROADMAP.md:48): "registering the one central callback URL with the identity provider (Signicat/Idura client settings), and the Terraform for the central callback host."

### The operator's E2E policy of 2026-12-18 (supersedes ROADMAP SC4's "closes on a green full E2E run")
Quoted from `271-CONTEXT.md` § Revision 2: "the full suite runs only at milestone completion, and new features' tests are integrated into the canonical suite only there; at a phase's completion only a targeted existing spec that fits is run, not the full suite, or preferably a throwaway tightly scoped E2E test on the existing fixtures; in single plans only tightly scoped throwaway tests, if needed." The 271-10 form of a throwaway test: `tests/tests/specs/_scratch/<name>.scratch.spec.ts`, an opt-in project collected only under its own environment flag, refused without `--project`, no `tests/README.md` row, no `E2E-EXPECTED.json` entry, joining the canonical suite at Phase 274 (`tests/tests/specs/_scratch/README.md`). CLAUDE.md's cardinal rule still holds for every run made: red or did-not-run blocks, void is not evidence.

### Operator directives in this session
- "Defer the 3 items and continue" (Phase 271's three human items deferred to before milestone close).
- Research only: no stack, no E2E, no commit, nothing edited but this file.

### Claude's discretion (to be confirmed in an operator round)
Every ★ in § Decision options below. None is locked yet.

### Deferred / out of scope
- Phase 270 Q8's gap, "an Admin App recovery asked from the central host itself names no project and is still refused" (270-10-SUMMARY.md:126): not INFRA-04/05; see Open Question Q-SCOPE.
- Cookie scope of the **session** (Supabase auth cookies), which Phase 261 separates from the flow-cookie choice (GLOBAL-CONTESTANT-USERS.md:313-316); the global contestant home (Future Requirements).
- Custom domains per project (Future Requirements), though the recommended design must not preclude them.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INFRA-04 | One central bank-ID callback, signed browser-bound `state`, `project_domains` return-host check, session on the tenant origin | F1–F9, § Decision options D1–D6, P1–P14, the round-trip test plan |
| INFRA-05 | Deployed probe, smoke run and load check take a host list; load check has a multi-project scenario | F10–F13, § Decision options D7–D9, P15–P18 |
</phase_requirements>

## Summary

Bank-ID today is a host-bound OIDC flow in the frontend server. `POST /api/oidc/authorize` builds an Idura JAR whose `redirect_uri` is the request's own origin plus `/api/oidc/callback`, and sets five host-only `httpOnly` cookies (`oidc_state`, `oidc_nonce`, `oidc_entity_type` / `oidc_intent`, `oidc_locale`). `GET /api/oidc/callback` compares the returned `state` with the cookie, redeems the code with `private_key_jwt`, decrypts and verifies the id_token, calls the `identity-callback` Edge Function with `IDENTITY_CALLBACK_SERVER_SECRET`, and calls `verifyOtp` on the sign-in token, which sets the session on that host. Three facts change the requirement's framing. **There is no PKCE.** **The nonce is stored but never compared with the token's claim.** **The `state` is an unsigned random UUID.** In `host` mode every tenant host would today register its own `redirect_uri` with the provider, and `/api/oidc/**` is a `tenant` route class, so the central host answers it 404.

The recommended design (★) is **D1(b), the code exchange kept on the tenant host, with a stateless relay on the central host.** The tenant's authorize step signs `state` (HS256 JWS with `jose`, already a dependency, keyed by an HKDF subkey of `IDENTITY_CALLBACK_SERVER_SECRET`). The signed state carries the tenant origin, the project, a random flow id and an expiry, and the exact string is kept in the tenant's host-only `oidc_state` cookie. The provider redirects to one URI on the central host. The central route checks only the signature and the return host: the host must not be a deployment host, `project_for_host` must answer it, and the answer must equal the state's project. It then answers 303 to `https://<tenant>/api/oidc/callback?code&state` (or `error&state`). The tenant callback runs almost unchanged: cookie equality (the browser binding), the signature, `host == url.host` and `project == locals.projectId`. It then redeems the code with the **central** `redirect_uri`, registers in its own project and sets the session on its own origin.

Option (a), zone-scoped flow cookies, is rejected on evidence. It still needs a tenant-side binding for the session hand-off. It exposes the flow cookies to every sibling subdomain. Two flows in two tenant tabs overwrite each other's zone cookie. It can never serve a custom domain. Option (c), the central host redeems the code and registers, then hands an encrypted, browser-bound sign-in token to the tenant, matches INFRA-04's second bullet literally, at about twice the code. Choosing (b) rewrites SC1's "the central callback verifies the token" as "the tenant host verifies the token", which the requirement's own last sentence allows. That makes it **the phase's one stop item.**

INFRA-05 touches four artifacts:
- the deployed smoke entry (`yarn test:e2e:deployed`, its gate in `tests/tests/utils/deployedTarget.ts`, which pins one project and one origin from tfvars);
- the hosted conformance probe (`infra/scripts/probe-hosted.mjs`, Supabase-only, reads one `public_project_id`);
- the deploy workflow's served-build reads (`deploy.yml:888-909`, one `$DOMAIN`);
- the k6 voter load check (`infra/scripts/load-check.sh`, one `--base-url`, one journey).

Each gains an optional host list whose absent value is today's behaviour, so `single` mode and `deploy-nuortenvaalikone` are untouched. **No migration and no pgTAP file are needed** (F7). **No new Terraform resource is needed** for the central host: Phase 264's wildcard certificate, alias and DNS already cover `<central_host_label>.<tenant_zone>`, and its default behaviour caches nothing and forwards the query (F9). The operator touchpoint is the Idura dashboard registration of the one central redirect URI (manual, not Terraform) and the pending 264 applies.

**Primary recommendation:** D1(b) relay, signed state in both modes, the central origin derived from the deployment host and the request's scheme and port (no new variable); a scratch host-mode E2E round trip under one new opt-in flag, coordinated with Phase 273's preflight; INFRA-05 as optional `--host`/`SMOKE_HOSTS` lists with a k6 multi-scenario run.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Build the JAR, sign `state`, set the flow cookies | Frontend server (tenant host, `POST /api/oidc/authorize`) | — | The Idura signing key and the state key are server secrets; the cookies must be host-only on the tenant |
| One registered `redirect_uri`; verify state signature and return host; 303 relay | Frontend server (central host, new `central` route) | Database (`project_for_host`) | The provider sees one URI; the return-host authority is `project_domains` |
| Browser binding (cookie == state), code exchange, token verification | Frontend server (tenant host, `GET /api/oidc/callback`) | Idura token endpoint | Unchanged binding; the code is redeemed with the central URI |
| Register the identity in the project; mint the sign-in token | Edge Function `identity-callback` | Database (`identity_*` RPCs) | Unchanged; the project comes from the tenant's `locals.projectId` |
| Session on the tenant origin | Frontend server (tenant, `verifyOtp`) | Supabase Auth | Cookies set on the tenant's own response |
| Host lists for smoke, probe and load check | Operator tooling (`tests/`, `infra/scripts/`, `deploy.yml`) | — | Ops-only; no product code |

## Findings

### F1. The authorize step today
- `apps/frontend/src/routes/api/oidc/authorize/+server.ts:32-83`. It answers 404 when `locals.projectId` is undefined (`:34`). For a registration it reads the project's settings anonymously and decides the type with `identityProviderEntityType` (`:43-58`).
- `:61`: `redirectUri = new URL(ROUTE.ContestantAppIdentityProviderCallback, url.origin).href`, so it is the request's own origin. That was already true after RES-03 (`265-VERIFICATION.md:37`).
- `:63-74` sets the cookies `COOKIE.oidcState` = `result.state`, `oidcNonce`, `oidcEntityType` or `oidcIntent`, and `oidcLocale`, all with `OIDC_FLOW_COOKIE_OPTIONS`, and answers `{ authorizeUrl }`.
- `OIDC_FLOW_COOKIE_OPTIONS` (`apps/frontend/src/lib/cookies/index.ts:42-48`): `httpOnly`, `secure`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 600`, **no `domain`**, so every flow cookie is host-only.
- Idura provider (`apps/frontend/src/lib/api/utils/auth/providers/idura.ts:66-103`): `state = crypto.randomUUID()` and `nonce = crypto.randomUUID()`, both inside an RS256-signed JAR with `redirect_uri`, `ui_locales` and `aud: https://${IDURA_DOMAIN}`. The authorize URL carries only `client_id` and `request`.
- **No PKCE anywhere.** A search for `code_verifier`/`pkce` in `apps/frontend/src` and `functions/` finds only `@supabase/ssr`'s own `-code-verifier` cookie name (`lib/supabase/universal.ts:11`). INFRA-04's "state, nonce and PKCE cookies" is therefore two cookies, not three [VERIFIED: grep].
- **The nonce is not verified.** `providers/types.ts:99`: "The id_token's `nonce` claim is not compared with it." `callback/+server.ts:91-95` only deletes the cookie. A pre-existing gap, not introduced here; see D6.

### F2. The callback today
- `apps/frontend/src/routes/api/oidc/callback/+server.ts:41-120`. It answers 404 without a project (`:44`) and reads and deletes the type, intent and locale cookies on every path (`:50-55`).
- The provider's `error` and a missing `code` are each mapped to a code and redirected to the error screen (`:57-65`), before any binding check.
- **The binding** (`:72-77`): `storedState === returnedState`, otherwise `invalid_state`. The comment names the login-CSRF shape this stops.
- The exchange uses `redirectUri = url.origin + url.pathname` (`:69`). **That is the line that must change in host mode**: the token request's `redirect_uri` must equal the one in the JAR (RFC 6749 §4.1.3) [ASSUMED: standard OAuth rule; not checked against Idura's docs in this session].
- `signInThroughIdentityCallback` (`:157-231`): checks the type again against the matrix, invokes the function with the server secret (`lib/server/auth/identityCallback.ts:43-77`) and runs `locals.supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })` (`:221`). The session cookies are written on **this** response, on **this** host; it sets the arrival marker and lands on the Contestant App home in the recorded locale.
- Unit coverage: `callback/server.test.ts`, with three state-binding cases (`:198-219`), "exchanges for the callback on the origin it arrived on" (`:234`), the 404 without a project (`:248`) and about 40 more. `authorize/server.test.ts` [VERIFIED: vitest run, green].

### F3. `identity-callback` (Edge Function)
- `apps/supabase/supabase/functions/identity-callback/index.ts:1-40`. It refuses without the `x-identity-callback-secret` header (step 0), reads the project from the body ("reads none from its environment", `:24`), and decrypts and verifies the token again (iss, aud). A `sign_in` creates nothing (`:15`); registration decides the type through `public.identity_provider_entity_types`.
- `identity_provider_entity_types` refuses every type when `private.project_contestant_app_closed(p_project_id)`, which is true for any project whose `status <> 'active'` (`schema/301-auth-functions.sql:758-775`). So a suspended or archived project already registers nobody [VERIFIED: schema read].
- It is not behind Phase 270's served-project gate (`_shared/servedProjectEnv.ts` is used by the four mailing functions only). Under D1(b) it needs none: the caller is the frontend server holding the secret, and the project is the tenant host's resolved project.
- **The function needs no change under D1(b).** Under D1(c) it is unchanged too, since the central server calls it with the state's project.

### F4. Host resolution and the route classes (Phase 265)
- `lib/server/project/resolution.ts:50-66`: `single` reads `PUBLIC_PROJECT_ID`; `host` reads `DEPLOYMENT_HOSTS` (comma list, normalised, `ReadonlySet<string>`, insertion order kept). No variable names "the central host" separately; the frontend-service module sets `DEPLOYMENT_HOSTS = "${central_host_label}.${tenant_zone}"`, exactly one host (`infra/modules/frontend-service/main.tf:28`).
- `lib/server/project/projectResolutionHandle.ts:46-84`: `single` serves every route with the pinned project. In `host` mode a deployment host serves `central` and `any` routes with `projectId = undefined`, `hostClass = 'deployment'`; a tenant host serves `tenant` and `any`; anything else is 404, and an unreadable host is 503.
- `lib/routes/hostRoutes.ts:24-37`: `{ routeId: '/api/oidc', below: true, hostClass: 'tenant' }`. `routeHostClass` takes the **first** matching entry (`:46-48`), so a more specific entry for a central route under `/api/oidc` must come **before** it, or the route must live outside `/api/oidc`. `hostRoutes.test.ts:45` pins `/api/oidc/callback` as `tenant`.
- `hostProjectMemo.ts:1-80`: `hostProjects.resolve(host)` keeps a 60 s positive and a 10 s negative memo, a 2 s bound and a 1024-entry cap, and answers `string | null | 'unavailable'`. The tenant hook already uses it, so a central check through the same memo agrees with what the tenant host serves.
- In `vite dev` the startup rule is skipped (`hooks.server.ts:239-240`), so a host-mode dev server needs only `PROJECT_RESOLUTION=host` and `DEPLOYMENT_HOSTS`; `url.host` is the request's `Host`. Vite 8.3.8 admits `localhost` and every `*.localhost` host by default (`node_modules/vite/dist/node/chunks/node.js:16921-16933`) [VERIFIED: source read].

### F5. `project_domains` and the return-host authority (Phase 262)
- `schema/306-project-domains.sql:283-305`: `public.project_for_host(p_host)` is SECURITY DEFINER, executable by `anon` and `authenticated`, and normalises the host itself (trim, lower-case, cut at `:`, strip trailing dots). It answers the project only for a **verified** host of a **non-archived** project; suspended projects still resolve.
- Reserved labels: `private.project_domain_reserved_labels()` = `www, admin, auth, api, origin, mail` (`:41-45`), plus `private.deployment_settings.reserved_subdomains`, which bootstrap says must hold "the central host's first" (`schema/109-deployment-settings.sql:32`; `infra/scripts/bootstrap-deployment.sql:33`). So with the default `central_host_label = admin` no project can take the central host's label. With another label the operator must list it in `BOOTSTRAP_RESERVED_SUBDOMAINS`, an existing rule.
- 264's verification sets a **written rule for 265 and 272**: "a tenant host taken from a request is checked against `project_domains` before any link or redirect is built for it, never against the allow list alone" (`264-VERIFICATION.md`, gap 1 `missing[2]`). The Supabase wildcard redirect entry is not a host boundary (`?`-suffix hosts are admitted by GoTrue v2.198.0). D1(b) never uses the auth service's allow list: `verifyOtp` with a `token_hash` takes no `redirect_to`.

### F6. The central host and its origin
- Central host = `<central_host_label>.<tenant_zone>` (default `admin`). The Edge Functions know it as `ADMIN_ORIGIN` (`infra/modules/supabase/function-secrets.tf:51`); the frontend knows it only as the `DEPLOYMENT_HOSTS` entry. Locally, the Phase 270 E2E uses `ADMIN_ORIGIN=http://admin.localhost:5173` (`tests/scripts/e2e-run.sh:25`).
- Phase 271's hand-over ("deep links on the central host keep sub-paths") concerns the Admin App's landing redirect in `namedProjectHandle.ts`, which only `/admin/**` meets. A central OIDC route outside `/admin` is not caught by it [VERIFIED: route table read].

### F7. Schema
- Last migration `00045_support_tickets.sql` (after 271's renumbering to `00038`–`00045`); the next is `00046`. Last pgTAP `99-support-queue.test.sql`; the next is `99a-<name>.test.sql` (271-RESEARCH F11's convention) [VERIFIED: ls].
- **No schema change is needed.** `project_for_host` is already anon-callable, and it is exactly the return-host check. The registration path refuses non-active projects (F3). A pgTAP addition would only re-assert what `85-project-domains.test.sql` and `97-project-primary-host.test.sql` already cover.

### F8. The E2E harness for identity providers
- `tests/scripts/e2e-run.sh:140-156, 913-1069`: per run it generates an Edge env file and a frontend env (`$IDP_DIR/frontend.env`, sourced into the dev server at `:1567`). It starts the mock issuer (`tests/tests/support/mockOidcIssuer.ts`, HTTPS on `127.0.0.1:${MOCK_OIDC_PORT:-9443}`) and a JWKS server for the edge runtime, and serves `identity-callback` with `--no-verify-jwt`. The dev server trusts the mock's certificate through `NODE_EXTRA_CA_CERTS`.
- The mock (`mockOidcIssuer.ts:7-9, 239-263`) decodes the JAR **without verifying** it and redirects to **whatever `redirect_uri` the JAR names**. At the token endpoint it checks only the code (single use), **not** `redirect_uri`. As it stands it cannot show that a tenant's own callback is refused by the provider, nor that the exchange used the central URI; see D5.
- Projects: `bank-auth` (14 tests, calls the function directly, `data-setup-base` only); `contestant-identity-provider` (34) and `contestant-identity-provider-matrix` (14) drive the browser flow through authorize and callback. `playwright.config.ts:550`: "An isolated `--project=contestant-identity-provider` run … pulls the whole chain transitively and takes full-suite time." All three run in the default suite in `single` mode (`restack/E2E-EXPECTED.json`, total 1199).
- Host mode in E2E today: only the **Edge Functions** (`PLAYWRIGHT_EDGE_HOST_MODE`, project `edge-host-mode`, `FRONTEND_PORT=5173` required, `playwright.config.ts:1243-1270`). **No run serves the frontend in host mode.** Its links on `http://<label>.localhost:5173` were checked by origin only; "Opening it end to end on a host-mode frontend … belongs to 273's harness" (270-10-SUMMARY.md:131).
- The preflight (`tests/global-setup.ts:72-99`) runs `assertServedApp` (`/@fs`, any host) and then `assertServedProject` at `baseURL` **before** `ensureProject()`. In host mode, `baseURL` must therefore be a tenant host already mapped to the suite's project before Playwright starts. That is Phase 273's territory ("273 owns the preflight", ROADMAP.md:80).
- Local tenant hosts: there is no local `tenant_zone`. The 270 harness writes **custom** verified hosts through the test-only definer `public.test_project_primary_host_set` (`apps/supabase/supabase/tests/fixtures/edge-host-mode.psql`), installed only under `PLAYWRIGHT_EDGE_HOST_MODE`. `create_project` needs a subdomain, so it needs `tenant_zone` (OV103 without one).

### F9. Infrastructure for the central host (Phase 264, built, hosted apply pending)
- `infra/modules/frontend-service/edge.tf`: the wildcard viewer SAN, the alias and the wildcard A/AAAA records cover `admin.<zone>`. The default behaviour has `Managed-CachingDisabled` and `AllViewerExceptHostHeader`, with the query strings and cookies forwarded, and the viewer-host function writes `x-forwarded-host` (`:115-131`). **A relay route needs no new Terraform** [VERIFIED: file read].
- The provider registration is **not** in Terraform: `tests/IDURA-TEST-RUNBOOK.md:164-172` ("Step 4 — Register in the Idura dashboard … Redirect URI (exact match)"). The roadmap's "Terraform for the central callback host" is satisfied by 264's resources plus their pending apply (`264-HUMAN-UAT.md`).
- The Idura variables reach the task only when `identity_provider_type` is set (`task-environment.json:130-189`). `IDENTITY_CALLBACK_SERVER_SECRET` is required at start whenever `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` is set (`lib/server/startup/requiredEnv.ts`, `identityProviderStartupProblems`). **Every server that can start a bank-ID flow therefore holds a high-entropy secret** from which a state key can be derived [VERIFIED: code read].

### F10. The deployed smoke run
- `package.json:67`: `test:e2e:deployed` = `playwright test -c ./tests/playwright.deployed.config.ts`. One project, `deployed-smoke`, enforced by `assertSmokeProjects` (`tests/tests/utils/deployedTarget.ts:437-470`): "exactly one project named deployed-smoke". Specs: `tests/tests/deployed/{voter,contestant,caller-limit}.smoke.ts`.
- The gate `runDeployedGate` (`deployedTarget.ts:25-50`) reads `/api/health` (build = `SMOKE_EXPECTED_SHA`) and `/` (served origin, `data-project-id` = tfvars `public_project_id`) of one `baseURL`. That is `SMOKE_BASE_URL`, or `public_origin` of `infra/envs/<SMOKE_DEPLOYMENT>/supabase/terraform.tfvars`. "No input can name a target its tfvars does not" (`:12`). The contestant's credentials are sent only to `public_origin` (`:430`).
- `deploy.yml:862-909` runs it after the rollout, then re-reads `https://$DOMAIN/api/health` once.

### F11. The hosted conformance probe
- `infra/scripts/probe-hosted.mjs` and `probe/{checks,expected,sources}.mjs`: Supabase-only (Management API, public API, catalog). Of hosts it knows `public_origin` and `tenant_zone` (for `auth.site-url` and `auth.redirects`). `rows.read-whole` reads nominations of the one `public_project_id`. It reads no frontend host and no `project_domains`. The deploy pipeline runs only `--check functions.deployed --check functions.verify-jwt` (`deploy.yml:749`).
- **"The deployed probe" in INFRA-05 is ambiguous.** AUDIT.md:178 says "Logs and probes should carry the project or host (`/api/health` and `/api/diagnostics` are process-wide). The deployed smoke probe needs a list of hosts." That reads as the smoke gate plus `/api/health`, not `probe-hosted.mjs`. See D8.

### F12. The load check
- `infra/scripts/load-check.sh` (434 lines) and `load-check/{voter-journey.js,journey.js,thresholds.js,figure.mjs,common.sh}`, k6 2.4.0 by digest. One `--base-url` (an https origin typed twice with `--confirm-target`, or `http://host.docker.internal:<port>`) and one `--journey` whose `base` must equal it. The journey may reach only the base host and **one** Supabase host. It prints per-step lines and `figure_journeys_per_minute`. A `--self-test` runs the refusal cases with a stand-in docker; unit test `infra/scripts/load-check.test.ts`.
- Journeys embed the project id in their data requests (`staging-journey.json:28-73`), so each tenant needs its own journey; `journey-from-trace.mjs` records one from a Playwright trace.
- k6 runs in Docker with `host.docker.internal` mapped to the gateway. A local multi-tenant dry run needs `--add-host <label>.localhost:host-gateway`, because inside the container `*.localhost` is the container's own loopback [ASSUMED: Docker DNS behaviour; settle in the task].
- `candidate-load-check.sh` (sessions per minute) is single-target too; INFRA-05 names only "the load check", and the multi-project scenario is the voter one (AUDIT.md:171).

### F13. Unit suites the phase touches
- Frontend: `src/routes/api/oidc/{authorize,callback}/server.test.ts`, `src/lib/routes/hostRoutes.test.ts`, `src/lib/server/project/resolution.test.ts`, `projectResolutionHandle.test.ts`, `src/lib/routes/route.test.ts` / `routeConsistency.test.ts` if a ROUTE constant is added.
- Tests utilities: `tests/tests/utils/deployedTarget.test.ts`, `deployedSmokeGuards.test.ts` (`yarn test:unit:tests`).
- Infra: `infra/scripts/{load-check,probe-hosted}.test.ts`, `deploy-workflow.test.ts` / `workflows.test.ts` if `deploy.yml` changes (`yarn test:unit:infra`).
- Lint guards a change may meet: `scripts/assert-cookie-names.mjs` (no new cookie literal), `scripts/assert-project-scoped-queries.mjs`, the eslint `locals.supabase` allow-list (`apps/frontend/eslint.config.mjs:46-51`: `routes/api/oidc/callback/+server.ts` and `lib/server/auth/identityCallback.ts` are listed; **a new file that calls `locals.supabase.auth.verifyOtp` needs its own entry**), `assert:env-pair-registry` / CFG audit (only if a new env variable is added).

## Decision options

★ marks the recommendation. "Stop" means hard to reverse, or a change to an operator-approved text, so it goes to the operator round.

### D1. Where the code is redeemed (INFRA-04's open choice) — **STOP**

| | (a) Zone-scoped flow cookies, central host does everything | ★ (b) Code exchange on the tenant; central host is a signed-state relay | (c) Central host redeems and registers; encrypted hand-off to the tenant |
|---|---|---|---|
| Flow cookies | `Domain=.<zone>`, readable and settable by every sibling tenant | Host-only on the tenant (today's) | Host-only on the tenant |
| What the central host does | Compares the cookie, redeems the code, calls `identity-callback`, then must hand a sign-in token to the tenant | Verifies the state signature and the return host, 303 to the tenant | Verifies the signature and the host, redeems, calls `identity-callback`, 303 with an encrypted `{token_hash, flowId, host, exp}` |
| Browser binding | The zone cookie on central; **and** the hand-off to the tenant still needs its own binding, or it is a login-CSRF vector | Tenant: cookie == state before the code is redeemed (today's check, its tests kept) | Tenant: hand-off `flowId` == the host-only cookie before `verifyOtp` |
| Open redirect | Host check needed | Signature + `project_for_host(host) == state.project`, host not a deployment host | Same as (b) |
| Login CSRF | Covered by the zone cookie, except at the hand-off | Covered (the attacker's state never equals the victim's cookie) | Covered at the tenant; the central host may redeem an attacker's own code first (harmless: their own identity) |
| Cookie tossing / sibling exposure | **Yes**: any tenant host can set or read `oidc_*` for all | No | No |
| Two concurrent flows in two tenant tabs | **Collide** (one zone-wide `oidc_state`) | Independent | Independent |
| Future custom domain (`vaalit.example.fi`) | **Impossible** (not in the zone) | Works (any verified host) | Works |
| Bearer secret in a URL | The hand-off token | Only the authorization code (single use, useless without `private_key_jwt`) | The encrypted token (AES-GCM; useless without the server key) |
| Code size | M+ | **S–M**: authorize, callback, one relay route, one state module | M+: the relay route grows into the full callback, a new tenant completion route, an encryption module, a new eslint allow-list entry |
| Literal fit to INFRA-04 bullet 2 / SC1 "central callback verifies the token and registers" | Yes | **No; reworded**: "the tenant host verifies the token and registers the identity in its project" | Yes |

Recommendation (b): it keeps today's browser binding and its tests, adds no shared-cookie surface, gives the central host no IdP secret use, serves custom domains later, and is the smallest change. INFRA-04's last sentence offers it ("keeps the code exchange on the tenant host"). The stop is the SC1/bullet-2 rewording. If the operator wants the literal text, (c) is the alternative; (a) is not recommended.

Phase 261's note (GLOBAL-CONTESTANT-USERS.md:303-309): "A central callback that can also finish a sign-in for the central host itself makes the later home easier." Under (b) a later central-host sign-in is the same relay with the central host as its own return host, admitted for `intent: sign_in` only; under (c) it is natural too. Neither is built now (RES-01 keeps contestant routes 404 on deployment hosts).

### D2. The state's form and key (reversible)
- ★ A compact JWS, HS256, built with `jose` 6.2.18 (already `apps/frontend` `catalog:`): `SignJWT({ v: 1, o: <tenant origin>, p: <projectId>, f: <random 128-bit flow id> }).setIssuedAt().setExpirationTime('10m')`, verified with `jwtVerify(state, key, { algorithms: ['HS256'] })`. Key = `HKDF-SHA256(IDENTITY_CALLBACK_SERVER_SECRET, salt: 'openvaa', info: 'oidc-state/v1')` via `node:crypto.hkdfSync`, so the subkey is never the function's credential itself. No new secret, no SSM parameter, no task-environment entry, no CFG-01 row.
- Alternative: a new `OIDC_STATE_SECRET` (cleaner separation, but an operator touchpoint: an SSM parameter, `task-environment.json`, `env.ts`, the env-pair registry, the CFG audit table, the downstream's environment). Not recommended.
- ★ The state is signed **in both modes**, so the single-mode `contestant-identity-provider` specs exercise the signed path in Phase 274's full run. Behaviour is unchanged for a user; the cookie and the `state` parameter just get longer. Alternative: sign only in host mode, which leaves a second code path.
- The cookie keeps the exact state string, so the binding stays one equality (`callback/+server.ts:73`), and the signature, host and project are checked after it.

### D3. How the tenant knows the central callback URL (reversible)
- ★ Derived: in `host` mode, `centralCallback = <request protocol>//<first DEPLOYMENT_HOSTS entry><request port><central route>`. `ProjectResolutionConfig` for `host` gains `centralHost` (the first entry, documented as "the central host first", matching `reserved_subdomains`' rule). Locally that gives `http://admin.localhost:5173/...`; on CloudFront, `https://admin.<zone>/...`.
- Alternative: a new `IDENTITY_CALLBACK_ORIGIN` / `CENTRAL_ORIGIN` variable (explicit, but every cost of D2's alternative). In `single` mode the URL stays `url.origin + /api/oidc/callback`, byte-identical to today's registration.

### D4. The central route (reversible)
- ★ A new route `apps/frontend/src/routes/api/oidc/central-callback/+server.ts` (`GET`), a ROUTE constant (`ContestantAppIdentityProviderCentralCallback`), and a `hostRoutes` entry `{ routeId: '/api/oidc/central-callback', below: false, hostClass: 'central' }` placed **before** the `/api/oidc` tenant entry (P6).
- It answers 404 unless `projectResolution().mode === 'host'` and `locals.hostClass === 'deployment'`. In `single` mode every class is served, so this keeps it inert there.
- Refusals (bad or missing signature; the origin's scheme or port differs from the request's own; a host in `DEPLOYMENT_HOSTS`; `project_for_host` null, `'unavailable'` or ≠ `state.p`) answer a bare 400, or 503 for `'unavailable'`, with no body and `Cache-Control: no-store`, through the existing `refuse()` helper. That adds no user-facing string, so no locale work and no axe surface. A legitimate user meets them only after tampering. An **expired but authentic** state is still relayed, so the tenant's localized error screen shows `invalid_state` (P9).
- The relay passes on `code`, `state`, `error` (and `error_description` is **dropped**: no provider-chosen value travels, matching `callback/+server.ts:6`). Location: `new URL(ROUTE.ContestantAppIdentityProviderCallback, <rebuilt tenant origin>)` with only those params set through `URLSearchParams`.
- One JSON log line per relay with `project` and `host` (OBS-01; frontend log lines bound to the project).
- Alternative: keep the one path `/api/oidc/callback`, class `any`, branching on `hostClass`. Fewer routes, but one handler with two security roles and a route-class change that the 265 handle tests pin. Not recommended.

### D5. The mock issuer as a provider that registers one URI (reversible)
- ★ An opt-in mock mode, e.g. `MOCK_OIDC_REDIRECT_URIS`, a comma list the wrapper sets in host-mode runs. Authorize refuses a JAR whose `redirect_uri` is not listed (400, as a real provider would). The token endpoint refuses a `redirect_uri` that differs from the one remembered with the code (`invalid_grant`). In default runs the variable is unset, so behaviour is unchanged and the 1199-test baseline is unaffected.
- This is what lets SC3 ("no change to provider settings") be shown locally: the listed URIs are fixed before the third project exists.

### D6. Nonce verification (reversible; optional hardening)
- The `nonce` cookie exists and the claim is never compared (F1). Comparing `payload.nonce` with the cookie at the tenant callback is cheap and closes the id_token-injection class. The test token builder and the mock would need to echo the JAR's nonce (the mock decodes the JAR already).
- ★ Recommend it as a separate small plan **only if** the operator wants it in this phase; it is not INFRA-04's text. Default: record as a follow-up, not built. With (b) nothing about the nonce changes.

### D7. Smoke host list (reversible)
- ★ An optional `SMOKE_HOSTS` (comma list of bare hosts). Each must be a one-label subdomain of the deployment's tfvars `tenant_zone`, or its `public_origin` host, refused otherwise, which keeps "no input names a target its tfvars does not".
- For each host the gate checks `/api/health` build = `SMOKE_EXPECTED_SHA`, that `/` is served from that origin, and that `data-project-id` = `project_for_host(host)`, asked anonymously of the tfvars ref with the publishable key the smoke already holds. The central host, when listed, checks `/api/health` and that a voter route answers 404.
- The voter spec runs per host only where that project holds the `smoke` dataset. ★ Default: the voter and contestant specs stay on `baseURL` (one project), and the extra hosts get the gate only. Alternative: one voter run per host, which needs the smoke dataset seeded in every listed project (an operator data task).
- `assertSmokeProjects`' "exactly one project" rule either stays (hosts looped inside the gate) ★ or becomes "one project per host". `deploy.yml`'s served-build re-read loops over the same list. Its source (a new optional field of the deployment entry in `infra/bootstrap/deployments.auto.tfvars.json`, or the env of the job) is the operator's choice; default unset.

### D8. Which "deployed probe" (reversible; interpretation)
- ★ (i) The served-build and served-project reads of D7 (gate plus `deploy.yml`), per AUDIT.md:178, **and** (ii) `probe-hosted.mjs` gains a repeatable `--host <h>`. For each host it asks `project_for_host` on the public source and checks that it answers a project, and `rows.read-whole` runs for that project too. It stays read-only and paste-safe.
- If the operator means only (i), (ii) is dropped. Record the reading in CONTEXT.

### D9. Load check multi-project scenario (reversible)
- ★ `load-check.sh` accepts `--journey` repeated, each optionally `<file>@<weight>`; `--base-url` and `--confirm-target` become lists, each journey's `base` one of them. All journeys share one Supabase host, and the existing refusals apply per journey.
- `voter-journey.js` builds one k6 scenario per journey (`ramping-arrival-rate`, rate × weight), tagged `host`. `figure.mjs` prints the existing per-step lines over all scenarios and one `host=<h> step=<i> …` line per host.
- Local multi-tenant dry run: `http://<label>.localhost:<port>` admitted as a local base, with `--add-host <label>.localhost:host-gateway` per host. A `local-multi-journey` pair of JSON files, recorded on a host-mode dev server (or rebased from `local-journey.json`), is the multi-project scenario's fixture. The self-test gains refusal cases (a journey base not in the list; two Supabase hosts; an unconfirmed https host).
- `candidate-load-check.sh` is unchanged (not named by INFRA-05) unless the operator asks.

### Q-SCOPE. Phase 270's Q8 gap (Admin App recovery from the central host) — operator
Not part of INFRA-04/05; it lives in `account-access`. ★ Leave it recorded as a gap (downstream or a later phase), and Phase 274's guide names it. If the operator wants it here, it is a separate plan: the central host's recovery request would have to name a project, or a project-less recovery for global and account grant holders, which touches EDGE-02's narrowing.

## Architecture Patterns

### System architecture (host mode, ★ D1(b))

```
 Browser on tenant T (https://t.<zone>)
   │  POST /api/oidc/authorize                        [tenant route, locals.projectId = P]
   ▼
 Frontend server (T) ── state = JWS_HS256{o:https://t.<zone>, p:P, f:rand, exp}
   │   sets host-only cookies oidc_state=<state>, oidc_nonce, oidc_entity_type|intent, oidc_locale
   │   JAR.redirect_uri = https://<central>.<zone>/api/oidc/central-callback
   ▼
 Idura /oauth2/authorize  (one registered redirect URI)
   │  302 → https://<central>/api/oidc/central-callback?code=C&state=S   (or ?error=…&state=S)
   ▼
 Frontend server (central host, hostClass=deployment, no project)
   ├─ verify JWS(S)? ──no──► 400 (bare)
   ├─ origin scheme/port == own? host ∉ DEPLOYMENT_HOSTS? ──no──► 400
   ├─ project_for_host(host) (memo) == S.p ? ──no/unavailable──► 400 / 503
   ▼  303 → https://t.<zone>/api/oidc/callback?code=C&state=S
 Frontend server (T, tenant route, locals.projectId = P)
   ├─ cookie oidc_state == S ? ──no──► error screen invalid_state   (browser binding)
   ├─ JWS(S) valid, S.o == url.origin, S.p == P ? ──no──► invalid_state
   ├─ token request: code C, redirect_uri = central callback URL, private_key_jwt
   ├─ decrypt+verify id_token
   ├─ identity-callback(id_token, project P, type|sign_in)  ── x-identity-callback-secret
   └─ verifyOtp(token_hash) → session cookies on t.<zone> → 303 Contestant App home
```

`single` mode: the JAR's `redirect_uri` stays `url.origin + /api/oidc/callback`, the central route answers 404, and the state is still signed (D2). Otherwise the same as today.

### Recommended file layout
```
apps/frontend/src/
├── lib/server/auth/oidcState.ts              # sign/verify the state (jose HS256, HKDF subkey); pure, unit-tested
├── lib/server/auth/centralCallback.ts        # the central callback URL for a request (mode + central host + scheme/port)
├── lib/server/project/resolution.ts          # host config gains centralHost (first DEPLOYMENT_HOSTS entry)
├── lib/routes/{route.ts,hostRoutes.ts}       # new ROUTE constant; central entry before /api/oidc
├── routes/api/oidc/authorize/+server.ts      # signed state; redirect_uri per mode
├── routes/api/oidc/callback/+server.ts       # state checks after equality; exchange redirect_uri per mode
└── routes/api/oidc/central-callback/+server.ts  # the relay (new)
tests/tests/support/mockOidcIssuer.ts         # MOCK_OIDC_REDIRECT_URIS mode; token-step redirect_uri match
tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts   # host-mode round trip (opt-in)
tests/tests/utils/deployedTarget.ts (+tests)  # SMOKE_HOSTS
infra/scripts/{load-check.sh,load-check/*,probe-hosted.mjs,probe/*}  # host lists
```

### Anti-patterns to avoid
- **Building the return URL from the state's string.** Parse with `new URL`, check its parts, and rebuild from `protocol`, the normalised host and `port`. Never concatenate.
- **Checking the return host against the Supabase redirect allow list.** It is not a host boundary (264 truth 8).
- **Redeeming the code on the central host under (b).** It removes the browser binding from before the redemption.
- **Writing `Domain=` on any flow or session cookie** as a side effect (261 Q2 keeps session cookies host-only).
- **Relaying `error_description`** or any provider-chosen value onward.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Signed, expiring state | A custom `base64(payload).hmac` format, own `exp` parsing | `jose` `SignJWT` / `jwtVerify` with `algorithms: ['HS256']` (already a dependency, used by `idura.ts`) | Algorithm pinning, `exp`/`iat` checks and constant-time comparison come with it |
| Key derivation | Using the function credential directly as the HMAC key | `node:crypto.hkdfSync('sha256', secret, salt, info, 32)` | Domain separation from the function's own use of the secret |
| Host normalisation | Ad-hoc lower-casing and port stripping | `normaliseHost` (`lib/server/project/hostName.ts`), and `project_for_host` normalising in SQL | One normaliser, shared with the request hook |
| Host → project lookup | A second query or cache | `hostProjects.resolve(host)` (`hostProjectMemo.ts`) | Same answer and staleness the tenant host is served with |
| Bare refusals | New error pages on the central host | `refuse()` (`lib/server/http/refuse.ts`) | No strings, no locales, no axe surface |
| k6 multi-target | A second k6 wrapper | k6 `scenarios`, one per journey, inside `voter-journey.js` | Existing figure and threshold machinery |

## Common Pitfalls

- **P1 The token request's `redirect_uri`.** In host mode the tenant must send the **central** URI, not `url.origin + url.pathname` (`callback/+server.ts:69`). The mock today never notices (F8); D5's token-step check is what makes this red-then-green.
- **P2 The order of checks at the tenant callback.** The provider's `error` and the missing `code` are answered before the binding check today (`:57-65`). Keep that order, and add the signature, origin and project checks **after** the cookie equality and **before** the exchange.
- **P3 Expiry.** The cookie lives 600 s; the state's `exp` should be ≤ 600 s plus a small skew, so neither outlives the other.
- **P4 The central host and the `deployment` class.** The central route must 404 in `single` mode (every class is served there) and on tenant hosts (the 'central' class already does that in host mode).
- **P5 A deployment host as the return host.** Refuse any state whose host is in `DEPLOYMENT_HOSTS`, even though `project_for_host` would answer null for it anyway (reserved labels). It is defence in depth, and it needs its own negative control.
- **P6 Route-table order.** `routeHostClass` takes the first match. A `central` entry placed after `{ '/api/oidc', below: true, 'tenant' }` is dead. `hostRoutes.test.ts` gains the case; the negative control is the entry moved after.
- **P7 `project_for_host` and `'unavailable'`.** Map to 503, never to a relay. A cached positive answer may survive an unverify for up to 60 s (`hostProjectMemo.ts:4`), the same window the tenant host is served in. Acceptable, and documented.
- **P8 Scheme and port.** Locally the tenant is `http://<label>.localhost:5173`. Require the state origin's protocol and port to equal the central request's own (one server, one proxy). Otherwise a state naming `http://` behind CloudFront could downgrade.
- **P9 An expired authentic state.** Relay it and let the tenant show `invalid_state` in its locale; a bare 400 on the central host would strand a slow user with no localized message.
- **P10 `Secure` cookies on `http://*.localhost`.** `OIDC_FLOW_COOKIE_OPTIONS.secure = true`. Chromium treats `localhost` and `*.localhost` as potentially trustworthy, so it keeps them [ASSUMED A1]. Settle it in the first task of the E2E plan. Subdomains cannot be IP literals, so the only fallback is `secure: !dev` on the flow cookies, a product change; settle A1 before considering it.
- **P11 Node-side `*.localhost` resolution.** Playwright's browser resolves `*.localhost` itself, but Node (`request` fixtures, the wrapper's `curl`) may not under plain glibc [ASSUMED A2]. Drive the round trip through the browser and do database setup through the service client, not through tenant URLs.
- **P12 The preflight in host mode.** `assertServedProject` runs before `ensureProject()` (F8). A host-mode run needs the suite project and its verified host to exist before Playwright starts. Coordinate with Phase 273 (O-1).
- **P13 The cost of the IdP projects.** `--project contestant-identity-provider` pulls the perm chain and "takes full-suite time" (`playwright.config.ts:550`). On this 4-CPU host without PR #909 it risks timeouts (CLAUDE.md, cloud notes). Budget the closing targeted runs accordingly, one `--project` per run (the wrapper keeps only the last).
- **P14 Comment hygiene and the eslint allow-list.** No `D-NN` or plan refs in comments. A new file calling `locals.supabase.auth.*` (option (c) only) needs an entry in `apps/frontend/eslint.config.mjs:46-51`.
- **P15 The smoke gate's tfvars-only rule.** A host list must not let an input name a target outside the deployment's tfvars (`tenant_zone`, `public_origin`).
- **P16 Paste-safety of the probe output.** Host names are fine. No project id appears in a line (32+ hex digits is refused by `pasteSafe`), so print "answers a project" or "answers none", never the uuid.
- **P17 k6 journeys embed project ids.** A multi-project scenario needs one journey per project. Rebasing a journey (host plus `project_id=eq.<uuid>`) is mechanical, but must keep the journey refusals (one Supabase host, no `/auth/v1/`).
- **P18 `deploy-nuortenvaalikone`.** Every new input is optional with today's default. No root, workflow input or secret becomes required.

## Code Examples

```ts
// Source: jose 6.x API (SignJWT/jwtVerify), as used in apps/frontend/src/lib/api/utils/auth/providers/idura.ts
import { hkdfSync, randomBytes } from 'node:crypto';
import * as jose from 'jose';

const STATE_INFO = 'oidc-state/v1';

function stateKey(secret: string): Uint8Array {
  return new Uint8Array(hkdfSync('sha256', secret, 'openvaa', STATE_INFO, 32));
}

export async function signState(secret: string, claims: { origin: string; projectId: string }): Promise<string> {
  return new jose.SignJWT({ v: 1, o: claims.origin, p: claims.projectId, f: randomBytes(16).toString('base64url') })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(stateKey(secret));
}

export async function verifyState(secret: string, state: string, opts: { allowExpired?: boolean } = {}) {
  // jwtVerify throws on a bad signature, alg ≠ HS256, or exp passed; currentDate lets the relay accept an expired, authentic state (P9)
  const { payload } = await jose.jwtVerify(state, stateKey(secret), {
    algorithms: ['HS256'],
    ...(opts.allowExpired ? { currentDate: new Date(0) } : {})
  });
  return payload;
}
```

```ts
// Rebuilding the return target from checked parts (central route), never from the raw string
const target = new URL(claims.o);
if (target.protocol !== url.protocol || target.port !== url.port || target.username || target.password || target.pathname !== '/') refuse(400);
const host = normaliseHost(target.host);
if (resolution.deploymentHosts.has(host)) refuse(400);
const project = await hostProjects.resolve(host);
if (project === 'unavailable') refuse(503);
if (project === null || project !== claims.p) refuse(400);
const location = new URL(ROUTE.ContestantAppIdentityProviderCallback, `${target.protocol}//${target.host}`);
for (const name of ['code', 'state', 'error']) { const v = url.searchParams.get(name); if (v !== null) location.searchParams.set(name, v); }
redirect(303, location.href);
```

## Runtime State Inventory

Not a rename phase. One runtime-state note: **the Idura client's registered redirect URIs** live in the provider's dashboard, not in git (F9). In host mode the deployment's single-domain URI and the new central URI must both be registered for as long as both are used. That is an operator action, recorded in the plan and in the guide.

## State of the Art

| Old approach | Current approach | Impact |
|---|---|---|
| A random-UUID `state`, compared with a cookie | Signed state carrying the return target, plus the cookie binding (the multi-tenant relay pattern) | The central host can route without server-side storage |
| A per-host `redirect_uri` registration | One central URI; tenants relay | SC3: a new tenant needs no provider change |

OAuth 2.0 Security BCP (RFC 9700) guidance on exact redirect URI matching, state/PKCE as CSRF protection and avoiding open redirectors at the client is the frame for SC2 [ASSUMED: from training; rfc-editor.org was not reachable from this session, so it must be allowed in the network settings to cite it]. PKCE is recommended for confidential clients too; adding it is a provider-side check (Idura support) and is **not** in INFRA-04. List it with D6 as a follow-up.

## Standard Stack

No new package. Everything is already a dependency of the workspace that uses it.

| Library | Version | Purpose |
|---------|---------|---------|
| `jose` | 6.2.18 (`apps/frontend` `catalog:`; `node_modules/jose/package.json`) | HS256 state JWS (already used for the JAR and the client assertion) |
| `node:crypto` | Node 24 | `hkdfSync`, `randomBytes` |
| k6 | 2.4.0, image pinned by digest in `infra/scripts/load-check/common.sh` | `scenarios` per journey |
| Playwright | repository pin | scratch spec |

## Package Legitimacy Audit

No external package is installed or added by this phase, so slopcheck was not run.

| Package | Registry | Disposition |
|---------|----------|-------------|
| — | — | No new dependency |

**Packages removed:** none. **Flagged:** none.

## Test strategy (operator policy of 2026-12-18)

**Unit (every plan, `yarn test:unit` fully green):**
- `oidcState.test.ts`: sign/verify round trip; a tampered payload, a tampered signature, `alg: none` / HS512 / RS256 headers, a wrong key and an expiry are each refused. The negative control is a planted verify that skips the signature, under which the tamper cases go red.
- `authorize/server.test.ts`: `redirect_uri` per mode; the cookie holds the signed state; the state claims carry `url.origin` and `locals.projectId`.
- `callback/server.test.ts`: cookie equality still first; then signature, origin ≠ `url.origin`, project ≠ `locals.projectId`, each `invalid_state` with nothing exchanged; the exchange `redirect_uri` per mode. The existing about 45 cases kept.
- `central-callback/server.test.ts`: 404 in single mode and on tenant hosts; a tampered state → 400; a host not verified → 400; a deployment host → 400; a project mismatch → 400; `'unavailable'` → 503; a valid state → 303 with only `code`/`state`/`error`. **Each refusal seen failing when its check is disabled** (SC2): a test-local flag or dependency injection of the check, as 265's `createProjectResolutionHandle(deps)` does.
- `hostRoutes.test.ts`, `resolution.test.ts` (centralHost), `route.test.ts`.
- `deployedTarget.test.ts`, `load-check.test.ts` plus `--self-test`, `probe-hosted.test.ts`.

**E2E, throwaway scoped (the 271-10 form):**
- `tests/tests/specs/_scratch/central-bank-id.scratch.spec.ts`, project `scratch-central-bank-id`, collected only under a new opt-in flag (e.g. `PLAYWRIGHT_FRONTEND_HOST_MODE=1`), refused without `--project`, `FRONTEND_PORT=5173` required. The wrapper starts the dev server with `PROJECT_RESOLUTION=host`, `DEPLOYMENT_HOSTS=admin.localhost`, sets `MOCK_OIDC_REDIRECT_URIS=http://admin.localhost:5173/api/oidc/central-callback`, and records `frontend_mode=host` in `env-posture.txt`.
- Tests:
  - (1) on `http://<t1>.localhost:5173` a registration round trip lands signed in on `<t1>`, the session cookie present on `<t1>` and absent on `admin.localhost`;
  - (2) a sign-in round trip;
  - (3) a third project created mid-spec with a new host signs in, the mock's URI list unchanged (SC3);
  - (4) a state naming an unverified host → central 400, no `Location` to it;
  - (5) a tampered state → 400;
  - (6) a state from another browser context → `invalid_state` on the tenant, nothing created.
- Red first (before the implementation the mock refuses the tenant's own `redirect_uri`, or the central route is 404), then green, each a scoped run.
- **Local reachability (answered):** yes, provided the frontend dev server runs in host mode. Vite admits `*.localhost` (F4), Chromium resolves `*.localhost` to loopback [A2], the mock already redirects anywhere the JAR names, and tenant hosts can be custom verified hosts via the 270 definer helper or subdomains under a run-local `tenant_zone = 'localhost'`.
- **Blocker to coordinate (O-1):** no harness serves the frontend in host mode today, and the preflight needs the suite's tenant host mapped before global setup (F8, P12).

**Closing targeted runs of existing projects (single mode, the authorize and callback routes changed):**
- `--project contestant-identity-provider`, then `--project contestant-identity-provider-matrix` (each pulls its chain; P13).
- `--project bank-auth` only if `identity-callback` changes (it does not under (b) or (c)).
- `--project edge-host-mode` is unaffected (functions only).
- The deltas recorded: canonical 0 (the scratch project is outside `E2E-EXPECTED.json`), the default `--list --grep-invert @probe` count unchanged at 1199.

**Phase 274:** the scratch spec joins the canonical suite, and the full run judges it.

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | vitest 5.1.1 (frontend, tests utilities, infra); Playwright (scratch E2E); k6 self-test (shell) |
| Config files | `apps/frontend/vitest.config.ts`, `tests/vitest.config.ts`, `infra/vitest.config.ts`, `tests/playwright.config.ts` |
| Quick run | `cd apps/frontend && npx vitest run src/routes/api/oidc src/lib/server/auth src/lib/routes/hostRoutes.test.ts src/lib/server/project` |
| Full unit | `yarn test:unit` (includes `test:unit:tests` and `test:unit:infra`) |
| Scoped E2E | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/272-<name> --no-db-reset --no-watch --project scratch-central-bank-id` |

| Req | Behaviour | Type | Command | Exists? |
|-----|-----------|------|---------|---------|
| INFRA-04 | signed state, tamper/expiry refused | unit | vitest `oidcState.test.ts` | ❌ Wave 0 |
| INFRA-04 | central relay refuses unverified, deployment and mismatched hosts; each control seen failing | unit | vitest `central-callback/server.test.ts` | ❌ |
| INFRA-04 | tenant binding plus signed-claims checks; central `redirect_uri` at exchange | unit | vitest `callback/server.test.ts` | ✅ extend |
| INFRA-04 | round trip, third project, three refusals | E2E scratch | scoped run above | ❌ |
| INFRA-04 | single mode unchanged | E2E existing | `--project contestant-identity-provider` (+ `-matrix`) | ✅ |
| INFRA-05 | smoke host list, gate per host | unit | `yarn test:unit:tests deployedTarget` | ✅ extend |
| INFRA-05 | load check lists and multi-scenario refusals | unit + self-test | `yarn test:unit:infra load-check`, `infra/scripts/load-check.sh --self-test` | ✅ extend |
| INFRA-05 | probe `--host` | unit | `yarn test:unit:infra probe-hosted` | ✅ extend |
| INFRA-05 | multi-project load dry run | manual/local | `load-check.sh` against two local tenants | operator or a local run with Docker |

Wave 0 gaps: the `oidcState` module and its test; the central route test; the scratch spec and its opt-in project; the mock's URI-list mode.

## Environment Availability

| Dependency | Required by | Available here | Note |
|------------|-------------|----------------|------|
| Node 24, yarn | unit tests | ✓ (`/opt/node24`) | the vitest run was green |
| Docker + Supabase | every E2E, k6 | ✗ (not started; `openvaa-stack-up` needed) | executing plans start it |
| k6 image | load check | pulled by the wrapper | needs Docker |
| Terraform 1.17.2 | only if a module test changes | as in 270 | none needed under ★ |
| Idura dashboard | central URI registration | operator only | manual |
| Hosted staging with `tenant_zone` applied | real end-to-end proof | ✗ (264 applies pending) | operator; SC3 hosted proof follows the apply |

## Security Domain

| ASVS | Applies | Control |
|------|---------|---------|
| V2/V3 Authentication & session | yes | session set only on the tenant origin by `verifyOtp`; host-only cookies kept |
| V4 Access control | yes | the return host authorised by `project_for_host` + state project equality |
| V5 Input validation | yes | `URL` parsing, normalised host, allow-listed relay params |
| V6 Cryptography | yes | `jose` HS256 + HKDF subkey; no hand-rolled MAC |
| V51 OAuth | yes | one exact `redirect_uri`, state binding, code redeemed with client auth |

| Threat | STRIDE | Mitigation |
|--------|--------|-----------|
| Open redirect via `state` | Spoofing | signature + verified host + project equality + not a deployment host |
| Login CSRF / code injection | Spoofing | tenant cookie == state before redemption; nonce follow-up (D6) |
| Cross-tenant state replay | Tampering | host and project inside the signed payload, checked at the tenant |
| Cookie tossing from a sibling tenant | Tampering | no `Domain=` cookies (D1(b)) |
| Leaked code in logs/Referer | Info disclosure | single use, `private_key_jwt` needed; relayed once; `no-store` |
| Key confusion | Elevation | `algorithms: ['HS256']` pinned; HKDF info string |

## Operator touchpoints and stop items

**Operator touchpoints (the phase cannot do them):**
1. Register `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback` (exact) with the Idura client, alongside the existing single-domain URI.
2. The pending Phase 264 applies (tenant zone, wildcard certificate, alias, viewer-host function, the Supabase wildcard redirect entry), which come before any hosted proof.
3. If `central_host_label ≠ admin`, list it first in `BOOTSTRAP_RESERVED_SUBDOMAINS` (an existing rule).
4. Optional: the smoke host list's source and the smoke dataset per project (D7); a hosted multi-project load run (D9).

**Proven locally:** the relay, the three refusals with their negative controls, the round trip on `*.localhost`, the third project needing no provider change (the mock's fixed URI list), single-mode equality (existing projects), and the host-list tooling (unit tests and self-tests).

**Stop items (operator round):**
- **S1 = D1.** (b) relay (★) versus (c) central redemption; under (b), SC1 and INFRA-04 bullet 2 are reworded.
- **S2 = D8.** What "the deployed probe" means.
- **S3 = Q-SCOPE.** The central-host Admin recovery: in or out.

Everything else (D2–D7, D9, D6) is reversible.

## Assumptions Log

| # | Claim | Section | Risk if wrong | Settled by |
|---|-------|---------|---------------|-----------|
| A1 | Chromium (Playwright) stores and sends `Secure` cookies set on `http://<label>.localhost:5173` | P10 | The scratch round trip fails on the cookie; needs `secure` relaxed in dev | the first task of the E2E plan (one red scoped run) |
| A2 | Playwright Chromium resolves `*.localhost` to loopback without DNS; Node may not | P11 | Navigation fails | the same task |
| A3 | Docker `--add-host <label>.localhost:host-gateway` lets k6 reach a host-mode dev server on that name | F12, D9 | No local multi-project dry run; fallback: a `Host` header override in k6 | the load-check plan's first task |
| A4 | The global setup can pass in host mode if the wrapper pre-creates the suite project and its verified host | F8, P12 | Needs 273's preflight work first | coordination with 273 (O-1) |
| A5 | `jose.jwtVerify` with `currentDate` lets the relay accept an expired, authentic state | Code example | Use `decodeProtectedHeader` + `compactVerify` instead | unit test |
| A6 | Idura requires the token request's `redirect_uri` to equal the authorize one, and matches registered URIs exactly | F2, P1 | If it is looser, the design still holds | operator registration and a staging bank-ID run |
| A7 | Idura accepts a `state` of about 250–300 characters inside the JAR | D2 | Shorten the claims (flow id only, origin as host label) | a staging bank-ID run |
| A8 | RFC 9700 guidance as summarised | State of the Art | None for the design | — (source unreachable here) |

## Open Questions (RESOLVED)

- **O-1 Host-mode E2E harness ownership (272 vs 273).** Both need a frontend dev server in `host` mode; 273 owns the preflight. Recommendation: one opt-in wrapper flag, built by whichever phase executes first, with 272's scratch spec depending on the pre-created tenant mapping (A4). If 273 is planned in parallel, its harness plan runs before 272's E2E plan.
  - RESOLVED: 272 builds the harness (operator answer O-1, 2026-12-20; `272-CONTEXT.md` locked O-1 and D-12; 272-05, 272-06).
- **O-2 Local tenant hosts.** Custom verified hosts through the 270 definer helper (installed under the new flag too), or a run-local `tenant_zone = 'localhost'` so `create_project` can be used for SC3's third project (more realistic, but it writes `private.deployment_settings` for the run and must be restored in teardown). ★ The run-local zone, restored in the wrapper's teardown.
  - RESOLVED: the run-local `tenant_zone = 'localhost'` (`272-OPERATOR-ROUND.md` Q8 ★; `272-CONTEXT.md` D-12; 272-05).
- **O-3 Nonce (D6).** In or out.
  - RESOLVED: out of this phase, a recorded follow-up with PKCE (`272-OPERATOR-ROUND.md` Q7 ★; `272-CONTEXT.md` D-10).
- **O-4 Smoke host list source** for `deploy.yml` (the deployment entry or the job env).
  - RESOLVED: the deployment map's optional `smoke_hosts` field, read by `resolve-deployment.sh` (`272-OPERATOR-ROUND.md` Q11 ★; 272-12).

## Sources

### Primary (HIGH — read in this tree)
- `apps/frontend/src/routes/api/oidc/{authorize,callback}/+server.ts`, `lib/cookies/index.ts`, `lib/api/utils/auth/providers/{idura,types}.ts`, `lib/server/auth/identityCallback.ts`, `lib/server/project/{resolution,projectResolutionHandle,hostProjectMemo}.ts`, `lib/routes/hostRoutes.ts`, `lib/server/startup/requiredEnv.ts`, `hooks.server.ts:239-250`, `eslint.config.mjs:30-51`
- `apps/supabase/supabase/functions/identity-callback/index.ts`; `schema/306-project-domains.sql`, `109-deployment-settings.sql`, `301-auth-functions.sql:758-775`; `migrations/` (00045 last); `tests/database/` (99 last)
- `infra/modules/frontend-service/{main.tf,edge.tf,task-environment.json}`, `infra/modules/supabase/{variables.tf,function-secrets.tf}`, `infra/scripts/{load-check.sh,load-check/README.md,probe-hosted.mjs,probe/*.mjs,bootstrap-deployment.sql}`, `.github/workflows/deploy.yml:1-60,840-910`
- `tests/scripts/e2e-run.sh`, `tests/playwright.config.ts`, `tests/playwright.deployed.config.ts`, `tests/deployed-global-setup.ts`, `tests/global-setup.ts`, `tests/tests/utils/deployedTarget.ts`, `tests/tests/support/mockOidcIssuer.ts`, `tests/tests/specs/_scratch/README.md`, `apps/supabase/supabase/tests/fixtures/edge-host-mode.psql`, `tests/IDURA-TEST-RUNBOOK.md`
- `node_modules/vite/dist/node/chunks/node.js:16921-16933` (Vite 8.3.8 host check); `node_modules/jose/package.json` (6.2.18)
- Planning: ROADMAP.md § 272, REQUIREMENTS.md INFRA-01..05, RES-01..06, TEN-01; STATE.md; 264-VERIFICATION.md; 265-RESEARCH/VERIFICATION; 270-10-SUMMARY, 270-OPERATOR-ROUND Q8; 271-CONTEXT Revision 2; GLOBAL-CONTESTANT-USERS.md § 3 and Phase 272 notes; AUDIT.md:171-194
- Unit baseline: `apps/frontend` vitest, 8 files and 279 tests green on `e0e31497c`

### Tertiary (LOW — training knowledge, flagged)
- OAuth 2.0 Security BCP (RFC 9700), RFC 6749 §4.1.3; Idura's redirect-URI matching and state length (A6–A8)

## Metadata

- Standard stack: HIGH (no new dependency; versions read from disk)
- Architecture: HIGH for the tree; the D1 choice is the operator's
- Pitfalls: HIGH for P1–P9 and P12–P18 (read from code); MEDIUM for P10/P11 (A1/A2)
- Research date 2026-12-20; valid until the next rebase onto `akita-ship-wip` / v2.21 (re-check the route table, the migration numbers and the E2E count)
