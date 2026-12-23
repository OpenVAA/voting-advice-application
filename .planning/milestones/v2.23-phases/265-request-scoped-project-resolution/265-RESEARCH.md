# Phase 265: Request-Scoped Project Resolution - Research

**Researched:** 2026-12-15
**Domain:** SvelteKit 3 request handling (hooks, loads, adapter-node origin), the frontend's Supabase adapter family, server module state, a source guard
**Confidence:** HIGH for the inventory and the tree's mechanics (read and grepped at `d1eb21bdf`); MEDIUM for the RES-06 route shape and the central-host auth flows (design choices, each at a ★)

There is no CONTEXT.md for this phase, so nothing below is a locked user decision beyond the roadmap, the requirements and the operator rulings. Every design choice is a recommendation; the ones the operator should confirm are in the Assumptions Log and Open Questions, each with a ★ answer, so the planner can write an operator round and write every plan at the ★ (the 267 precedent).

<user_constraints>
## User Constraints (from the roadmap, the requirements and the rulings; no CONTEXT.md)

### Locked decisions
- **RES-01:** two modes. `single` (the default) is `PUBLIC_PROJECT_ID`, behaviour unchanged. `host` resolves the project per request from the host through `project_domains`; an unknown or unverified host answers 404. A short list of **deployment hosts** belongs to no project (the central host: Admin App and, later, the bank-ID callback of INFRA-04); they serve only their own routes and answer 404 for every voter and contestant route. In `host` mode a tenant host does not serve the Admin App. The mode is one setting; a deployment that sets nothing new behaves exactly as before.
- **RES-02:** `hooks.server.ts`, the root layout data, every adapter (data provider, data writer, admin writer, feedback writer, support writer, image upload), `requireAdminIdentity`, the OIDC callback and `data-project-id` use the request's project. Outside the resolution module no code reads `PUBLIC_PROJECT_ID`, and a guard fails if any does (seen failing on a planted read). The support writer does not exist yet (Phase 270.1); it inherits the plumbing.
- **RES-03:** in `host` mode the public origin is the request's own, from adapter-node's `HOST_HEADER`/`PROTOCOL_HEADER`, trusted only behind the deployment's proxy; the OIDC `redirect_uri`, the analytics same-origin check and the identity-provider route use it. `single` keeps `ORIGIN`.
- **RES-04:** the admin job store, the `projectDefaultLocale` memo and every server cache this milestone adds are keyed by project, each with a unit test that interleaves two projects and is seen failing on an unkeyed variant.
- **RES-06:** on the central host the Admin App's project is named by the request (**a route or query value, not the host**) and used only after the signed-in user's grants are checked against it. Upstream ships the resolution and one default way to name the project; the switcher is downstream (SEAM-02). The resolution is written so a contestant route could use it later. In `single` mode the Admin App stays where it is.
- **Rulings (2026-12-13):** one central host serves the Admin App and the bank-ID callback; `host` mode is Supabase only; the upstream ships no multi-project UI; R9 subdomains first.
- **Rulings on 262–264 (2026-12-13), item 3:** the wildcard redirect entries are not trusted alone; phase 265 checks a tenant host against `project_domains`.
- **Standing rules:** single-project deployments keep working unchanged and the full suite runs in `single` mode at the phase close (criterion 5, judged against `restack-mt-full` 1125/1125); every guard and keyed-state check counts only once seen failing; comment hygiene; the Svelte 5 context destructuring rule; no new migration is expected (if one is, at most one, numbered at merge in wave order).
- **Builds on, does not redo:** XC-56 (request-scoped overrides and default locale, `bd439c851`) and SRV-1 (one adapter family, `225dc2a9d`), both ancestors of the base `f297d2c68` (STATE.md).

### Claude's discretion
Module names and paths, the resolution's types, the host memo's TTL, the guard's form, the route-class table, the RES-06 naming mechanism, test placement and the plan split. All recommended below at ★.

### Deferred (out of scope)
- RES-05 (the two-project `host`-mode E2E spec, the preflight in `host` mode, `*.localhost` Playwright wiring): Phase 273.
- Edge Functions' mode and per-project links (EDGE-01..03): Phase 270.
- The central bank-ID callback, signed `state`, zone-scoped OIDC cookies: Phase 272.
- The pluggable project-selection seam and downstream routes: Phase 271 (SEAM-02).
- Any multi-project UI (switcher, project list page).
- Per-project locale subsets and the Paraglide strategy: Phase 268.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RES-01 | `single`/`host` modes, 404 for unknown/unverified/archived hosts, deployment hosts, central vs tenant route split | Findings 1, 5, 6; Patterns 1, 4; Open Questions 1, 2, 5 |
| RES-02 | Every read and write uses the request's project; no `PUBLIC_PROJECT_ID` read outside the resolution module, guarded | Findings 2, 3, 4; Pattern 2, 3; Inventory A and B; Pattern 6 (guard) |
| RES-03 | Request origin from `HOST_HEADER` in `host` mode for `redirect_uri`, same-origin checks, identity-provider route | Finding 7; Inventory C; Open Question 3 |
| RES-04 | Project-keyed server state with interleave tests and unkeyed negative controls | Finding 8; Inventory D; Validation Architecture |
| RES-06 | Central-host Admin App project named by the request, grants checked, refusal seen failing with the check disabled | Finding 9; Pattern 5; Open Questions 1, 4, 6 |
</phase_requirements>

## Summary

The tree already has most of the seams. `SupabaseAdapterConfig.projectId` exists (`supabaseAdapter.type.ts:71`, "for tests") with `constants.PUBLIC_PROJECT_ID` as the fallback in `resolveProjectId` (`supabaseAdapter.ts:29-38`); `scopedFrom` already applies `this.#projectId` to every scoped table, so every adapter call is project-correct the moment the adapter is constructed with the right id. XC-56 put the default locale and the translation overrides into an `AsyncLocalStorage` request scope (`server/i18n/requestScope.ts`), and both server memos are already keyed by project (`projectDefaultLocale.ts:72-99`, `projectAnalytics.ts`). The admin "job store" is no longer a module map: jobs are rows of `admin_jobs`, reached through `scopedFrom` (`server/admin/jobs/README.md`). `project_for_host(text) → uuid` exists, granted to anon, normalising the host itself and answering NULL for unknown, unverified and archived hosts (`306-project-domains.sql:291-305`). adapter-node 6.0.5 already takes the origin from `HOST_HEADER` (falling back to `Host`) whenever `ORIGIN` is unset, and defaults the protocol to `https` when `PROTOCOL_HEADER` is unset (`node_modules/@sveltejs/adapter-node/src/handler.js:22-35,159-191`). Every `url.origin` consumer (OIDC authorize/callback, the relay, the client-error handler, the identity-provider route) therefore follows the request's host with **no code change** once the deployment unsets `ORIGIN` and sets `HOST_HEADER`.

What is missing is the wiring between the request and the adapter: the project is chosen from the environment at construction time in about 45 call sites (36 `{ fetch, locals }` server sites, 16 `{ fetch, client }` sites, 4 `{ fetch, browser: true }` sites), in `hooks.server.ts:60` (`SERVED_PROJECT_ID` for `data-project-id`), in the default-locale handle's reader (`projectDefaultLocale.ts:209`, no project argument) and boot check (`hooks.server.ts:198-203`), in the analytics stamp (`stamp.ts:24`) and in the start-up rule (`requiredEnv.ts:66-67`). The ★ design makes the project a value the request carries: one resolution module sets `event.locals.projectId` in a new first-class handle; the `locals` arm of `AdapterSource` reads it; the `client` and `browser` arms take a **required** `projectId` member so the compiler finds every site; the root server load returns it and the root universal load forwards it; the env fallback in `resolveProjectId` is deleted. A token guard (`scripts/assert-project-id-reads.mjs`, the repo's `assert:*` convention) allows `PUBLIC_PROJECT_ID` in exactly the resolution module and `src/env.ts`.

The genuinely new behaviour is `host` mode: a host memo in front of `project_for_host` (★ 60 s positive, 10 s negative, bounded at 1024 hosts, fail closed on a first-read failure); a plain `404` `Response` for an unknown host before any session or project read; a route-class table (tenant / central / any) applied in the same handle; a projectless branch of the root load for central-host pages that name no project (login, forgot-password); and RES-06's named project, ★ an optional route segment `/admin/[[project=uuid]]/…` that SvelteKit carries through links (`buildRoute` already carries route params from the current page), form actions (`?/name` keeps the path, unlike a query value) and `params`-tracked loads. The resolution checks the caller's grants on the named project (`get_user_project_grants`, admin grants) before it sets `locals.projectId`, and answers 404 otherwise. Host-mode E2E is Phase 273's; this phase proves `host` mode with unit tests, one live integration test of the host lookup, and the negative controls, and closes on a green `single`-mode full run.

**Primary recommendation:** one server resolution module that alone reads the mode, `PUBLIC_PROJECT_ID` and the deployment hosts, sets `locals.projectId` per request; make `projectId` a required, compile-checked input of every adapter source; delete the env fallback; prove keyed state with two-project interleave tests and the guard with a planted read.

## Project Constraints (from CLAUDE.md)

