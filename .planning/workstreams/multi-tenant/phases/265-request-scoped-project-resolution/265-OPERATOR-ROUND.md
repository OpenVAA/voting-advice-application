# Phase 265: operator round

**Phase:** 265 Request-Scoped Project Resolution (workstream `multi-tenant`, v2.22)
**Written:** 2026-12-15, with the plans
**How to answer:** tick one box per item. The ★ box is the research's recommendation, and **every plan is written at the ★**. Leave an item as it is to accept the ★. Each item names the plan and task that change if another box is ticked, so a different answer is a located edit, not a re-plan, unless the item says otherwise.

Plan 265-01's first task reads this file. It stops and hands back only when a non-★ box is ticked whose change is marked **stop** below (a change the plans do not already cover). For every other non-★ box, the executor of the named task applies the named change and records it in its SUMMARY.

Research references are to `265-RESEARCH.md` (Open Questions 1–8, Assumptions A1–A8). Plans: 01 resolution config and start-up rules; 02 host lookup, host memo and host route table; 03 infrastructure derivation and deployment docs; 04 the resolution handle in `hooks.server.ts`; 05 the adapter source contract, the root data and the nested loads; 06 the browser and server call sites, the default-locale handle and the required arms; 07 project-keyed server state and the environment fallback removed; 08 the `PUBLIC_PROJECT_ID` guard; 09 the Admin App route carries the project; 10 the named project on the central host and projectless central pages; 11 the orchestrator's full run.

---

## Open questions

### Q1. How does a central-host request name the Admin App's project? (research Open Question 1, RES-06)

- [x] ★ **An optional route segment** `/admin/[[project=uuid]]/…` over the protected group and `/api/admin/[[project=uuid]]/jobs/…`. `single`-mode and E2E URLs stay `/admin/questions` (param absent); the central host uses `/admin/<uuid>/questions`. `project` joins `ROUTE_PARAMS`, so every `buildRoute`-built link carries it; `<form action="?/name">` keeps the path; loads that read `params.project` rerun on a switch (plan 265-09; the grant check is plan 265-10).
- [ ] **A `reroute` hook strips `/admin/<uuid>`.**
  - Change: `src/hooks.ts` is Phase 268's file (strategy registration), and every link builder would re-insert the segment by hand. Plan 265-09 is rewritten. **stop**.
- [ ] **A `?project=` query value.**
  - Change: the 17 admin forms whose `action="?/…"` drops the query string must be rewritten, and every link needs a persistent search param; plan 265-09 is rewritten. **stop**.

### Q2. The host memo's windows (research Open Question 2, Assumption A6)

- [x] ★ 60 s positive (stale-while-revalidate), 10 s negative, at most 1024 hosts (oldest evicted), a 2 s bound on a host's first read, `503` when a host's first read fails or exceeds the bound, the last good value kept on a failed refresh. An archived or unverified host stops serving within 60 s (plan 265-02 Task 2).
- [ ] **0 s positive** for archival-sensitive deployments (one `project_for_host` call per request).
  - Change: plan 265-02 Task 2 sets the default `positiveMaxAgeMs` to `0` and flips its stale-while-revalidate cases to "re-read before answering"; the deployment guide sentence of plan 265-03 Task 2 changes.

### Q3. `PROTOCOL_HEADER` in `host` mode (research Open Question 3)

- [x] ★ **Left unset.** adapter-node then uses `https`, which every request is (CloudFront `redirect-to-https`, `https-only` to the origin). No protocol header is trusted. Documented as "set only if a deployment terminates HTTP" (plans 265-01 Task 3 docs, 265-03 Task 2 docs).
- [ ] **`PROTOCOL_HEADER=x-forwarded-proto`.**
  - Change: plan 265-03 Task 1 derives it beside `HOST_HEADER` and asserts it in the tftest; plan 265-01 Task 2 declares it in `src/env.ts` and its start-up rule requires it in `host` mode.

### Q4. What does a projectless `/admin` on the central host do? (research Open Question 4, "one default way")

- [x] ★ A signed-in caller who reaches a protected Admin App route with no project named is redirected to the Admin App home of the first project `get_user_projects()` lists in which they hold an admin role (ordered by name, then id); none → the protected server layout answers `admitted: false` before building any writer, and the protected universal load's existing not-authorized flow runs (sign-out through a session-only writer with `projectId: null`, the login page with `userNotAuthorized`). A caller whose project list could not be read is treated as having none and is signed out the same way; they sign in again (stated in the "Admin App on the central host" paragraph plan 265-10 Task 2 writes). No new UI, no new string. The downstream switcher replaces it (SEAM-02, Phase 271). (Plans 265-05 Task 2 for the refusal sign-out, 265-10 Task 1.)
- [ ] **404 until a project is named.**
  - Change: plan 265-10 Task 1 drops the landing redirect, the `listCallerProjects` selector, `readUserProjects` and their tests; the handle answers 404 instead.

### Q5. Where do the mode and the deployment hosts come from? (research Open Question 5, research flag "PUBLIC_PROJECT_ID optional in host mode")

- [x] ★ **Environment.** `PROJECT_RESOLUTION` (`single` | `host`; unset = `single`) and `DEPLOYMENT_HOSTS` (comma-separated hosts, required in `host` mode), private, read only by `#lib/server/project/resolution.ts`, declared in `src/env.ts`, `.env.example` and the environment reference (plan 265-01). `PUBLIC_PROJECT_ID` is optional and unread in `host` mode. In the frontend-service module all three of `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER` are derived from `tenant_zone`, and `ORIGIN` and `PUBLIC_PROJECT_ID` are omitted from the task when it is set (plan 265-03). Phase 270 uses the same name `PROJECT_RESOLUTION` for the Edge Functions.
- [ ] **The deployment hosts from `private.deployment_settings`** through a definer RPC.
  - Change: a new SQL function and migration, a second memo. **stop**.
- [ ] **`PUBLIC_PROJECT_ID` required in both modes.**
  - Change: plan 265-01 Task 2's `projectResolutionStartupProblems` reports it in `host` mode too; plan 265-03 Task 1 keeps it in the task's `missing_values` when `tenant_zone` is set. It stays unread in `host` mode.

### Q6. Admin mailed links and invitation claims in `host` mode (research Open Question 6)

- [x] ★ `/auth/confirm` is class `any` and safe on a projectless request: no grant read (the cancel route is the Admin App home), no invitation claim. The design of admin links on the central host (the project named in the landing path, the claim made there) goes to Phase 270 (EDGE-01/02) as a hand-over in plan 265-11's STATE entry. No 265 criterion depends on it (plan 265-10 Task 2).
- [ ] **Claim on the central host now**, for the project named in `next`.
  - Change: a new parse of `next`, a grant-checked claim and its tests in plan 265-10; crosses Phase 270's mail-link design. **stop**.

### Q7. The boot-time default-locale check in `host` mode (research Open Question 7)

- [x] ★ `single`: unchanged, for the pinned project. `host`: skipped (no single project); the per-request memo already refuses a disagreeing column and logs it, and Phase 268 replaces the rule (plan 265-06 Task 3).
- [ ] **Check every verified project at boot** in `host` mode.
  - Change: a new anon-readable list of served projects (SQL) and a boot loop. **stop**.

### Q8. Targeted E2E for the plans that touch every request (research Open Question 8, Pitfall 12)