- **E2E hard rule:** no failing, "did not run" or flaky test; a void run (exit 8, `VOID-host-suspend.txt`) is not evidence. Within the phase, targeted `--project` runs only (each new or rewritten test red first, then green; one targeted green run per affected project after a plan's last code commit; the wrapper keeps only its last `--project`). The phase's final plan makes one full run judged against `tests/e2e-runs/restack-mt-full` (1125/1125, per-project counts in `restack/E2E-EXPECTED.json`) with the summed deltas. Cloud box: `openvaa-stack-up` first; `E2E_SLOW_HOST=1` gives 3 workers / 180 s.
- **E2E preflight:** must keep proving the served checkout and that `data-project-id` equals the seeded project. In `single` mode `data-project-id` must stay byte-for-byte what it is today (trimmed, lower-cased `PUBLIC_PROJECT_ID`).
- **No fallback for the project id** (CLAUDE.md § Project scoping): an unset or non-canonical value throws, naming the variable and the remedy. This phase keeps that in `single` mode and extends it: an adapter constructed with no project throws.
- **Comment hygiene:** no historical narrative, no `.planning` paths, plan numbers or `D-NN` ids in code comments; only `see phase N`. Every comment this phase rewrites (`requireAdminIdentity.ts:55` cites "162-REVIEW WR-03"; `supabaseAdapter.ts:114` "fourteen scoped tables", which is fifteen now and must lose its count per 266-05).
- **Context destructuring rule:** any context read this phase adds (the browser arm's project source) reads `page.data.projectId` at call time; never destructure a reactive accessor.
- **TypeScript strictly**, no `any`; subpath imports with extensions (`#lib/server/project/resolution.ts`).
- **Adapter boundary lint rule** (`apps/frontend/eslint.config.mjs:18-43`): `.supabase`/`.rpc` and `@supabase/*` imports only under `src/lib/api/adapters/**`, `src/lib/supabase/**` and the four selector modules, plus six grandfathered sites. The host lookup must therefore live in the adapter tree and be re-exported through `dataProvider.ts`, like `createSupabaseAnonClient`.
- **Scoped-query guard** (`scripts/assert-project-scoped-queries.mjs`): every rpc the adapters call needs a disposition; `project_for_host` gets one (★ `scoped-by-identity`'s sibling: "deployment-wide lookup", whatever literal the guard's vocabulary uses).
- **Localization / WCAG:** this phase should add no user-facing string (★; the 404 is a bare status). If the projectless central-host admin landing needs a message, it ships in all seven locales.
- **Code review checklist** (`.agents/code-review-checklist.md`) applies.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Mode, pinned project, deployment hosts (config) | Frontend server (resolution module) | — | Server-only env; the guard's single allowed reader |
| Host → project lookup | Database (`project_for_host`) | Frontend server (memo) | 262 owns the truth; the server only caches it |
| Per-request project on `event.locals` | Frontend server (hooks) | — | One decision per request, before any load |
| Route split by host class | Frontend server (hooks) | — | Route id is known in `handle` (`respond.js:381-383`) |
| Named-project grant check (RES-06) | Frontend server (hooks) | Database (`get_user_project_grants`, RLS) | Hooks decide; the database stays the second line |
| Project for universal loads | Frontend server (root server load) | Browser (root universal load forwards) | Server load data is the only per-request channel into a universal load |
| Project for browser writes | Browser (`page.data.projectId`) | — | One tab, one document; read at call time |
| Public origin | Edge/proxy (CloudFront Function, 264) | adapter-node (`HOST_HEADER`) | The app only consumes `url.origin` |
| Task environment for `host` mode | Infra (frontend-service module) | — | 264's hand-over: derive from `tenant_zone` |

## Standard Stack

No new package. Everything is in the tree.

### Core
| Library | Version (installed) | Purpose | Why |
|---------|---------|---------|--------------|
| `@sveltejs/kit` | 3.4.0 [VERIFIED: node_modules] | `handle`, `event.route`/`event.params` in `handle`, optional params `[[x=matcher]]`, `reroute` | Route matched before `handle` (`src/runtime/server/respond.js:345-383`, `hooks.handle` at `:500`) [VERIFIED: source] |
| `@sveltejs/adapter-node` | 6.0.5 [VERIFIED: node_modules] | `ORIGIN` vs `HOST_HEADER`/`PROTOCOL_HEADER`/`PORT_HEADER` | `ORIGIN` wins when set; otherwise headers, `Host` fallback, protocol default `https` (`src/handler.js:22-35,72-90,159-191`) [VERIFIED: source] |
| `vite` | 8.3.8 [VERIFIED: node_modules] | dev server | `server.allowedHosts` admits `localhost`, `*.localhost` and IPs by default (`dist/node/index.d.ts:794-805`) [VERIFIED: types doc] |
| `node:async_hooks` `AsyncLocalStorage` | Node 24 | already used for the i18n scope (`requestScope.ts`) | Not needed for the project (★ `locals` is enough), listed so nobody adds a second scope mechanism |
| Vitest | repo version | unit + live integration tests | existing |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Token-scan guard script | ESLint `no-restricted-syntax`/`no-restricted-properties` + `src/lib/_guards/*` fixture test | AST-precise, but `no-restricted-syntax` arrays are REPLACED per flat-config block (the three-zone trap documented in `eslint-adapter-singleton-guard.test.ts`); a new entry must be spread into three blocks and sixteen standing regressions re-counted. The script is simpler and catches string-literal and computed spellings. ★ script |
| `locals.projectId` | `getRequestEvent()` (`$app/server`) inside `resolveAdapterConfig` | Not importable from universal modules, and hides the dependency; `locals` is already the `locals` arm's input |
| Optional route param for RES-06 | `reroute` hook stripping `/admin/<uuid>` | No file moves, but `buildRoute`, `page.params` and form actions would not see the project; every link builder must re-insert it by hand |
| Optional route param | `?project=` query value | `<form action="?/save">` resolves against the current URL and **drops the query string**; 17 admin forms would need rewriting, and links need a persistent search param |
| Optional route param | Host-only cookie "current project" | Not "a route or query value" (RES-06's text); two tabs on two projects would write to whichever was selected last |

**Installation:** none.

## Package Legitimacy Audit

No external package is installed by this phase. Nothing to audit. **Packages removed:** none. **Flagged:** none.

## Findings

### 1. The host lookup this phase consumes (Phase 262)

- `public.project_for_host(p_host text) RETURNS uuid`, `LANGUAGE sql STABLE SECURITY DEFINER`, `search_path = ''`, EXECUTE to anon and authenticated (`apps/supabase/supabase/schema/306-project-domains.sql:291-305`) [VERIFIED: source].
- It normalises the argument itself: trimmed, lower-cased, cut at the first `:`, trailing dots stripped. It answers NULL alike for an unknown host, an unverified host, an archived project's host and an empty argument; a **suspended** project still resolves (it serves its closed page).
- Generated type: `project_for_host: { Args: { p_host: string }; Returns: string }` (`packages/supabase-types/src/database.ts:1747`) — **non-null in the type, NULL at run time**. The reader must treat the answer as `string | null` and validate it with `isCanonicalUuid` (Pitfall 3). `yarn assert:rpc-nullability` may already list it; check.
- No caller exists yet (262-VERIFICATION truth 3: "Callers: Phases 265, 270 — none exist today").
- 264-VERIFICATION note 1: the distribution's own `*.cloudfront.net` name reaches the app as `x-forwarded-host`; it resolves to NULL and must 404 like any unknown host. Note 2: CloudFront may or may not lower-case `Host` or strip a port; the SQL normalises, and the memo key must use the same normalisation (Pitfall 4).
- 262-VERIFICATION I-1: an archived project still accepts feedback rows by id and its public settings remain readable by id; after this phase an archived project is unreachable at any host, which is the frontend half of "not served at any host".

### 2. How the project reaches an adapter today

- `resolveProjectId(configured)` (`supabaseAdapter.ts:29-38`) takes `config.projectId` when non-empty, else `constants.PUBLIC_PROJECT_ID`, and throws `missing`/`invalid` naming `PUBLIC_PROJECT_ID`. The mixin calls it once in its constructor (`:81`); `scopedFrom` (`:103-138`) closes over the result.
- `resolveAdapterConfig(source)` (`api/dataProvider.ts:66-79`) never sets `projectId`; every adapter in production therefore uses the env value. Three arms: `locals` (server load/action/endpoint), `client` (universal loads, anon clients, job clients), `browser` (tab singleton).
- The four selectors (`dataProvider.ts:89`, `dataWriter.ts`, `adminWriter.ts`, `feedbackWriter.ts`) each `new` an adapter per call over `resolveAdapterConfig`; `supabaseAdapter.concurrency.test.ts` covers per-call freshness.
- Image upload takes the project explicitly from the adapter (`entityImageUpload.ts:33-48`, called with `this.projectId` from `supabaseDataWriter.ts:659,744` and `supabaseAdminWriter.ts:926`) — correct once the adapter is.

### 3. How the browser learns its project today

- Only through the env fallback: the browser bundle reads `$app/env/public`'s `PUBLIC_PROJECT_ID` when a `browser: true` or `client` adapter is built. `data-project-id` (`app.html:9`, substituted at `hooks.server.ts:119`) is read only by the E2E preflight (`tests/tests/support/servedProject.ts:8-36`).
- The root server load returns `{ supabaseCookies, analytics, defaultLocale }` (`routes/+layout.server.ts:39-47`); the root universal load forwards selected members (`routes/+layout.ts:20-57`) and does **not** forward a project.
- Browser-arm call sites: `contexts/utils/prepareDataWriter.ts:17` (17 uses through `adminContext`, `authContext`, `contestantContext`), `contexts/utils/prepareAdminWriter.ts:11`, `contexts/app/appContext.svelte.ts:295` (feedback), `contestant/utils/readAnswersLocked.ts:15`.

### 4. Where `PUBLIC_PROJECT_ID` is read (Inventory A, below) and where the env fallback is relied on (Inventory B)

See the two inventory tables. The ★ end state: the token appears in `src/env.ts:34` (declaration) and in the resolution module only. `#lib/utils/constants.ts:13` loses the key; `requiredEnv.ts`'s project rule moves into the resolution module and is imported back; the adapter's error messages stop naming the variable (they name "no project for this request"); the test mock `src/lib/testing/__mocks__/app-env-public.ts:8` stays (test infrastructure, outside the guard's corpus).

### 5. The route split (RES-01) needs a total classification of route ids

- `event.route.id` and `event.params` are set before `handle` runs (`kit/src/runtime/server/respond.js:381-383`, `hooks.handle(...)` at `:500`) [VERIFIED: source], so the split can be decided in a handle, from route ids, like `appGateHandle` already does (`hooks.server.ts:132-160`, `resolveAppGate`).
- Route roots today (`src/routes/`): `(voters)/**`, `contestant/**`, `admin/**`, `auth/confirm`, and `api/{admin,auth,client-error,contestant,diagnostics,health,oidc,usage}`. `isAdminRoute` and `isContestantRoute` exist (`lib/routes/appGates.ts:95`, `route.ts`), segment-exact.
- ★ Classes (a pure table in `#lib/routes/hostRoutes.ts`, unit-tested for totality against a walk of `src/routes`):
  - **tenant** (served on a tenant host and in `single`; 404 on a deployment host): `(voters)/**`, `contestant/**`, `api/contestant/**`, `api/oidc/**` (until Phase 272 moves the callback), `api/usage`.
  - **central** (served on a deployment host and in `single`; 404 on a tenant host): `admin/**`, `api/admin/**`.
  - **any**: `auth/confirm`, `api/auth/**`, `api/health`, `api/diagnostics`, `api/client-error`, and an unmatched route (`route.id === null`, SvelteKit's own 404).
- Static assets (`/_app/**`, `static/`) are served by adapter-node's static middleware before SvelteKit (`handler.js:195-200`) on every host; they carry no project data.

### 6. The root load on a request with no project

On a deployment host, a request that names no project (`/admin/login`, `/admin/forgot-password`, `/admin/email-sent`, `/admin/password-reset`, `/auth/confirm`, `api/*`) has `locals.projectId === undefined`. The root universal load today unconditionally reads four project-scoped payloads (`routes/+layout.ts:27-45`), and `+layout.svelte:76-96` treats empty `electionData`/`constituencyData` as an error unless `appSettings.projectClosed === true`. ★ The root server load returns `projectId: locals.projectId ?? null`; the root universal load, when it is `null`, builds no adapter and returns the empty-but-valid payload (`appSettingsData: {}`, `appCustomizationData: {}`, `electionData: []`, `constituencyData: []`) plus `projectless: true`, and `validity` admits empty data when `projectless`. These pages then render with static and build-time dynamic settings only. In `single` mode and on tenant hosts this branch never runs.

### 7. Origin (RES-03): the code already follows `url.origin`; the work is configuration and the start-up rules

- adapter-node: `public_origin = paths.origin || parse_origin(env ORIGIN)`; only when that is undefined does it call `get_origin(headers)`: protocol from `PROTOCOL_HEADER` or **`'https'`**, host from `HOST_HEADER` or the `Host` header, optional `PORT_HEADER` (`handler.js:22-35,72-90,159-191`) [VERIFIED: source]. `kit.config.js` sets no `paths.origin`.
- CloudFront: `viewer_protocol_policy = "redirect-to-https"` (`infra/modules/frontend-service/edge.tf:108,118`) and `origin_protocol_policy = "https-only"` (`:94`). Every request that reaches the app arrived over HTTPS at both hops, so with `PROTOCOL_HEADER` **unset** the origin is `https://<x-forwarded-host>`: no protocol header is trusted at all (Open Question 3, ★ leave it unset; this sidesteps 264's unobserved A9).
- `x-forwarded-host` is written (overwritten) by `viewer-host.js` (264, `infra/modules/frontend-service/viewer-host.js:1-11`) and the load balancer refuses requests without the origin secret (`origin.tf:80-111`), so in production only the distribution can set it. When it is absent adapter-node falls back to `Host`, which is the origin host (`origin.<domain>`): not in `project_domains`, so 404. Fail closed.
- **Dev and E2E** run Vite's dev server, not adapter-node (`e2e-run.sh` spawns `yarn dev`), so `HOST_HEADER` does not exist there: `url.origin` is the browser's own `Host`. There is no proxy boundary on a developer machine, and the host is only *used* after `project_for_host` resolves it, so no trust question arises locally. The `init` start-up check does not run in dev (`hooks.server.ts:193`). The production-build path (`docker-compose.dev.yml`) stays `single` with `ORIGIN`.
- Consumers that follow automatically: OIDC authorize `redirectUri` (`api/oidc/authorize/+server.ts:57`), callback `redirectUri` (`api/oidc/callback/+server.ts:65`), identity-provider same-origin (`api/contestant/identity-provider/+server.ts:19` → `identityProviderRegistration.ts:133`), relay same-origin and stamped host (`api/usage/+server.ts:14` → `analytics/runtime.ts:53-58` → `relay.ts:86,92`, `stamp.ts:24`), client-error same-origin (`api/client-error/+server.ts:12` → `clientErrors/runtime.ts:32-45`), diagnostics echo (`api/diagnostics/+server.ts:58`). SvelteKit's own CSRF origin check compares against `url.origin` too, so it becomes per host for free.
- Start-up rules (`requiredEnv.ts:14`, `REQUIRED_ENV` includes `ORIGIN` "because without it the Node adapter takes each request's origin from headers the client sets") must become mode-dependent: in `host` mode `ORIGIN` must be **unset** (else every tenant gets one fixed origin, Pitfall 6) and `HOST_HEADER` must be set. `HOST_HEADER`/`PROTOCOL_HEADER` are adapter-node's own variables, read from `process.env`; to be visible to `missingRequiredEnv({ ...privateEnv, ...publicEnv })` they must be declared in `src/env.ts` (`defineEnvVars`), which then pulls them into `environmentReference.test.ts`'s and `taskEnvironment.test.ts`'s contracts.
- Hand-over from 264 (`264-HUMAN-UAT.md` § Note for Phase 265): derive the task entries inside `infra/modules/frontend-service` from `tenant_zone` (like `PUBLIC_IDENTITY_PROVIDER_TYPE`, `main.tf:30`), not as operator-typed values; `ORIGIN` unset in `host` mode; with `tenant_zone` unset nothing may read `x-forwarded-host` (a viewer value reaches the origin then).

### 8. Server module state (RES-04)

See Inventory D. Summary: `projectDefaultLocale` is keyed (XC-56) but its **handle** builds its reader from the env (`projectDefaultLocale.ts:208-210,218-229`), and `init` reads one project at boot (`hooks.server.ts:198-203`); `projectAnalytics` is keyed (267-05, single-slot control seen red) but its reader builds a provider with the env project (`projectAnalytics.ts:199-203`) and would throw in `host` mode with `PUBLIC_PROJECT_ID` unset; the admin jobs are database rows scoped by `scopedFrom`, so "keyed by project" means the job's own writer (`condenseArguments.ts:51-58`, `generateQuestionInfo.ts:69`) carries the request's project; the new host memo is keyed by normalised host. Translation overrides and the default locale are request-scoped by XC-56. The client-error token bucket (`clientErrors/runtime.ts:20`) and the analytics queue (`analytics/runtime.ts:24-36`) are deployment-wide by design and carry no project data (events are stamped).

### 9. RES-06: what already checks grants against the project

- The Admin App's page admission already asks "an admin grant that reaches **this** project": `admin/(protected)/+layout.server.ts` reads `dataWriter.getProjectGrants()` → `get_user_project_grants(p_project_id = this.projectId)` (`supabaseDataWriter.ts:361-366`) and tests `ADMIN_GRANTS`. Form actions and job endpoints go through `requireAdminIdentity` → `callerMayOnProject('project.edit_questions')` → `user_can('project', this.projectId, …)` (`supabaseAdminWriter.ts:512-519`). Both are correct for a named project **as soon as the adapter carries it**.
- That means a planted "check disabled" in the resolution would **not** show up as a leak in an E2E run (the layout and RLS still refuse). Criterion 1's "seen failing with the check disabled" is therefore a **unit** control on the resolution module (Pattern 5), and the database stays the second line.
- `get_user_projects()` (266-02) lists reachable projects with role and permissions; ★ it serves the default landing on a projectless `/admin` (Open Question 4), not the per-request check (one row vs a list).

## Inventories

### Inventory A — every read of `PUBLIC_PROJECT_ID` in `apps/frontend/src` (non-test)

| File:line | What | ★ Action |
|---|---|---|
| `src/env.ts:34` | declaration in `defineEnvVars` | keep; guard allowlist (declaration) |
| `src/lib/utils/constants.ts:13` | `constants.PUBLIC_PROJECT_ID` | delete the key (and its comment, `:12`) |
| `src/hooks.server.ts:57-60` | `SERVED_PROJECT_ID` module constant | delete; `transformPageChunk` uses `event.locals.projectId ?? ''` |
| `src/hooks.server.ts:119` | `%projectId%` substitution | per request |
| `src/hooks.server.ts:198-203` | `init` boot read via `createProjectDefaultLocaleReader()` | `single`: read the pinned project (from the resolution module); `host`: skip (Open Question 7) |
| `src/lib/server/startup/requiredEnv.ts:61-67` | `projectIdStartupProblems` | move into the resolution module as `projectResolutionStartupProblems` (mode-aware), import it into `STARTUP_RULES` |
| `src/lib/server/analytics/stamp.ts:6,24` | `requestStamp(origin)` reads the env project | `requestStamp(projectId, origin)`; callers pass `locals.projectId` |
| `src/lib/api/adapters/supabase/supabaseAdapter.ts:15-38` | env fallback and two messages naming the variable | delete the fallback; `resolveProjectId(configured)` throws "no project for this adapter" when absent; keep the canonical-uuid check |
| `src/lib/api/adapters/supabase/supabaseAdapter.type.ts:71` | doc: "falls back to `constants.PUBLIC_PROJECT_ID`" | "required; the request's project" |
| `src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:566-569` | message "Check PUBLIC_PROJECT_ID against …" | reword: "belongs to a different project than this request's" (AUDIT § 2.1 item 3) |
| `src/lib/server/admin/requireAdminIdentity.ts:55` | comment names `PUBLIC_PROJECT_ID` (and "162-REVIEW WR-03") | rewrite: "the request's project"; drop the review reference (comment hygiene) |
| `src/lib/api/utils/auth/providers/requireConfigured.ts:4` | comment cites the `PUBLIC_PROJECT_ID` placement rule | rewrite the analogy (the token would trip the guard) |
| `src/lib/testing/__mocks__/app-env-public.ts:4-8` | test mock | keep; outside the guard's corpus (test infrastructure). Its doc changes: adapters no longer read it |

Outside `src` (not in RES-02's scope, listed so the guard's corpus decision is explicit): `apps/frontend/vite.projectIdEnv.ts` (dev-server env bridge, keep), `kit.config.js` comment, `tests/global-setup.ts`, `tests/scripts/e2e-run.sh`, the Edge Functions (`_shared/deploymentProject.ts`, Phase 270), `apps/supabase/supabase/config.toml:438`.

### Inventory B — adapter constructions that rely on the env project today

| Arm | Sites (file:line) | ★ After |
|---|---|---|
| `locals` (36) | `requireFeature.ts:27`, `requireAdminAction.ts:66`, `requireAdminIdentity.ts:58` (and `getUserData` at `:53`), `mailedLink.ts:163`, `passwordLoginAction.ts:45`, `routes/admin/(protected)/{pending-tasks/+page.server.ts:43, pending-tasks/+layout.server.ts:16, question-info/+page.server.ts:72, questions/+page.server.ts:74, questions/scopeChoices.server.ts:43, questions/[questionId=uuid]/+page.server.ts:46, questions/new/+page.server.ts:44, questions/categories/[categoryId=uuid]/+page.server.ts:48, +layout.server.ts:37, contestants/+page.server.ts:20, contestants/[…]/+page.server.ts:68, argument-condensation/+page.server.ts:48}`, `routes/auth/confirm/+page.server.ts:40`, `routes/contestant/(protected)/{[…]/(nominated)/preview/+page.server.ts:32, […]/+layout.server.ts:50,73, +layout.server.ts:49,126}`, `routes/contestant/register/code/sign-in/+page.server.ts:42`, `routes/api/admin/jobs/{abort-all:23, past:33, active:22, single/[jobId]/progress:23, single/[jobId]/abort:23}`, `routes/api/contestant/identity-provider/+server.ts:17,29` | no edit: `resolveAdapterConfig` reads `source.locals.projectId` (typed on `App.Locals`) |
| `client` (16) | `routes/+layout.ts:27`, `routes/(voters)/nominations/+layout.ts:30`, `routes/(voters)/(located)/+layout.ts:108`, `routes/admin/(protected)/question-info/+layout.ts:25`, `routes/admin/(protected)/argument-condensation/+layout.ts:25`, `routes/admin/(protected)/+layout.ts:44 (getUserData), 47, 68`, `server/contestant/registrationGuard.ts:43`, `server/i18n/projectDefaultLocale.ts:209`, `server/analytics/projectAnalytics.ts:199`, `routes/api/oidc/authorize/+server.ts:40`, `routes/api/oidc/callback/+server.ts:181`, `server/admin/features/condenseArguments.ts:51-58`, `server/admin/features/generateQuestionInfo.ts:69`, `lib/admin/utils/loadElectionData.ts:28` (source passed in) | required `projectId` on the arm; universal loads take `data.projectId` (root) or their own server load's `projectId` (the three loads that rebuild their client from their own `+layout.server.ts`), anon/server sites take `locals.projectId` or the memo's project argument, job sources take `source.locals.projectId` |
| `browser` (4) | `prepareDataWriter.ts:17`, `prepareAdminWriter.ts:11`, `appContext.svelte.ts:295`, `readAnswersLocked.ts:15` | required `projectId`; read `page.data.projectId` (from `$app/state`) at call time, throw when absent |

Unit tests that construct adapters without a project and will need one (11 files): `supabaseDataProvider.test.ts` (11 sites), `supabaseDataWriter.test.ts` (3), `supabaseDataWriter.integration.test.ts` (2), `supabaseAdminWriter.test.ts`, `supabaseAdminWriter.integration.test.ts`, `supabaseFeedbackWriter.test.ts`, `supabaseAdapter.concurrency.test.ts` (2), `dataProvider.test.ts` (2), `projectDefaultLocale.follow.test.ts` (2), `relay.test.ts`, `_guards/eslint-adapter-singleton-guard.test.ts` (fixtures, text only).

### Inventory C — origin uses

| File:line | Use | Follows the request host with `ORIGIN` unset? |
|---|---|---|
| `routes/api/oidc/authorize/+server.ts:57` | OIDC `redirect_uri` | yes |
| `routes/api/oidc/callback/+server.ts:65` | `redirect_uri` for the token exchange | yes |
| `routes/api/contestant/identity-provider/+server.ts:19` → `identityProviderRegistration.ts:133` | same-origin check | yes |
| `routes/api/usage/+server.ts:14` → `analytics/runtime.ts:53` → `relay.ts:86,92`, `stamp.ts:24` | same-origin, stamped host | yes |
| `routes/api/client-error/+server.ts:12` → `clientErrors/runtime.ts:32,43` | same-origin, stamped host | yes |
| `routes/api/diagnostics/+server.ts:58` | echo (off by default) | yes |
| `lib/auth/logoutDeadlineHandle.ts:51` | `event.url.hostname` for cookie copies | yes (per host, correct: sessions are host-only, `supabase/universal.ts:32`) |
| SvelteKit CSRF check (built in) | `Origin` vs `url.origin` | yes |
| `server/startup/requiredEnv.ts:12-14` | `ORIGIN` required | becomes mode-dependent |
| Browser: `jobStates.svelte.ts:92,95`, `clientErrors/reporter.ts:87`, two `goto` guards | `window.location.origin` | browser's own, unaffected |

### Inventory D — module-level server state

| Where | State | Project data? | ★ Disposition |
|---|---|---|---|
| `server/i18n/projectDefaultLocale.ts:72-99` | `entries: Map<projectId, ProjectEntry>` | yes | keyed; **the handle** must pass the request's project (`createReader(projectId)`); handle-level interleave test + unkeyed control |
| `server/i18n/requestScope.ts:8` | `AsyncLocalStorage<I18nScope>` | per request | XC-56; unchanged |
| `server/analytics/projectAnalytics.ts` (`createProjectAnalyticsSource`) | per-project `Map` | yes | keyed (267-05); pass `projectId: project` into its provider; re-run its interleave test as RES-04 evidence |
| new: host memo | `Map<normalisedHost, entry>` | maps host → project | keyed by host; bounded; interleave test of two hosts + single-slot control |
| `admin_jobs` (database) + `LiveJob` (per job instance) | rows scoped by `scopedFrom`; `LiveJob` holds one job | yes | the job's writer carries the request's project; interleave test of two jobs in two projects + control (writer built without the request's project) |
| `server/clientErrors/runtime.ts:20` | one token bucket | no (a rate) | deployment-wide by design; record it (one project's flood can throttle another's reports — accepted residue, note in docs) |
| `server/analytics/runtime.ts:24-36` | one provider, one queue | events, each stamped | deployment-wide by design (R10 stamp only) |
| `lib/i18n/overrides.ts:14`, `lib/routes/selectionOrder.ts:174` | log-dedupe `Set`s | ids/messages only | no action (a duplicate log may be suppressed across projects; not data) |
| `lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:118` | `signOutsRunningHere` counter | no | browser logout bookkeeping; no action |
| `lib/paraglide/runtime.js:812-934,1660` | `cachedUrl`, `cachedLocale`, route-strategy caches | locale only | no action here; **flag for Phase 268**: a strategy that makes the default locale per project must not use these module caches |
| `lib/contestant/nominations/forwardedOutcome.ts:38`, `lib/supabase/browser.ts:6`, `lib/auth/*`, `lib/components/**` | module state | browser only | no action (documented as browser-only in place) |

## Architecture Patterns

### System Architecture Diagram

```
Viewer ──https──> CloudFront ──(viewer-host.js: x-forwarded-host := Host)──https──> ALB (origin secret) ──> adapter-node
                                                                                     │ ORIGIN set (single): url.origin = ORIGIN
                                                                                     │ ORIGIN unset (host): url.origin = https://<x-forwarded-host>
                                                                                     v
 handle sequence:
  inFlight → basePrefixRedirect
   → projectResolution  ── mode=single ──> locals.projectId = pinned, hostClass = 'single'
   │                    ── mode=host ───> host ∈ DEPLOYMENT_HOSTS? ── yes ─> hostClass='deployment', projectId undefined
   │                                       │ no
   │                                       └─> hostMemo(normalise(url.host)) ──miss──> project_for_host (anon RPC)
   │                                             NULL → Response 404 (no session, no render)
   │                                             uuid → hostClass='tenant', locals.projectId = uuid
   │                    route class (hostRoutes table) vs hostClass ── mismatch ─> Response 404
   → supabase (per-request client, session read)
   → logoutDeadline
   → namedProject  ── hostClass='deployment' AND route has params.project ──>
   │                   verified session? ── no ─> leave undefined (app gate redirects to login)
   │                   get_user_project_grants(project) has ADMIN_GRANTS? ── no ─> 404
   │                                                                     yes ─> locals.projectId = params.project
   → projectDefaultLocale (reader for locals.projectId; fallback locale when undefined)
   → paraglide (transformPageChunk: %projectId% := locals.projectId ?? '')
   → appGate
        │
        v
 root +layout.server.ts: { supabaseCookies, analytics, defaultLocale, projectId: locals.projectId ?? null } (reads params.project)
 root +layout.ts: projectId null → projectless payload; else createDataProvider({ fetch, client, projectId, locale })
 server loads/actions/endpoints: createX({ fetch, locals })  → resolveAdapterConfig reads locals.projectId
 browser: createX({ fetch, browser: true, projectId: page.data.projectId })
        │
        v
 SupabaseAdapter (projectId required, canonical uuid) → scopedFrom / RPC p_project_id → Postgres (RLS second line)
```

### Recommended layout (new and moved files)

```
apps/frontend/src/lib/server/project/
├── resolution.ts          # the ONLY reader of PUBLIC_PROJECT_ID, PROJECT_RESOLUTION, DEPLOYMENT_HOSTS; config + startup rule
├── resolution.test.ts
├── projectResolutionHandle.ts   # the two handles (host resolution, named project); deps injected
├── projectResolutionHandle.test.ts
├── hostProjectMemo.ts     # createHostProjectSource: TTLs, negative cache, cap, first-read bound; no env read
└── hostProjectMemo.test.ts
apps/frontend/src/lib/api/adapters/supabase/utils/projectForHost.ts   # readProjectForHost(client, host): string | null (rpc lives in the adapter tree)
apps/frontend/src/lib/routes/hostRoutes.ts (+ .test.ts)               # routeHostClass(routeId): 'tenant' | 'central' | 'any'
scripts/assert-project-id-reads.mjs + scripts/fixtures/assert-project-id-reads.input.ts + scripts/tests/projectIdReadsGate.test.ts
```

### Pattern 1: one resolution module, read once, injected everywhere

**What:** `resolution.ts` reads the three variables once at import (from `#lib/utils/publicEnv.ts` and `#lib/server/privateEnv.ts`, so `vi.mock` can replace them), exports a frozen `ProjectResolutionConfig` (`{ mode: 'single'; pinnedProjectId: string } | { mode: 'host'; deploymentHosts: ReadonlySet<string> }`), `projectResolutionStartupProblems(env)`, and nothing that reads the environment again. The handles take the config and their readers as arguments (`createProjectResolutionHandle({ config, hostSource, … })`), like `createProjectDefaultLocaleHandle(source, createReader)`.
**When:** always; the guard depends on there being one reader.
**Shape:**
```typescript
// Source: this tree's own memo/handle factories (projectDefaultLocale.ts:218-229) — shape only
export type HostClass = 'single' | 'tenant' | 'deployment';
// app.d.ts, App.Locals:
//   projectId: string | undefined;   // the request's project, set by the resolution handle
//   hostClass: HostClass;
export function createHostResolutionHandle(deps: {
  config: ProjectResolutionConfig;
  hostProject: (host: string) => Promise<string | null | 'unavailable'>;
  routeHostClass: (routeId: string | null) => 'tenant' | 'central' | 'any';
}): Handle {
  return async ({ event, resolve }) => {
    const resolved = await resolveHost(deps, event.url.host);      // single → pinned; host → memo
    if (resolved === 'not-found') return new Response(null, { status: 404 });
    if (resolved === 'unavailable') return new Response(null, { status: 503 });
    if (!served(deps.routeHostClass(event.route.id), resolved.hostClass)) return new Response(null, { status: 404 });
    event.locals.hostClass = resolved.hostClass;
    event.locals.projectId = resolved.projectId;                    // undefined on a deployment host
    return resolve(event);
  };
}
```

### Pattern 2: the project as a required, compile-checked adapter input

**What:** `AdapterSource`'s `client` and `browser` arms gain `projectId: string`; the `locals` arm's `locals` type gains `projectId: string | undefined`; `resolveAdapterConfig` copies it into `SupabaseAdapterConfig.projectId` (now required); `resolveProjectId` loses its fallback and throws when the value is absent or not canonical. A request with no project (deployment host, nothing named) that tries to build an adapter fails closed with a 500, never with another project's rows.
**Why:** the compiler lists every site (Inventory B) and no future site can forget; the `locals` arm keeps its 36 call sites untouched.
```typescript
// api/dataProvider.ts (shape)
if ('locals' in source) return { ...locales, fetch: source.fetch, client: source.locals.supabase,
  verifySession: source.locals.safeGetSession, projectId: requireRequestProject(source.locals.projectId) };
if ('client' in source) return { ...locales, fetch: source.fetch, client: source.client, projectId: source.projectId };
if ('browser' in source) return { ...locales, fetch: source.fetch, client: createSupabaseBrowserClient(), projectId: source.projectId };
```

### Pattern 3: root data carries the project; the browser reads it at call time

- Root `+layout.server.ts` returns `projectId: locals.projectId ?? null` and **reads `params.project`** (tracked) so it reruns when a central-host admin navigates between projects; voter routes have no such param, so their root load is unaffected (the `(located)` invariant concerns that load's URL reads, not the root's params). The root `+layout.ts` forwards `projectId` (it shadows the server data, `+layout.server.ts` § Shadowing).
- The three universal loads that rebuild their client from their own server data (`(voters)/(located)`, `admin/(protected)/question-info`, `admin/(protected)/argument-condensation`) get `projectId` from their own `+layout.server.ts` (one shared helper returning `{ supabaseCookies, projectId }` beside the existing cookie filter); the two that take the client from `parent()` (`nominations`, `admin/(protected)/+layout.ts`) take `projectId` from it too.
- Browser writers: `prepareDataWriter()`, `prepareAdminWriter()`, the feedback writer and `readAnswersLocked` read `page.data.projectId` from `$app/state` when called (browser-only, already asserted) and throw when it is absent. Do not cache it in a module variable: on the central host the project changes with client-side navigation.

### Pattern 4: host memo with bounded positive and negative caching

`createHostProjectSource({ read, now, positiveMaxAgeMs = 60_000, negativeMaxAgeMs = 10_000, maxEntries = 1024, firstReadTimeoutMs = 2_000 })`: normalise the key exactly as the SQL does (`rtrim(split_part(lower(trim(h)), ':', 1), '.')`), answer a fresh entry at once, refresh a stale positive entry in the background while answering the old value (the 267 memo's semantics), re-read a stale negative entry, share one in-flight read per host, evict the oldest entry beyond `maxEntries`, and answer `'unavailable'` (→ 503) when a host's **first** read fails or exceeds the bound. Keep the last good value on a failed refresh. A host that turns archived or unverified stops serving within one positive window (Open Question 2).

### Pattern 5: the named project (RES-06), checked in the resolution

- ★ Route shape: an optional segment `/admin/[[project=uuid]]/…` over the protected group and `/api/admin/[[project=uuid]]/jobs/…` (Open Question 1). `single` mode and E2E keep `/admin/questions` (param absent); the central host uses `/admin/<uuid>/questions`. `buildRoute` already carries route params from the current page (`filterPersistent` keeps every `isRouteParam` key, `buildRoute.ts:40-45`), so adding `project` to `ROUTE_PARAMS` propagates it through every `getRoute`-built link; `<form action="?/save">` keeps the path; loads that read `params.project` rerun on a switch.
- The check lives in the resolution (a `namedProject` handle after `supabaseHandle`): on a deployment host, for a route whose class is `central` and whose `params.project` is set, read the verified session (`locals.safeGetSession()`; memoised per request, the protected layout needs it anyway), then `get_user_project_grants(params.project)` through a data writer built for that project, and admit only `hasAnyGrant(grants, ADMIN_GRANTS)`. Refuse with **404** (★ do not confirm a project exists to a caller who cannot reach it). With no session, leave `locals.projectId` undefined and let `appGateHandle` redirect to the login page as today.
- "Written so a contestant route could later use it": the handle takes the accepted grant set per route class as a parameter (`ADMIN_GRANTS` for `central`), so a future contestant route on the central host passes `CONTESTANT_GRANTS`.
- **Negative control:** a unit test with a fake grants reader that answers an admin grant for project A only; a request naming B is refused; the planted variant that skips the check admits B (seen red), restored (green). The protected layout's own admission and RLS remain the second line (Finding 9).

### Pattern 6: the `PUBLIC_PROJECT_ID` guard (repo convention for `assert:*` scripts)

Follow `scripts/assert-no-session-in-loads.mjs`: Check 0 corpus is real (walk `apps/frontend/src`, `.ts`/`.svelte`/`.js`/`.mjs`, excluding `*.test.ts`, `*.spec.ts`, `**/__mocks__/**`, `src/lib/testing/**` and the generated `src/lib/paraglide/**`; a floor and named anchors such as `hooks.server.ts`); Check 1 the token `PUBLIC_PROJECT_ID` in code (comment-masked, **string literals included**) in any file other than `src/env.ts` and `src/lib/server/project/resolution.ts`; Check 2 the self-test fixture (`scripts/fixtures/assert-project-id-reads.input.ts`) scanned on every run against its committed expected `path:line` list; Check 3 chain membership (`assert:project-id-reads` in root `package.json` and a token of `lint:check`, by membership, never position). Gate spec `scripts/tests/projectIdReadsGate.test.ts` plants a read in a temp copy (e.g. `constants.PUBLIC_PROJECT_ID` in a route file, and `env['PUBLIC_' + 'PROJECT_ID']`-style computed spelling recorded as a stated residual) and requires the script to fail, then passes on the clean tree. State the residuals in the header (computed names are unread; files outside `apps/frontend/src` are out of scope; `vite.projectIdEnv.ts` is outside `src` on purpose).

### Anti-Patterns to Avoid
- **A module-level "current project":** any `let currentProject` on the server is the cross-tenant leak this phase exists to prevent; the browser equivalent goes stale on central-host navigation.
- **Resolving from `x-forwarded-host` by hand:** read `event.url.host`; adapter-node already chose the right header. Reading the header directly would also trust it in `single` deployments where a viewer value reaches the origin (264 truth 9).
- **Rendering the error page for an unknown host:** `error(404)` in `handle` renders through the root layout, which would build adapters with no project. Return a bare `Response`.
- **Putting the named-project check only in the protected layout:** form actions, endpoints and the root load would see the unchecked id.
- **`invalidateAll`-based switching:** instead of tracked params; it reruns every load including voter ones and hides the dependency.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Host normalisation and verified/archived rules | a TS copy of the rules | `project_for_host` (the memo key uses the same normalisation only for keying) | One place decides; SQL already pinned by pgTAP 84 |
| Request origin from proxy headers | parsing `x-forwarded-*` | adapter-node `HOST_HEADER` (and its `https` default) | Already validated (`:` refused in protocol, port numeric) |
| "Does the caller reach project X" | decoding the JWT grant claim | `get_user_project_grants` / `user_can` through the request's verified client | The claim is unverified until `safeGetSession`; `requireAdminIdentity`'s docstring explains the forged-cookie case |
| Per-request scope | a second `AsyncLocalStorage` | `event.locals` + the existing i18n scope | One mechanism; universal loads get data, not ALS |
| Memo semantics (first-read bound, background refresh, last good value) | a new design | the shape of `createProjectAnalyticsSource` / `createProjectDefaultLocaleSource` | Same tests, same failure modes, reviewers already know them |
| Route membership | path prefixes | route ids + `isAdminRoute`/`isContestantRoute` | Locale prefixes and base paths make pathnames lie (`appGates.ts:11`) |

**Key insight:** the adapter family already scopes every query by its own `projectId`; the whole phase is about making that one value come from the request, and making it impossible to construct an adapter without it.

## Common Pitfalls

### Pitfall 1: stale root data after switching projects on the central host
**What goes wrong:** the root server load reads no params, so a client-side navigation from `/admin/A/…` to `/admin/B/…` keeps A's app settings, customization and translation overrides in `page.data` while B's admin pages render.
**How to avoid:** the root server load reads `params.project` (tracked), so it and the root universal load rerun when the named project changes. Unit-test it with the read-recording proxy pattern of `routes/(voters)/(located)/layout.tracking.test.ts` (the param must be read; `url` must still not be).
**Warning signs:** a central-host E2E (273) showing A's translation override on B's page.

### Pitfall 2: `host` mode with `PUBLIC_PROJECT_ID` unset crashes memo readers
**What goes wrong:** `projectAnalytics.ts:199` and `projectDefaultLocale.ts:209` build providers with no project; with the fallback gone they throw, and with the fallback kept they read the wrong project.
**How to avoid:** both readers receive the project they are asked about (`createDataProvider({ …, projectId: project })`).

### Pitfall 3: `project_for_host` is typed non-null
**What goes wrong:** `Returns: string` in the generated types; an unknown host yields `null` at run time, which `String(null)` or a careless `?? ''` turns into a "project".
**How to avoid:** the reader returns `string | null` and accepts only `isCanonicalUuid(answer)`; check whether `assert:rpc-nullability` needs a disposition.

### Pitfall 4: an unbounded negative cache
**What goes wrong:** the wildcard alias admits every label, so random hosts (`x1.zone`, `x2.zone`, …) each add a memo entry; memory grows without bound, or, without negative caching, each costs a database round-trip.
**How to avoid:** `maxEntries` with oldest eviction, a short negative TTL, and one in-flight read per host. Test the cap.

### Pitfall 5: the relay and client-error handler on a request with no project
**What goes wrong:** `/api/usage` on the central host, or `/api/client-error` from an admin login page, stamps `project: ''`; `settingsFor('')` would build a provider for `''` and throw or read nothing useful.
**How to avoid:** `api/usage` is class `tenant` (404 on the central host); in the relay and the client-error forward, a missing project is a silent drop (204, no settings read) — add a unit case beside the existing "reads nothing of the request" case (267-07 rebase note).

### Pitfall 6: `ORIGIN` left set in `host` mode
**What goes wrong:** adapter-node uses `ORIGIN` for every request; every tenant's OIDC `redirect_uri` and same-origin check name the one origin; same-origin POSTs from tenants are refused 403 (and SvelteKit's CSRF check refuses form posts).
**How to avoid:** the start-up rule refuses `ORIGIN` in `host` mode, names it and the remedy; the infra module omits it when `tenant_zone` is set.

### Pitfall 7: the 404 must come before any session or project work
**What goes wrong:** placing host resolution after `supabaseHandle` makes every unknown-host request parse cookies and possibly refresh a session against Supabase Auth.
**How to avoid:** host resolution is the third handle (after `inFlight` and `basePrefixRedirect`); the named-project check is a separate later handle that needs the session.

### Pitfall 8: the guard tripping on prose or on itself
**What goes wrong:** rewritten comments that still say `PUBLIC_PROJECT_ID` (e.g. `requireConfigured.ts:4`) fail the guard; or a comment-blind guard passes a real read hidden in a template string.
**How to avoid:** comment-masked scan, string literals included (the variable is reached by name in strings, `env['…']`); rewrite the comments; keep error messages that must name the variable inside the resolution module.

### Pitfall 9: the projectless confirm page and mailed-link claim
**What goes wrong:** `/auth/confirm` on the central host calls `createDataWriter({ fetch, locals }).getProjectGrants()` (`+page.server.ts:40`) and `claimInvitations()` (`mailedLink.ts:163`), both project-scoped; with no project they throw.
**How to avoid:** on a projectless request skip the grant read (cancel route = `AdminAppHome`) and make the claim a no-op; admin invitation claiming in `host` mode is a cross-phase item (Open Question 6).

### Pitfall 10: Phase 268 edits the same handle chain
**What goes wrong:** both phases edit `hooks.server.ts` (sequence, `init`, `paraglideHandle`), `projectDefaultLocale.ts` (handle reader vs. the base-locale disagreement rule) and the root layouts (`defaultLocale` vs `projectId`).
**How to avoid:** file ownership below; 265's hooks/root-layout plan lands before 268's plans touch those files, or 268's plans name the hunks.

### Pitfall 11: unit tests relying on the mocked env project
**What goes wrong:** removing the fallback turns ~25 test constructions red for a reason unrelated to behaviour.
**How to avoid:** one shared `TEST_PROJECT_ID` constant exported from `src/lib/testing/`, passed explicitly; do it in the same commit as the fallback removal; record the count.

### Pitfall 12: targeted runs of a phase that touches every request
**What goes wrong:** the hooks and adapter changes serve every route, so "every project whose tests drive a route the change serves" is the whole suite.
**How to avoid:** the plan that rewires hooks and adapters makes its targeted run as `--project perm-closed-project` (its setup depends on every leaf: the whole suite, ~1125 tests, about 60 min here; STATE.md note), and the narrower plans run their named projects (Validation Architecture).

## Code Examples

### The resolution's mode-aware start-up rule (shape)
```typescript
// Source: requiredEnv.ts STARTUP_RULES shape (this tree)
export function projectResolutionStartupProblems(env: StartupEnv): Array<string> {
  const mode = (env.PROJECT_RESOLUTION ?? '').trim() || 'single';
  if (mode === 'single') return projectIdProblem(env.PUBLIC_PROJECT_ID) ? ['PUBLIC_PROJECT_ID'] : [];
  if (mode !== 'host') return ['PROJECT_RESOLUTION'];
  return [
    ...(isUnset(env.HOST_HEADER) ? ['HOST_HEADER'] : []),
    ...(!isUnset(env.ORIGIN) ? ['ORIGIN'] : []),            // must be unset in host mode
    ...(deploymentHostsProblem(env.DEPLOYMENT_HOSTS) ? ['DEPLOYMENT_HOSTS'] : [])
  ];
}
// REQUIRED_ENV drops 'ORIGIN'; the single-mode branch of a separate rule keeps requiring it.
```

### An interleave test with an unkeyed control (shape)
```typescript
// Source: projectAnalytics.test.ts:62 "answers each project its own value when two reads settle out of order"
it('serves each request the default locale of its own project when two requests interleave', async () => {
  const reads = deferredReaders({ A: 'fi', B: 'sv' });            // B settles first
  const handle = createProjectDefaultLocaleHandle(source, (projectId) => reads.readerFor(projectId));
  const [a, b] = await Promise.all([run(handle, eventFor('A')), run(handle, eventFor('B'))]);
  expect([a.locals.defaultLocale, b.locals.defaultLocale]).toEqual(['fi', 'sv']);
});
// Control (seen red, then reverted): a handle whose reader ignores the event's project.
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Module-singleton adapters | Per-call factories over a named client source | 157.2 (in tree) | The project can ride on the source |
| `overrideMap` keyed by locale, `defaultLocale` mutated per request | ALS request scope | XC-56, `bd439c851` (on the base) | RES-04's i18n items are done |
| Static-file data mode | Supabase only | SRV-1, `225dc2a9d` (on the base) | One adapter family to rewire |
| Job store in module maps | `admin_jobs` rows, `scopedFrom` | in tree (`jobs/README.md`) | "Keyed job store" = the job's writer carries the project |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `page` from `$app/state` can be read in a `.svelte.ts`/`.ts` module function called in the browser outside component init | Pattern 3 | Low: fall back to passing `projectId` from the contexts, which hold `page` already |
| A2 | Reading `params.project` in the root server load makes it (and the root universal load) rerun when only that param changes, and never on voter routes (no such param) | Pitfall 1 | Medium: stale cross-project root data on the central host; the tracking test catches it |
| A3 | An optional param `[[project=uuid]]` directly under `routes/admin/` coexists with `admin/login` etc. and with `questions/[questionId=uuid]` without ambiguity | Pattern 5 | Medium: SvelteKit route-sorting surprise; a route-consistency test (`routeConsistency.test.ts`) and a spike confirm |
| A4 | The ALB never rewrites a request to HTTP toward the task (`origin_protocol_policy = https-only`), so `https` is always the right protocol with `PROTOCOL_HEADER` unset | Finding 7 | Low; if a deployment ever terminates HTTP, it sets `PROTOCOL_HEADER` |
| A5 | No E2E spec asserts on behaviour of the env fallback in the browser (e.g. reading `$app/env/public` for the project) | Inventory B | Low; the targeted whole-suite run shows it |
| A6 | 60 s for an archived host to stop serving is acceptable (matches the other two memos' windows) | Pattern 4 | Low; operator may want 0 for archival (Open Question 2) |
| A7 | The scoped-query guard's rpc disposition vocabulary has an entry fit for a deployment-wide lookup | Constraints | Low; add one if not |
| A8 | `terraform` is not on this box's PATH, so the infra module's `terraform test` runs in CI (`infra-validate`) rather than locally; the vitest infra suite runs locally | Environment | Low; install terraform if a plan needs a local `terraform test` |

## Open Questions (RESOLVED — see 265-OPERATOR-ROUND.md)

1. **How does a central-host request name the Admin App's project?** (RES-06)
   - ★ **An optional route segment** `/admin/[[project=uuid]]/…` (protected group) and `/api/admin/[[project=uuid]]/jobs/…`. `single` URLs unchanged; `project` joins `ROUTE_PARAMS` so `buildRoute` carries it; form actions keep it; about 22 route-id strings in 12 files and `ADMIN_PROT` change. Spike the route sort first (A3).
   - Alternative: `reroute` strips `/admin/<uuid>` (no file moves; every link builder re-inserts the segment by hand).
   - Alternative: `?project=` query (17 admin forms must carry it; a dropped query silently lands projectless).
2. **The host memo's TTL** (AUDIT § 2.1 item 1)
   - ★ 60 s positive (stale-while-revalidate), 10 s negative, 1024 entries, 2 s first-read bound, 503 on a failed first read, last good value kept on a failed refresh. An archived or unverified host stops serving within 60 s.
   - Alternative: 0 s positive for archival-sensitive deployments (one RPC per request).
3. **`PROTOCOL_HEADER` in `host` mode**
   - ★ Leave it **unset**: adapter-node then uses `https`, which every request is (CloudFront `redirect-to-https`, `https-only` to origin). No protocol header is trusted, and 264's A9 needs no observation. Documented as "set only if a deployment terminates HTTP".
   - Alternative: `PROTOCOL_HEADER=x-forwarded-proto` once A9 is observed.
4. **What does a projectless `/admin` on the central host do?** (the "one default way")
   - ★ Redirect a signed-in caller to the first project `get_user_projects()` lists in which they hold an admin grant (ordered by name, then id); none → the existing "not authorized" flow. The downstream switcher replaces it (SEAM-02, Phase 271). No new UI, no new string.
   - Alternative: 404 until a project is named.
5. **Where do the deployment hosts and the mode come from?**
   - ★ Env: `PROJECT_RESOLUTION` (`single` | `host`, unset = `single`) and `DEPLOYMENT_HOSTS` (comma-separated hosts, required in `host` mode), both private, both read only by the resolution module, declared in `src/env.ts`, `.env.example`, `task-environment.json` and the docs reference. In the frontend-service module both are derived from `tenant_zone` (with the central host's label as a module input, ★ default `admin`), and `ORIGIN` is omitted when it is set (264's hand-over). `PUBLIC_PROJECT_ID` is optional and unread in `host` mode (research flag: ★ optional).
   - Alternative: read the deployment hosts from `private.deployment_settings` through a definer RPC (one more lookup; the reserved-label list already lives there for the database's own check).
   - Phase 270 will need the same mode signal in the Edge Functions; ★ the same name `PROJECT_RESOLUTION`, which makes it an env-pair registry entry then.
6. **Admin mailed links and invitation claims in `host` mode**
   - What we know: `/auth/confirm` claims invitations for the request's project (`mailedLink.ts:163`); sessions are host-only; Phase 270 makes every mailed link start with the project's primary (tenant) origin, where the Admin App answers 404.
   - ★ This phase makes `/auth/confirm` class `any` and safe on a projectless request (no grant read, no claim, lands on `AdminAppHome`), and hands the design of admin links (central host, project named in the landing path, claim on the central host) to Phase 270 with a note in its plan inputs. No 265 criterion depends on it.
7. **The boot-time default-locale check in `host` mode**
   - ★ `single`: unchanged, for the pinned project. `host`: skipped (no single project); the per-request memo already refuses a disagreeing column and logs it, and Phase 268 replaces the rule.
8. **Targeted E2E for the adapter/hooks plan**
   - ★ `--project perm-closed-project` (whole suite as dependencies). The final plan's full run is still made, per the ruling.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | build, vitest, guard | ✓ | 24.21.0 | — |
| Yarn | workspaces | ✓ | 4.18.1 | — |
| Docker + Supabase CLI | live integration test of `project_for_host`, E2E | ✓ | Docker 29.9.3; `supabase` on PATH | run `openvaa-stack-up` first |
| `openvaa-stack-up` | stack start on this box | ✓ | — | — |
| Deno | not needed (no Edge Function change) | ✓ (`node_modules/.bin/deno`) | — | — |
| Terraform | `terraform test` of the frontend-service module change | ✗ | — | CI `infra-validate` job; `yarn test:unit:infra` (vitest) runs locally |

**Missing with no fallback:** none. **Missing with fallback:** Terraform (CI).

## File Ownership in Wave B (overlap with 268, 267, 266)

| File | 265 owns | Others |
|---|---|---|
| `src/hooks.server.ts` | handle sequence (two new handles), `SERVED_PROJECT_ID` removal, `%projectId%` per request, `init` per mode | 268: `paraglideHandle` strategy, the disagreement rule in `init` |
| `src/lib/server/i18n/projectDefaultLocale.ts` | `createProjectDefaultLocaleHandle`'s reader signature (`createReader(projectId)`), `createProjectDefaultLocaleReader(projectId)`, undefined-project path | 268: `apply()`'s base-locale rule, subsets |
| `src/routes/+layout.server.ts`, `+layout.ts`, `+layout.svelte` | `projectId`, `params.project` read, projectless branch and `validity` | 268: `defaultLocale` handling, switcher data |
| `src/lib/api/**` selectors, `supabaseAdapter.ts`, `.type.ts` | all | 266/267 complete; no conflict |
| `src/lib/server/analytics/{stamp,runtime,projectAnalytics,relay}.ts`, `clientErrors/runtime.ts` | project argument, no-project drop | 267 complete |
| `src/lib/server/startup/requiredEnv.ts`, `src/env.ts`, `.env.example`, docs env page, `infra/modules/frontend-service/**` | all | 270 later adds the Edge side of the mode |
| `src/lib/routes/{route,params,appGates}.ts`, `admin/**` route moves | all | 271 builds the seam on them |

★ Land 265's hooks/root-layout plan before 268 edits those files.

## Recommended Plan Split

1. **265-01 Resolution core (no wiring).** `resolution.ts` (config, the only env reader, `projectResolutionStartupProblems`), `hostProjectMemo.ts`, `utils/projectForHost.ts` (+ selector re-export, scoped-query disposition), `hostRoutes.ts` with a totality test over `src/routes`. Unit tests incl. the memo's two-host interleave + single-slot control and cap; one live integration test of the reader against the local stack (rows inserted with the service role, removed after), gated like `supabaseAdminWriter.integration.test.ts`.
2. **265-02 The project on every adapter (single mode).** `App.Locals.projectId/hostClass`; the host-resolution handle in `single` mode; `AdapterSource` arms; `resolveProjectId` without fallback; `constants.PUBLIC_PROJECT_ID` removed; root and nested loads; browser arm from `page.data`; `data-project-id` per request; `TEST_PROJECT_ID` in tests. Targeted run `perm-closed-project` (whole suite).
3. **265-03 Server call sites and RES-04.** Default-locale handle and `init`; `projectAnalytics` reader; `requestStamp(projectId, origin)` and the no-project drop; OIDC authorize/callback; `registrationGuard`; job features' `jobSource.projectId`; `requireAdminIdentity` and `supabaseDataWriter` texts; the "fourteen" comment. Interleave tests (default-locale handle, two jobs in two projects) with unkeyed controls; re-run `projectAnalytics`' control. Targeted runs: `voter-journey`, `voter-locale-prefix`, `client-error-reporting`, `voter-pageview-only`, `analytics-consent-free`, `bank-auth`, `contestant-identity-provider`, `admin-questions`, `admin-access`.
4. **265-04 The guard.** `assert-project-id-reads.mjs`, fixture, gate spec, `lint:check` membership; planted-read control seen red. (After 02 and 03 remove every read.)
5. **265-05 `host` mode and RES-06.** Host branch of the handle (404 `Response`, deployment hosts, route classes); route move to `[[project=uuid]]` (after the spike), `ROUTE_PARAMS`, `/api/admin` jobs URLs; named-project handle with the grants check and its disabled-check control; projectless root load; projectless `/auth/confirm`; default landing. Unit tests for every branch of criterion 1. Targeted runs: `admin-access`, `admin-questions`, `admin-contestants`, `admin-nomination-review`, `admin-account-flows`, `admin-a11y-scan`, `invitation-landing`, `auth-service-contract`.
6. **265-06 Origin, env and infra (RES-03).** `src/env.ts` (`PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS`, `HOST_HEADER`, `PROTOCOL_HEADER`), mode-aware start-up rules (`REQUIRED_ENV` without `ORIGIN`, a single-mode `ORIGIN` rule), `requiredEnv.test.ts` cases for both modes, `.env.example`, `task-environment.json` + the module's derivation from `tenant_zone` (+ `ORIGIN` omission) + `taskEnvironment.test.ts`/`environmentReference.test.ts`/tftest updates, docs (environment variables, deployment guide § host mode, `infra/README.md`). No E2E run needed beyond a `client-error-reporting` smoke if no frontend runtime file changed.
7. **265-07 Close.** Docs (`data-api-and-adapters`, architecture, CLAUDE.md § Project scoping wording if the operator wants it), the summed deltas, one full run in `single` mode against `restack-mt-full` (1125/1125) plus `-consent-free` 7/7.

Order: 01 → 02 → 03 → (04 ∥ 06) → 05 → 07. 05 after 03 because both edit `hooks.server.ts`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest (frontend `apps/frontend/vitest.config.ts`; root scripts `scripts/vitest.config.ts`; infra `infra/vitest.config.ts`); Playwright E2E via `tests/scripts/e2e-run.sh` |
| Config files | as above; `tests/playwright.config.ts` |
| Quick run command | `cd apps/frontend && yarn vitest run src/lib/server/project src/lib/api src/lib/routes/hostRoutes.test.ts` |
| Full suite command | `yarn test:unit` (includes `test:unit:infra`) and `yarn lint:check` (includes the new guard) |
| E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/265-<plan>-<project> --no-db-reset --no-watch --project <p>`; final `tests/e2e-runs/265-full` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| RES-01 | `single` resolves the pinned project; nothing new set = unchanged | unit + E2E | `vitest run src/lib/server/project/projectResolutionHandle.test.ts`; whole-suite targeted run | ❌ Wave 0 |
| RES-01 | `host`: verified host → project; unknown/unverified/archived → 404 before session work; `*.cloudfront.net` → 404 | unit (fake reader) + live integration (`project_for_host` through the anon client) | `vitest run …/projectResolutionHandle.test.ts …/projectForHost.integration.test.ts` | ❌ |
| RES-01 | central host: admin served, voter/contestant 404; tenant host: admin 404; totality of the route table | unit | `vitest run src/lib/routes/hostRoutes.test.ts` | ❌ |
| RES-02 | every adapter arm carries the project; no fallback; browser arm reads `page.data` | unit + typecheck | `vitest run src/lib/api`; `yarn typecheck` | partial (update 11 files) |
| RES-02 | `data-project-id` per request; preflight passes in `single` | E2E (preflight runs in every E2E run) | any targeted run | ✅ |
| RES-02 | guard fails on a planted read | gate spec | `vitest run --config scripts/vitest.config.ts scripts/tests/projectIdReadsGate.test.ts`; `yarn assert:project-id-reads` | ❌ |
| RES-03 | start-up rules per mode (`ORIGIN` refused in `host`, `HOST_HEADER` required) | unit | `vitest run src/lib/server/startup/requiredEnv.test.ts` | ✅ (extend) |
| RES-03 | task environment derivation from `tenant_zone` | infra vitest + `terraform test` (CI) | `yarn test:unit:infra` | ✅ (extend) |
| RES-04 | host memo: two hosts interleaved, single-slot control red; cap | unit | `vitest run …/hostProjectMemo.test.ts` | ❌ |
| RES-04 | default-locale handle: two requests interleaved, unkeyed-reader control red | unit | `vitest run src/lib/server/i18n/projectDefaultLocale.test.ts` | ✅ (extend) |
| RES-04 | admin jobs: two jobs in two projects write their own project; control red | unit | `vitest run src/lib/server/admin/features` | ❌ |
| RES-04 | analytics memo keyed (267 control re-run) | unit | `vitest run src/lib/server/analytics/projectAnalytics.test.ts` | ✅ |
| RES-06 | named project admitted only with an admin grant on it; disabled-check control red; 404 not 403 | unit | `vitest run …/projectResolutionHandle.test.ts` | ❌ |
| RES-06 | root load reads `params.project` and never `url` | unit (read-recording proxy) | `vitest run src/routes/layout.server.test.ts` | ✅ (extend) |
| all | full `single`-mode suite green vs `restack-mt-full` 1125/1125 | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/265-full --no-db-reset --no-watch` | ✅ |

No pgTAP change is expected (no schema change). If `assert:rpc-nullability` needs a `project_for_host` entry, that is a script fixture, not a migration.

### Targeted E2E projects (names from `tests/playwright.config.ts`)
- Adapter/hooks plan: `perm-closed-project` (whole suite as dependencies).
- Server call sites: `voter-journey`, `voter-locale-prefix`, `cold-entry-dataroot`, `client-error-reporting`, `voter-pageview-only`, `analytics-consent-free`, `bank-auth`, `contestant-identity-provider`, `admin-questions`, `admin-access` (pulls the perm chain, ~873 tests).
- `host`-mode/RES-06 plan (route move): `admin-access`, `admin-questions`, `admin-contestants`, `admin-nomination-review`, `admin-account-flows`, `admin-a11y-scan`, `invitation-landing`, `auth-service-contract`, `contestant-password-recovery`.
- Every plan records per-project test-count deltas (★ expected 0: no E2E spec is added; host-mode specs are 273's) and title pins against `restack-mt-full`.

### Sampling Rate
- **Per task commit:** the quick vitest command for the touched directory; `yarn typecheck` after any `AdapterSource` change.
- **Per plan:** `yarn test:unit`, `yarn lint:check`, `yarn format:check`, the plan's targeted E2E runs.
- **Phase gate:** full E2E run `265-full` green against `restack-mt-full` with the summed deltas, plus `265-full-consent-free` 7/7.

### Wave 0 Gaps
- [ ] `src/lib/server/project/{resolution,hostProjectMemo,projectResolutionHandle}.test.ts`
- [ ] `src/lib/routes/hostRoutes.test.ts`
- [ ] `src/lib/api/adapters/supabase/utils/projectForHost.integration.test.ts` (needs the stack)
- [ ] `scripts/tests/projectIdReadsGate.test.ts` + `scripts/fixtures/assert-project-id-reads.input.ts`
- [ ] `src/lib/testing/testProject.ts` (`TEST_PROJECT_ID`)
- [ ] job-feature interleave test file

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | indirectly | `safeGetSession` (one verification path) before the named-project check |
| V3 Session Management | yes | host-only cookies unchanged; a session on one host never applies on another |
| V4 Access Control | yes | named project admitted only after `get_user_project_grants`; tenant/central route split; RLS and `user_can` as the second line |
| V5 Input Validation | yes | host normalised by `project_for_host`; project ids canonical-uuid checked (`isCanonicalUuid`); route matcher `uuid` |
| V6 Cryptography | no | — |
| V14 Configuration | yes | mode-aware start-up refusal (`ORIGIN` in `host`, missing `HOST_HEADER`/`DEPLOYMENT_HOSTS`); `HOST_HEADER` trusted only behind the origin secret |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Host-header injection to reach another tenant | Spoofing | header written by the CloudFront Function, ALB origin secret; the host is used only after `project_for_host` resolves it |
| Cross-tenant data via module state | Information disclosure | no module-level project; keyed memos with interleave tests; the guard |
| Naming a project the caller cannot reach (central host) | Elevation of privilege | resolution-level grant check, 404; layout admission and RLS second |
| Unknown-host flood growing the memo / hammering the DB | Denial of service | bounded memo, negative TTL, one in-flight read per host |
| Project existence oracle | Information disclosure | 404 for unknown host and for an unreachable named project alike |
| Stale archived host still served | Tampering (policy) | positive TTL bound (60 s ★) |
| OIDC `redirect_uri` bound to the wrong origin | Spoofing | `url.origin` per request; the provider registration (exact URIs) is Phase 272's |

## Sources

### Primary (HIGH confidence)
- This repository at `d1eb21bdf`: every file:line cited above (read or grepped in this session).
- `node_modules/@sveltejs/adapter-node/src/handler.js` (6.0.5): `ORIGIN`, `HOST_HEADER`, `PROTOCOL_HEADER` handling, `https` default.
- `node_modules/@sveltejs/kit/src/runtime/server/respond.js` (3.4.0): route and params set before `hooks.handle`.
- `node_modules/vite/dist/node/index.d.ts` (8.3.8): `server.allowedHosts` defaults.
- `.planning/workstreams/multi-tenant/{REQUIREMENTS,ROADMAP,STATE}.md`, `.planning/research/multi-tenant/AUDIT.md` §§ 2, 3.4, 5, 12, 13; `262-VERIFICATION.md`; `264-VERIFICATION.md`, `264-HUMAN-UAT.md` § Note for Phase 265; `266-02/05-SUMMARY.md`; `267-RESEARCH.md`, `267-OPERATOR-ROUND.md`.

### Secondary / Tertiary
- svelte.dev adapter-node documentation could not be fetched (the host is outside this session's allowed network); the claims rest on the installed source instead. Allow `svelte.dev` in the session's network settings to cross-check.

## Metadata

**Confidence breakdown:**
- Inventory and current mechanics: HIGH — read in the tree.
- Origin/adapter-node behaviour: HIGH — read in the installed source.
- Resolution and adapter-plumbing design: HIGH — follows the tree's own patterns.
- RES-06 route shape and central-host auth flows: MEDIUM — design choices (A2, A3), spike recommended.
- Pitfalls: HIGH for 2–8 and 11–12 (seen in code); MEDIUM for 1 and 9.

**Research date:** 2026-12-15
**Valid until:** 2027-01-14, or the next rebase of this branch (re-check `hooks.server.ts`, `dataProvider.ts` and the route tree).