- [x] ★ Plans 265-04, 265-05, 265-06, 265-07, 265-09 and 265-10 each make their targeted run as `--project perm-closed-project`, whose setup depends on every leaf, so the run is the whole suite (about 1125 tests, about 60 minutes here); plans 265-06 (the analytics memo's reader) and 265-07 (the stamp and relay) also run `analytics-consent-free` under its own environment. Plans 265-01 and 265-02 make a `voter-journey` smoke run; plans 265-03 and 265-08 change no file the application serves and make no run. The final plan's full run is still made, per the ruling.
- [ ] **Named projects only** (the narrower lists in research § Targeted E2E projects).
  - Change: the `<verification>` of plans 265-04 to 265-07, 265-09 and 265-10 lists the named projects instead; a red outside them would surface only at plan 265-11.

---

## Assumptions that are operator choices

### A1. The 404 for an unknown host is a bare response

- [x] ★ `new Response(null, { status: 404 })`, returned before any session, cookie or project work, with no page rendered (rendering would build adapters with no project). The same bare 404 answers a route class served on the wrong host class. No new user-facing string (plan 265-04 Task 1).
- [ ] **The app's error page.**
  - Change: the error page must render with no project (the projectless root load of plan 265-05 Task 1 serves it), and the handle throws `error(404)` after `supabaseHandle` instead; Pitfall 7 (session work on unknown hosts) is then accepted. **stop** (the handle's placement changes).

### A2. A project the caller cannot reach answers 404, not 403

- [x] ★ On the central host, a named project for which the caller holds no admin grant answers 404, so a caller cannot learn which project ids exist (plan 265-10 Task 1).
- [ ] **403.**
  - Change: plan 265-10 Task 1, the refusal status and two unit expectations.

### A3. The central host's label

- [x] ★ The frontend-service module takes `central_host_label` (default `admin`, already a reserved label in the database's subdomain check) and derives `DEPLOYMENT_HOSTS` as `<label>.<tenant_zone>`. The deployment's own `domain` is not a deployment host: in `host` mode it resolves like any other host through `project_domains` (plan 265-03 Task 1).
- [ ] **The deployment's `domain` is also a deployment host.**
  - Change: plan 265-03 Task 1 derives `DEPLOYMENT_HOSTS` as `<label>.<tenant_zone>,<domain>`, one tftest assertion.

### A4. The health endpoint is served on every host

- [x] ★ `/api/health` is class `hostless`: served on any host, with no lookup and no project, because the load balancer's health check reaches the task with the task's address as its host. Without this, `host` mode would deregister every task (plans 265-02 Task 3, 265-04 Task 1).
- [ ] **Served on deployment hosts only.**
  - Change: the load balancer's health check must send a deployment host's name (`infra/modules/frontend-service/origin.tf`). **stop**.

### A5. A single-mode request naming another project

- [x] ★ In `single` mode a URL whose `project` param names a project other than the pinned one answers 404; one naming the pinned project is served as if unnamed (plan 265-10 Task 1).
- [ ] **The param is ignored in `single` mode.**
  - Change: plan 265-10 Task 1 drops the single-mode branch and its two unit cases.

### A6. The guard is a token-scan script

- [x] ★ `scripts/assert-project-id-reads.mjs` in the repository's `assert:*` form, comment-masked, string literals included, run by `lint:check` (plan 265-08).
- [ ] **An ESLint rule.**
  - Change: plan 265-08 is rewritten against the three flat-config blocks the restricted-syntax arrays are replaced in. **stop**.

---

## Choices the plans make that the research left to the planner

### P1. The plan split

- [x] ★ The research's plan 02 (adapters) is split into 265-04 (the handle), 265-05 (the adapter source contract, the root data and the nested loads) and 265-06 (the browser and server call sites, the default-locale handle, `init` per mode and the arms made required), so that no plan carries more than two code tasks of its size; its plan 03 (server call sites) becomes 265-07; its plan 05 (`host` mode and RES-06) is split into 265-09 (route move) and 265-10 (grant check and projectless pages). Plans run one at a time in plan order on the main checkout.
- [ ] Fewer, larger plans.
  - Change: re-plan. **stop**.

### P2. The default-locale handle takes `createReader(event)`

- [x] ★ `createProjectDefaultLocaleHandle(source, createReader: (event: RequestEvent) => ProjectDefaultLocaleReader)`, whose default reads `event.locals.projectId`, the signature Phase 268's research names as its seam. On a request with no project the handle applies the static fallback locale with no read (plan 265-06 Task 3).
- [ ] `createReader(projectId)`.
  - Change: plan 265-06 Task 3's signature; Phase 268 then changes it again.

### P3. The projectless root load returns an empty payload

- [x] ★ When the root server load answers `projectId: null` (a deployment host request that names no project), the root universal load builds no adapter and returns `projectless: true` with empty settings, customization, election and constituency data; the root layout's validity check admits empty data when `projectless`. In `single` mode and on tenant hosts this branch never runs (plan 265-05 Task 1).
- [ ] The projectless pages get their own layout group.
  - Change: a route-tree move of `admin/login`, `admin/forgot-password`, `admin/email-sent`, `admin/password-reset` and `auth/confirm`. **stop**.

### P4. A projectless page keeps a session-only browser writer

- [x] ★ The central host's projectless pages (the Admin App's login, forgot-password, email-sent and password-reset pages) mount the Admin and auth contexts, which subscribe to sign-out, log out and set a password: none of these reads a project. `prepareDataWriter()` therefore builds its writer with `projectId: page.data.projectId ?? null`, and from plan 265-07 a `null` project builds an adapter whose project-scoped methods throw `No project for this page` before any request. Admin password recovery on the central host (the `account-access` call names a project) is refused before any request, and the forgot-password page opens its "email sent" page as it does for every address, sending no mail, until Phase 270 designs the central host's mailed links (EDGE-01/02). The same session-only form (`projectId: null` on the `client` arm) is the Admin App protected layout's refusal writer, which signs out a caller the central host admits to no project; the projectless root payload forwards `supabaseClient` for it. `prepareAdminWriter`, the feedback writer and `readAnswersLocked` require a project and throw when it is absent (plans 265-05 Tasks 1 and 2, 265-06 Task 1, 265-07 Task 1).
- [ ] Every browser writer requires a project, and the projectless pages build none.
  - Change: `AdminContext`'s sign-out subscription and `AuthContext`'s logout and set-password move behind a project check, so a central-host sign-out from those pages does nothing; the Admin context is split. **stop**.

### P5. The landing redirect's target is a literal path

- [x] ★ The named-project handle runs before the Paraglide and default-locale handles, so it has no request locale. Its landing target is the request's own pathname up to its first `admin` segment followed by `/admin/<project>`, where that part is kept only when it is empty or exactly one supported locale segment (`/admin/questions` → `/admin/<A>`, `/fi/admin` → `/fi/admin/<A>`); anything else, `//evil.example/admin` or `/x/admin` included, gives `/admin/<A>`, answered 303 and asserted literally; it is not built from `AdminAppHome` or `buildRoute`. `AdminAppHome` is the protected root's id, so it builds `/admin/<project>` on a named page and `/admin` on an unnamed one (plans 265-09 Task 1, 265-10 Task 1).
- [ ] The handle moves after the Paraglide handle and builds the target with `buildRoute` in the request's locale.
  - Change: the sequence of plan 265-10 Task 1 and the landing cases; the default-locale handle then runs before the named project is known, so Phase 268's locale subset cannot follow it. **stop**.

---

## Informational (no choice)

- **No migration, no pgTAP change.** `project_for_host` (Phase 262) is consumed as it is.
- **No new E2E spec; expected delta 0.** Host-mode E2E, the preflight in `host` mode and `*.localhost` wiring are Phase 273's (RES-05). Plan 265-11 judges the full run against `tests/e2e-runs/restack-mt-full` (1125/1125) with `restack-mt-full-consent-free` 7/7.
- **`CLAUDE.md` § Project scoping** still reads "throws when the Supabase adapter is constructed". After the phase the same refusal comes from the resolution handle (naming `PUBLIC_PROJECT_ID` and the remedy, as before). No plan edits `CLAUDE.md`; the operator may reword the sentence.
- **Usage events on the central host are not counted.** `/api/usage` is a `tenant` route, so a central-host Admin App page's tracking post is answered 404; the tracking client posts fire-and-forget and reports no client error for it (pinned by a unit case in plan 265-10 Task 2). Usage analytics of the central host belong to the phase that designs them.
- **The guard's build-time residuals:** `apps/frontend/vite.projectIdEnv.ts` copies `PUBLIC_PROJECT_ID` from the root `.env` into the Vite process environment, and `apps/frontend/kit.config.js` names it in a comment; both are outside `apps/frontend/src` and outside the guard's scope by design, named in its header (plan 265-08).
- **Accepted residue:** the client-error token bucket and the analytics queue are deployment-wide by design (a flood from one project can throttle another's error reports); both carry no project data. Documented in the deployment guide by plan 265-03.
- **Phase 268 seams:** plan 265-04 places the resolution handle second in the sequence (before `basePrefixRedirectHandle`) and moves the `%lang%`/`%projectId%` substitution into one named function of the locals; plan 265-06 gives the default-locale handle `createReader(event)`; plan 265-05 adds `projectId` to the root layout data beside `defaultLocale`; plan 265-10 places the named-project handle before the default-locale handle (268 research A7).
