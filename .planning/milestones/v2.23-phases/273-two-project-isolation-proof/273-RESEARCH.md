# Phase 273: Two-Project Isolation Proof — Research

**Researched:** 2026-12-21 on `4792e2b0c` (`feat/multi-tenant-foundations`; Phase 272 verified human_needed 6/6)
**Domain:** The E2E preflight in `host` mode; a two-project, concurrent-request E2E spec over one frontend process (data, settings, translation overrides, default locale, locale subset, Admin App gates, support tickets); planted leaks that turn it red
**Confidence:** HIGH for the tree. Every finding was read from it, with file and line. MEDIUM for how reliably a race plant goes red (A2) and for the cost of each run (A5). Both are settled by the first task that depends on them.
**Mode:** subagent research for `/gsd:plan-phase`. No stack, no E2E and no commit; only this file was written. Two read-only checks were made:
- `cd tests && npx playwright test --list --grep-invert @probe` lists **1199 tests in 167 files**.
- `PLAYWRIGHT_FRONTEND_HOST_MODE=1 … --list --project scratch-central-bank-id` lists 9.
- One unit run in `tests/` (vitest over `preflight`, `servedLocales`, `localhostResolution`, `e2eRunFrontendHostMode`): 4 files, 31 tests, green. This is the baseline.

<user_constraints>
## User Constraints

There is no `273-CONTEXT.md` yet. The constraints below are the standing ones, quoted or copied from their sources. The ★ answers in § Decision options and § STOP items are discretion until an operator round confirms them.

### Locked by the roadmap and the requirements
- **RES-05** (REQUIREMENTS.md:69-71), verbatim: "The E2E preflight holds in both modes. — A two-project spec in `host` mode, under concurrent requests, proves that data, settings, translation overrides, the default locale, the locale subset and the admin gates never cross between the projects. — The spec is seen failing against a planted leak."
- **ROADMAP § Phase 273** (ROADMAP.md:377-385):
  - **SC1:** the preflight holds in both modes. In `host` mode it proves the host resolves to the seeded project, and it aborts naming both ids when it does not.
  - **SC2:** a two-project `host`-mode spec under concurrent requests shows that data, settings, translation overrides, the default locale, the locale subset and the admin gates never cross. A support ticket filed in one project is invisible in the other's queue and notifies only its own admins (Phase 270.1).
  - **SC3:** the spec is seen failing against a planted leak (for example an unkeyed module cache) and green without it. "The phase closes on a green full E2E run in `single` mode with the two-project spec green."
- **Standing rules** (ROADMAP.md:26-35):
  - The cardinal E2E rule: red or did-not-run blocks, void is not evidence, no known-flaky exemption.
  - `single` mode unchanged and the default.
  - **"A guard, test or check this milestone adds counts once it has been seen failing … the two-project leak spec (RES-05)"**.
  - At most one migration per phase, and none is needed here (F12).
  - Comment hygiene; the Svelte 5 context rule; WCAG 2.1 AA on new surfaces (none here).
  - Prerequisite XC-56 (request-scoped i18n state) must be in the branch history. It is: `5be3ce6cf` "the default locale and translation overrides are per request and per project" is in `git log` of HEAD.
- **Wave note** (ROADMAP.md:80): "272 and 273 both touch E2E harness configuration for `host` mode; 273 owns the preflight."

### The operator's E2E policy of 2026-12-18 (supersedes SC3's closing full run)
- The full suite runs only at milestone completion (Phase 274). New features' browser tests are **scratch specs** in `tests/tests/specs/_scratch/`: opt-in projects, no inventory row, no `E2E-EXPECTED.json` entry. They join the canonical suite at 274, and each is seen red, then green.
- Phases close on scoped runs (`271-CONTEXT.md` § Revision 2; applied by 271 and 272).
- The default `--list --grep-invert @probe` must stay **1199**.
- Phase 272's dated-note treatment of its own closing full run (ROADMAP.md:356, "(2026-12-21) The full E2E run moved to Phase 274 …") is the model for SC3. See S1.

### Operator directives for this research
- Research only: no stack, `yarn db:*`, dev server or E2E. No commit. No code change.
- The planted leak is planted **only in a test run**. No product code path toggled by an environment variable in production. No test hooks of dubious nature (CLAUDE.md § Comment Hygiene and the code-review checklist).
- Cloud box: 4 CPUs, `E2E_SLOW_HOST=1` (3 workers, 180 s per test; PR #909 is in this branch, `playwright.config.ts:1447`).

### Hand-overs into 273 (STATE.md)
- **From 272:**
  - The host-mode harness: `PLAYWRIGHT_FRONTEND_HOST_MODE`, run-local `tenant_zone='localhost'`, `test_project_subdomain_set`, `localhostResolution.ts`, `centralOriginFromEnv`, and the two scratch projects.
  - The central Admin App link opens end to end (272-10's projectless `constituencyData` fix).
  - 273 "adds the host-mode preflight assertions and the two-project spec" (272-16 § Hand-overs).
- **From 271:** "a two-project host-mode check of `projectChoices` (each project's admin sees only their own projects) belongs in its spec" (271-12-SUMMARY:86). Also: deep links on the central host keep sub-paths.
- **From 270.1:** with `PLAYWRIGHT_EDGE_HOST_MODE`, a ticket filed on each of two projects' hosts lands in its own project and notifies only that project's opted-in admins, with links on `ADMIN_ORIGIN` (270.1-14-SUMMARY:160).
- **From 268:** the locale memo is keyed by `locals.projectId`, so a two-host E2E can assert two projects' defaults at `/` (268-13-SUMMARY:155).
- **From 265:** "`host` mode is proven by unit tests and the live `project_for_host` test only" (265-11-SUMMARY:67). 273 is its first multi-project browser proof.

### Deferred / out of scope
- Production (`adapter-node`) multi-project load: 272's k6 multi-project scenario covers it, and the operator's hosted run is pending.
- The per-project analytics switch: proven at unit level by 263/267 (`projectAnalytics.ts` memo). It has no SSR observable (the root load publishes the deployment-wide projection, `routes/+layout.server.ts:55`). See Q6.
- Custom domains per project (Future Requirements).
- Any multi-project UI (milestone boundary, ROADMAP.md:23).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| RES-05 | The preflight holds in both modes; a two-project host-mode spec under concurrent requests shows that nothing crosses; seen failing on a planted leak | F1–F4 (preflight), F5–F11 (what crosses and how to observe it), F13 (module-state inventory, the plant candidates), D1–D7, P1–P16, § Test strategy |
</phase_requirements>

## Summary

**The preflight cannot tell a `host`-mode server from a `single`-mode one today.**
- In a host-mode run the wrapper still exports `PUBLIC_PROJECT_ID=<suite project>` to the dev server (`tests/scripts/e2e-run.sh:1709`, which 272-05 recorded as harmless).
- The preflight's `baseURL` is `http://e2e.localhost:5173` (`runOrigin.ts:9`). Global setup only checks that `data-project-id` on that page equals the suite project (`global-setup.ts:33-69`).
- A dev server started in `single` mode by mistake serves the pinned suite project on every `*.localhost` host, so it passes. This was **measured**: 272-06's planted single-mode spawn (`tests/e2e-runs/272-06-host-mode-red`) ran with "Preflight 0 failures / 1 success". Only the scratch spec's test (0) caught it.

SC1 therefore needs a **host-mode branch** of the served-project gate. It makes three checks:
1. The database's `project_for_host(<baseURL host>)` equals the suite project.
2. The served `data-project-id` on that host equals it.
3. A host that no project holds answers 404 with no `data-project-id`, and the central host's `/` answers 404. This is what proves the project comes from the host rather than from a pin.

Each failure names both ids (observed and expected) and the database's answer. The single-mode branch can stay byte-for-byte as it is: the branch is taken only under `E2E_FRONTEND_HOST_MODE`, which the wrapper sets only under its flag and unsets otherwise (272-05). Each abort path is proven red twice:
- by unit cases over a pure, injectable function (the `assertServedApp`/`preflight.ts` pattern);
- by three wrapper runs, each with a temporary planted edit to `e2e-run.sh` (single-mode spawn, suite host mapped to another project, suite host unmapped). Each is expected to end at exit 6 before any spec body.

**What can leak across projects in one process is now small and enumerable (F13).** Every server memo is keyed:
- `hostProjects` by normalised host (`hostProjectMemo.ts:65`);
- `projectLocales` by project id (`projectLocales.ts:71`);
- `projectAnalytics` by project id (`projectAnalytics.ts:82`).

The project-dependent i18n state (default locale, offered locales, translation overrides) lives in a per-request `AsyncLocalStorage` scope (`requestScope.ts:8`, `scope.ts:25-46`). Settings, customization (overrides) and election data are read on every request by the root universal load (`routes/+layout.ts:22-66`), with no cache. The Admin App admission reads grants per request (`namedProjectHandle.ts:71-78`). The remaining module state is deployment-wide configuration, log de-duplication, a shared rate-limit bucket (by design, `clientErrors/runtime.ts:4`), or browser-only.

So the spec proves a negative over a small surface, and its teeth come from plants that reintroduce each leak class:
- **P1**, an unkeyed module cache of the root load's project reads (the roadmap's own example);
- **P2**, the locale memo keyed by a constant;
- **P3**, one i18n scope object shared by concurrent requests, which crosses **only** under concurrency;
- **P4**, Admin App admission cached per user rather than per (user, project);
- **P5**, the root server load's `projectId` taken from an unkeyed module cache, which files a ticket into the wrong project.

A plant on the host memo is caught by the new preflight before any spec runs (P8). That is a good result, but it makes that plant useless as a spec plant.

**Recommended realisation:**
- One scratch spec `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts`, project `scratch-two-project-isolation`, run under **both** `PLAYWRIGHT_FRONTEND_HOST_MODE=1` and `PLAYWRIGHT_EDGE_HOST_MODE=1`. It has no dependency, one worker, and two projects of its own with fixed ids on `e2e-273-a.localhost` and `e2e-273-b.localhost`, created and removed by its hooks.
- "Concurrent" means bursts inside one test. Node `fetch` (`Promise.all` over both hosts, many requests each, through 272's `localhostResolution` dispatcher, which is installed in workers) checks server-rendered HTML. Two browser contexts navigate in parallel (`Promise.all` of `page.goto`) for the hydrated view.
- Plants are kept as patch files in the phase directory. They are applied before one wrapper run and reverted after it, with `git diff --quiet -- apps/frontend/src` asserted, so no product code carries a switch.

**Primary recommendation:**
1. A host-mode-only preflight branch (three checks, each abort seen red in a unit case and in a planted wrapper run).
2. One scratch spec under both host flags, with concurrent bursts.
3. Five patch-file plants, each turning its target tests red in one run.
4. Close on scoped runs: the new project, both 272 host-mode scratch projects (the host-mode preflight branch changed), and one single-mode project (global setup is on every run's path).
5. SC3's full run moves to 274 by a dated note (S1).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host → project resolution | Frontend server (`projectResolutionHandle`, `hostProjects` memo) | Database (`project_for_host`) | The handle stamps `locals.projectId` before any data work |
| Project-dependent i18n state | Frontend server (per-request `AsyncLocalStorage` scope; `projectLocales` memo) | Database (`projects.default_locale/locales`) | One process, many projects: the state belongs to the request |
| Settings, overrides, election data | Frontend universal load (`routes/+layout.ts`), per request | Database (RLS, project-scoped RPCs) | No server cache today; a cache here is the classic leak |
| Admin App admission on the central host | Frontend server (`namedProjectHandle`, then the protected layout) | Database (`user_can`, RLS) | Defence in depth: handle → layout → RLS |
| Ticket filing, queue, notification | Browser (`SupportForm` with the page's project) → Database (`file_support_ticket`, trigger) → Edge (`support-notify`) | Mailpit (test) | The frontend's only part is the page's `projectId` |
| The preflight | E2E harness (Playwright global setup, runner process) | Wrapper (`e2e-run.sh` step 5a mapping) | Runs before any spec; no flag skips it |
| Planted leaks | Plan tasks (patch apply/revert around one wrapper run) | — | Never in product code |

## Findings

### F1. The preflight today
- `tests/global-setup.ts:70-100`, in order:
  1. `assertServedApp({ baseURL, repoRoot, deadlineMs })`, the `/@fs` checkout proof (`tests/tests/support/preflight.ts:299`);
  2. `assertServedProject({ baseURL, expectedProjectId: resolveE2eProjectId() })`, a module-local function in `global-setup.ts:33-69` with no unit test;
  3. `ensureProject()`, `setProjectLocales(null,'en')` and `awaitServedLocales` on `baseURL`.
- `baseURL` is read from `config.projects[0].use.baseURL` (`:74`), which is `runOriginFromEnv()`: `http://e2e.localhost:<port>` under `E2E_FRONTEND_HOST_MODE`, otherwise `http://localhost:<port>` (`tests/tests/utils/runOrigin.ts:9-11`).
- The failure text reuses `FAILURE_HEADLINE` ('E2E PREFLIGHT FAILED', `preflight.ts:82`). The wrapper greps it and exits **6** on any count (`e2e-run.sh:1839-1852`). A drift guard binds the literals (`:858-866`).
- The served project's message has three reasons: absent attribute, placeholder, or a different id. Its remedies name `PUBLIC_PROJECT_ID` (`global-setup.ts:59-67`). In host mode that remedy is wrong: the host mapping is what decides.
- `describeServedProject`/`extractServedProjectId` (`tests/tests/support/servedProject.ts`) read `<body data-project-id>` (`apps/frontend/src/app.html:9`, filled by `renderHtmlRoot`, `hooks.server.ts:130-145`, from `locals.projectId ?? ''`).
- Node-side `*.localhost`: `installLocalhostResolution()` runs at config load in the runner and in every worker when either host flag is set (`playwright.config.ts:1316`). 272-06 confirmed that the preflight's `fetch` reaches `e2e.localhost` (A4 true) [VERIFIED: 272-06-SUMMARY].

### F2. Why today's check passes a single-mode server in a host-mode run
- The wrapper's dev-server spawn exports `PUBLIC_PROJECT_ID="$E2E_PROJECT_ID_RESOLVED"` in **both** modes (`e2e-run.sh:1709`), and adds `PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost` under the flag (`:1718-1722`).
- Vite admits every `*.localhost` host (272-RESEARCH F4). A single-mode server answers `e2e.localhost/` with the pinned suite project, so `assertServedProject` passes.
- **Measured:** 272-06's red run planted `PROJECT_RESOLUTION=single` at `e2e-run.sh:1720`. Its record reads "Preflight 0 failures / 1 success" and only the spec's test (0) failed (`272-06-SUMMARY.md` § E2E). That run is the existing "before" evidence for SC1's gap [VERIFIED: summary read].

### F3. What proves resolution by host
- `projectResolutionHandle` (`apps/frontend/src/lib/server/project/projectResolutionHandle.ts:47-84`) works as follows in host mode:
  - a host in `DEPLOYMENT_HOSTS` serves only `central`/`any` routes with no project, and a voter route there is a bare 404 (`refuse(404)`, no body);
  - any other host is looked up in `hostProjects`, and `null` gives a bare 404, `'unavailable'` gives 503;
  - in single mode every host serves the pinned project.
- So two observations tell the modes apart with no product change:
  - (i) `http://admin.localhost:<port>/` answers 404 (deployment host);
  - (ii) `http://<fresh label>.localhost:<port>/` answers 404 with no `data-project-id`.
  
  In single mode both answer 200 with the pinned id. 272-06 test (0) already asserts (i) and the bare-`localhost` 404 in a spec. 273 moves the decisive part into the preflight.
- `project_for_host(p_host)` is SECURITY DEFINER and executable by `anon` (`schema/306-project-domains.sql:283-305`). The preflight can read the database's answer with the publishable key, with no service role, and name it beside the served id.
- The wrapper already checks `project_for_host('e2e.localhost') = suite project` and fails with exit 3 otherwise (`e2e-run.sh:1680-1684`). That covers wrapper runs only. A `yarn test:e2e` against an operator's own host-mode server has only the preflight, which is the reason SC1 sits in global setup.

### F4. Can the host-mode assertions leave single mode unchanged?
- Yes. Branch on `process.env.E2E_FRONTEND_HOST_MODE` (the same predicate `runOrigin.ts:28` uses). The wrapper sets it only under `PLAYWRIGHT_FRONTEND_HOST_MODE` and **unsets** it in every other run (272-05 deviation 3), and the config never sets it.
- The existing single-mode call order and text are kept byte-for-byte when the branch is not taken. A refactor that moves `assertServedProject` into `tests/tests/support/servedProject.ts` for unit testing is a behaviour-neutral move: same strings, same order. It still makes global setup a changed file on every run's path, hence one single-mode scoped run at close (D6).
- **Which existing projects the preflight change forces into the close's scoped runs:**
  - (a) **one single-mode project**, any project, because global setup runs for every run. ★ `invitation-contract` (18 tests, API-only, `data-setup-base` only; 272-close measured it green). Alternatives: `bank-auth` (16) or `contestant-password-recovery` (8).
  - (b) **`scratch-central-bank-id`** (9) and (c) **`scratch-central-recovery`** (6, with both flags), the two host-mode projects whose runs now take the new branch.
  - (d) the new project.
  - `edge-host-mode` (frontend single, edge host) takes the single branch. It is optional, and cheap (6) if the planner wants the edge-flag posture covered.
  - No canonical project's spec changes, so the canonical delta is 0.

### F5. Settings, overrides and election data are read per request, uncached
- `apps/frontend/src/routes/+layout.ts:22-66`: for a request with a project it builds `createDataProvider({ …, projectId: data.projectId })`, then reads `getAppCustomization`, `clearOverrides()` and `setOverrides(lang, overrides)`, then `Promise.all` of `getAppSettings`, `getElectionData` and `getConstituencyData`. Nothing is memoised.
- The overrides are written into the **request's** i18n scope on the server (`lib/i18n/overrides.ts:27-38`, `scope.ts:42-46`).
- The admin contact is read per request too: `project_admin_contact` in parallel with the settings row, placed over `admin.email` (`supabaseDataProvider.ts:234`). It is rendered by `Feedback.svelte:246-260`, `SendFallback.svelte:24` and `SupportForm.svelte:92`.
- The analytics projection in the root data is deployment-wide (`routes/+layout.server.ts:40,55`). The per-project switch acts only in the relay through `projectAnalytics` (Q6).

### F6. The default locale and the offered locales
- The handle `createProjectLocalesHandle` (`lib/server/i18n/projectLocales.ts:213-222`) resolves `{defaultLocale, locales}` from the memo for the request's own reader. It puts them on `event.locals` and runs the rest of the request inside `runInI18nScope({defaultLocale, locales, overrides: {}})`.
- The memo `createProjectLocalesSource` holds `entries: Map<projectId, ProjectEntry>` (`:71`) with a 10 s window, a 2 s first-read bound and `forget(projectId)` after an app write (`setProjectLocales.ts`). A write made by the test's service client does **not** call `forget`, so the server serves the old value for up to one window plus one request (P5).
- Observables on the HTML root: `<html lang data-default-locale data-locales>` (`app.html:2`, `renderHtmlRoot`). They are read by `readServedLocales` (`tests/tests/utils/servedLocales.ts:18-23`), and `awaitServedLocales` polls for a change (`:35-60`).
- Routing (CLAUDE.md § Routing, 268): the project's default is served unprefixed. A prefix the project does not serve, either its default's or a locale it does not offer, answers **307** to the unprefixed URL (`localePrefixRedirectHandle`).

### F7. The Admin App gates in host mode
- `/admin/**` and `/api/admin/**` are `central` routes (`lib/routes/hostRoutes.ts:32-33`). A tenant host answers them 404 (F3).
- `namedProjectHandle` (`lib/server/project/namedProjectHandle.ts:59-92`) works as follows on the deployment host:
  - a named project with a session is admitted only when `readGrants(event, named)` holds an accepted shape;
  - otherwise it answers a **bare 404**, or 503 when the read failed;
  - an unnamed protected route redirects 303 to the caller's first accepted project (non-archived first, by name and id), and `landingPath` keeps sub-paths (271's hand-over).
  - The protected layout (`routes/admin/[[project=uuid]]/(protected)/+layout.server.ts`) and RLS are the second and third lines.
- `projectChoices` is read **only when a downstream registers `admin/ProjectSelection.svelte`** (`+layout.server.ts:11, 86, 110-130`). In host mode it lists every Admin App project of the caller (`servesEvery`). The upstream `instance/` has no selection, so without the downstream fixture overlay a browser check sees no choices. The wrapper refuses `PLAYWRIGHT_DOWNSTREAM_FIXTURE` together with `PLAYWRIGHT_FRONTEND_HOST_MODE` (`e2e-run.sh:845-847`) and with `PLAYWRIGHT_EDGE_HOST_MODE` (`:833-835`). See S3.

### F8. Support tickets across two projects in host mode
- Filing happens in the browser: `SupportForm.svelte:197` calls `createSupportWriter({ fetch, browser: true, projectId: project })`, which runs the `file_support_ticket` RPC as anon or as the user. `project` comes from the page data (the root load's `projectId`) or from `<body data-project-id>` (`SupportForm.svelte:4`). **The frontend server's one part in "which project a ticket lands in" is the page's `projectId`.**
- Notification: the AFTER INSERT trigger → `pg_net` → `support-notify`. It reads recipients from `support_ticket_claim_notification`, which is DB-side and service role only. It decides serving and origins through `_shared/servedProjectEnv.ts`, which in host mode calls `project_primary_host`. That function answers **any verified, non-archived primary**, subdomain hosts included (`schema/306-project-domains.sql:314-324`) [VERIFIED: read]. The mailed link is `${adminOrigin}/admin/${projectId}/support?ticket=${id}` (`functions/support-notify/notify.ts:175`), and `ADMIN_ORIGIN=http://admin.localhost:5173` under `PLAYWRIGHT_EDGE_HOST_MODE` (`e2e-run.sh:26`).
- 272-10 ran both host flags together, green (`scratch-central-recovery`). A frontend-host-mode subdomain host is therefore a primary that the edge host mode serves.
- Reusable fixtures (imports, not new helpers):
  - `tests/tests/fixtures/support/supportNotify.fixture.ts`: `fileTicket`, `noticesFor`, `expectNotifyState`, `NOTIFY_TIMEOUT`;
  - `supportQueue.fixture.ts`: `setContactOptIn`, `ticketsByMarker`, `deleteTicketsAs`, `ticketByReference`.
- **Throttle windows outlive a run.** `private.access_throttle` keys `support:<project>:<addr>` (3 per 10 min), `support-project:<project>` (30 per hour) and `support-mail:<project>` (10 per hour). `tests/scripts/fixtures/support-throttle-clear.psql` clears them for the suite project and 270.1's second project only. Red and green runs of 273 within ten minutes from the same browser address would hit the per-caller window (P9).
- DB-level isolation is already proven: pgTAP `99-support-queue.test.sql` (two projects) and 270.1-12's merged-recipient plant (single mode). 273 adds the host-mode composition: host → page project → ticket → queue → mail.

### F9. Two projects of the spec's own: the 272-07 recipe
- `createThirdProject` in `central-bank-id.scratch.spec.ts:94-134`:
  1. `new SupabaseAdminClient(url, key, id).ensureProject()`;
  2. a built-in dev-seed template through `runPipeline` + `fanOutLocales` + `new Writer({ projectId }).write(…)`;
  3. a copy of the suite project's `app_settings.settings`;
  4. `test_project_subdomain_set(id, label)` through the service role.

  Removal is a `projects` delete, which cascades. It runs at the end, in `beforeAll` and in `afterAll`. Fixed ids keep a crashed run recoverable.
- Per-project helpers exist:
  - `setProjectLocales(locales, default)` (`supabaseAdminClient.ts:1007`);
  - `forceRegisterAdmin(email, pw)`, a project-admin grant on the client's project (`:1293-1298`);
  - `accountIdOfProject`, `grantAccount`, `grantGlobal`.
- Translation overrides live in `app_settings.customization.translationOverrides[key][locale]` (shape as `candidate-mail.spec.ts:57-62`). `dynamic.appName` is the voter home's title (`routes/(voters)/+page.svelte:42`).
- The wrapper's teardown deletes every subdomain host under `localhost`. Keep the spec's projects free of custom hosts, or their primary is kept with an OV104 warning (272-05).

### F10. Concurrency in Playwright, and what actually interleaves
- Node is single-threaded. Two requests "cross" only where one yields (an `await` on I/O) between writing and reading shared state. The root load yields on the Supabase round trips (`getAppCustomization`, then the `Promise.all` of three), and the locale handle yields on a memo miss. So bursts of simultaneous requests to both hosts interleave at exactly the points a shared-state leak would show.
- Server-side bursts: Node `fetch` in the worker. `installLocalhostResolution` rewrites `<label>.localhost:<port>` to `localhost:<port>` with the original `Host`, and is installed in every worker under either host flag (`playwright.config.ts:1316`; `localhostResolution.ts`). For example, `await Promise.all([...Array(N)].flatMap(() => [get(A,'/'), get(B,'/'), get(A,'/sv'), …]))`, after which every answer is checked on its own.
- Playwright's `request` fixture uses Playwright's own HTTP client, **not** Node fetch, so it does not resolve `*.localhost` (272-06 "For the next plans"). Do not use it for tenant hosts.
- Browser bursts: `const [ctxA, ctxB] = [await browser.newContext(), await browser.newContext()]`, then `Promise.all([pageA.goto(A), pageB.goto(B)])`, repeated. Chromium resolves `*.localhost` itself (272 A2). This proves the hydrated client sees the server's values (`routes/+layout.ts:24-27` applies the locales in the browser).
- Within-test concurrency is what matters. Worker-level parallelism (two tests at once) is not scheduled deterministically, so `workers: 1`, `fullyParallel: false` like the other scratch projects, and the bursts inside the tests.

### F11. The central host and sessions
- Admin sessions are host-only cookies on `admin.localhost`. A tenant host never sees them (272-07's `expectSessionOnTenantOnly` shape).
- `test.use({ baseURL: centralOriginFromEnv() })` and the shared Admin page fixtures work on the central host (272-10 "For the next plans").
- Mailed central links must not go through `toRunOrigin` (272-10).

### F12. Schema and migrations
- No schema change is needed. Every read the preflight and the spec need is already callable: `project_for_host` (anon), `project_primary_host` (service role), the support RPCs and fixtures. No migration and no pgTAP file.
- The only `.psql` touch recommended is adding 273's two project ids to `tests/scripts/fixtures/support-throttle-clear.psql` (test fixture, not schema; P9).

### F13. Module-level state in `apps/frontend/src` that a request of one project could leave for another
Searched with `grep` for module-level `new Map/new Set/let/$state`, memo/cache identifiers and `AsyncLocalStorage`, over `lib/server`, `lib/api`, `lib/i18n`, `lib/auth`, `lib/supabase`, `lib/utils`, `routes` and `hooks.server.ts`, then read [VERIFIED: grep + read].

| # | State (file:line) | Keyed by | Holds project data? | Verdict / plant use |
|---|---|---|---|---|
| M1 | `hostProjects` → `entries: Map` (`lib/server/project/hostProjectMemo.ts:65`, instance `:132`) | normalised host | host → project id | Keyed. Unkeyed plant is **caught by the new preflight** (P8), so it is not a spec plant |
| M2 | `projectLocales` → `entries: Map` (`lib/server/i18n/projectLocales.ts:71`, instance `:225`) | `reader.projectId` (`:75`) | default + offered locales | Keyed. **Plant P2** (constant key) |
| M3 | `projectAnalytics` → `entries: Map` (`lib/server/analytics/projectAnalytics.ts:82`), `lastReported: Map` (`:172`), instance `:185` | project id | analytics switch and modes | Keyed. No SSR observable (Q6) |
| M4 | i18n request scope: `storage = new AsyncLocalStorage` (`lib/server/i18n/requestScope.ts:8`); `serverStorage` (`lib/i18n/scope.ts:25`); `moduleScope` (`:28`) | the request (ALS) | default locale, offered locales, **translation overrides** | Per request on the server; `moduleScope` is used only where no server storage is installed (browser). **Plant P3** (one scope object shared by concurrent requests) |
| M5 | `memo` (`lib/server/project/resolution.ts:68`) | — | deployment config (mode, `DEPLOYMENT_HOSTS`) | Deployment-wide by design |
| M6 | `registered` (`lib/server/i18n/serverStrategy.ts:10`) | — | a boolean | Registers a strategy that reads the request scope |
| M7 | `limiter` token bucket (`lib/server/clientErrors/runtime.ts:20`) | nothing, by design (`:4`) | none (a count) | Shared budget: availability cross-talk, not data. Accepted, documented |
| M8 | `enqueue` / analytics queue (`lib/server/analytics/runtime.ts:36`, `queue.ts`) | events stamped with project (263) | events | Shared queue of stamped events; per-project figures from logs (OBS-01) |
| M9 | `analyticsConfig`, `analyticsProjection` (`lib/server/analytics/env.ts:10-19`) | — | deployment env | Deployment-wide |
| M10 | `inFlight` counter (`hooks.server.ts:71`) | — | a count | Shutdown drain |
| M11 | `safeGetSession` memo (`lib/supabase/safeGetSession.ts:62`) | access token, per request, dropped at `endRequest` | user verification | Per request |
| M12 | `reportedUnformattable` (`lib/i18n/overrides.ts:22`), `reportedGroupIds` (`lib/routes/selectionOrder.ts:198`) | message key / group id | log de-duplication only | Not served |
| M13 | `displayNames: Map` (`lib/admin/utils/localeNames.ts:65`) | locale | `Intl.DisplayNames` | Not project data |
| M14 | `held: Map` (`lib/contestant/nominations/forwardedOutcome.ts:38`), `browserClient` (`lib/supabase/browser.ts:6`), `signOutsRunningHere` (`supabaseDataWriter.ts:118`), `localStorageHandles` (`lib/contexts/utils/persistedState.svelte.ts:141`), `prefs` `$state` (`lib/components/video/component-stores.svelte.ts:8`) | — | browser-tab state | Browser only, or written only by user interaction (video prefs are read during SSR and never written there) |
| M15 | Admin jobs | — | — | No module store: rows of `admin_jobs`, project-scoped (`lib/server/admin/jobs/README.md`). RES-04's "job store keyed by project" now holds by construction |
| — | Root load data (`routes/+layout.ts`), root server load (`routes/+layout.server.ts`), Admin admission (`namedProjectHandle.ts`) | per request | settings, overrides, elections, `projectId`, grants | Uncached today. **Plants P1, P5 and P4** reintroduce caches here |

Nothing in M1–M15 holds one project's data under a key another project's request reads [VERIFIED]. The spec is therefore a regression proof plus the plants' teeth, not a bug hunt. Do not expect it to find a live leak.

## Decision options

### D1. The host-mode preflight's checks (reversible; ★)
- ★ In global setup, only when `E2E_FRONTEND_HOST_MODE` is set, **after** `assertServedApp` and **instead of** `assertServedProject`:
  1. **H1, the database:** `project_for_host(new URL(baseURL).hostname)` through the publishable key. If it is not the suite project: "the host `e2e.localhost` resolves in the database to `<id | no project>`; this suite seeds `<id>`".
  2. **H2, the served id:** GET `baseURL` and read `data-project-id`. If it is not the suite project: name the observed id, the expected id and H1's answer. On a 404 with no attribute: "the server serves no project on `e2e.localhost` (404)".
  3. **H3, resolution by host:** GET `http://preflight-<random 8 hex>.localhost:<port>/` and `centralOriginFromEnv() + '/'`. Each must answer 404 with no `data-project-id`. Otherwise: "the server served `<id>` on a host no project holds: it does not resolve projects by host (single mode?)", with remedies that name `PROJECT_RESOLUTION=host`/`DEPLOYMENT_HOSTS`.
- Same `FAILURE_HEADLINE`, so the wrapper's exit 6 and its drift guard are unchanged. A host-mode success line ("E2E SERVED PROJECT OK <id> (host e2e.localhost)") replaces the single-mode one in host runs.
- The logic lives in a pure, injectable function (fetch and `projectForHost` passed in) in `tests/tests/support/servedProject.ts` (or a sibling `hostModePreflight.ts`), unit-tested in `tests/tests/utils/` in the `preflight.test.ts` style. global-setup stays a thin adapter.
- Alternative: H3 only through the central host, with no random label. That is weaker: a server whose `DEPLOYMENT_HOSTS` was mis-set could still pin. Rejected.

### D2. Proving each abort path red (reversible; ★)
- ★ **Unit, red first:** for the missing module first, then one case per abort: mapped to another project, unmapped, a single-mode server (H3 200), the central host serving a page, placeholder/absent attribute. Each asserts that both ids appear in the message.
- ★ **E2E, three planted wrapper runs** (temporary edits to `tests/scripts/e2e-run.sh`, reverted with `git checkout --`, `git diff --quiet` asserted). Each is run with `--project scratch-central-bank-id` (or the new project) and expects **exit 6**, `preflight-failures ≥ 1`, no spec body run, and the message holding both ids:
  - **W1** the 272-06 plant (`export PROJECT_RESOLUTION=single …` at `:1720`), which H3 aborts. This is the gap F2 measured, now closed.
  - **W2** step 5a maps `e2e` to the default project `00000000-0000-0000-0000-000000000001`, with the wrapper's own equality check (`:1684`) commented out. H1 and H2 abort, naming `…0001` and `…00e2`.
  - **W3** step 5a skips the mapping and its check. H1 and H2 abort ("no project", 404).
- Then one green host-mode run. All four abort before Playwright's projects run, so each costs only the wrapper's setup and teardown (A5).
- Alternative: unit-only. That is cheaper, but SC1's "aborts naming both ids" would then never be seen on a real server. Not recommended.

### D3. Where the spec lives and under which flags (reversible; ★)
- ★ One scratch spec `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` with:
  - project `scratch-two-project-isolation`, collected only under `PLAYWRIGHT_FRONTEND_HOST_MODE`;
  - **requires `PLAYWRIGHT_EDGE_HOST_MODE` too** (the `scratch-central-recovery` precedent), so the support assertions run in the same project;
  - no dependency, `workers: 1`, `fullyParallel: false`, empty storage state.

  Its test (0) fails by name unless both modes are served:
  - the central `/` answers 404;
  - a project-less `account-access` call answers the host-mode signature, as in 272-10 test (0).

  Add it to the frontend-host-mode guard's message (`playwright.config.ts:1308-1310`) and to `SCRATCH_FRONTEND_HOST_MODE_PROJECTS` (`:1319`), and add a scratch README row.
- Alternative: two projects, an isolation project under the frontend flag only and a support project under both. It runs without the edge function server in host mode, but takes two commands and two close runs. Choose it only if the support tests prove slow or flaky in the shared run.

### D4. The two projects (reversible; ★)
- ★ Fixed ids `00000000-0000-0000-0000-000000273a01` and `…000000273b01`, labels `e2e-273-a` and `e2e-273-b`, under the suite's account. They are created in `beforeAll` with the 272-07 recipe and removed in `afterAll` (and at the start). Distinct by construction:
  - **data:** one dataset template, but each election's name written with the project's tag;
  - **settings:** an explicit published contact (`admin.email`) per project (`e2e-273-a-contact@…`, `…b…`);
  - **overrides:** `dynamic.appName` per project and locale, carrying the tag;
  - **default locale:** A `en`, B `fi`;
  - **subset:** A `[en, fi]`, B `[fi, sv]`;
  - **admins:** α admin of A, β admin of B, γ admin of both (for the landing order and `projectChoices`), and one opted-in contact admin per project.
- The suite project is not used as A. Global setup rewrites its locales every run, and the other host-mode scratch specs use it.

### D5. Planted leaks: the mechanism (reversible; ★)
- ★ **Patch files in the phase directory**, for example `.planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P1-root-load-cache.patch`. A plan task:
  1. `git apply plants/Pn.patch`;
  2. one scoped wrapper run into `tests/e2e-runs/273-NN-<plant>-red`;
  3. `git apply -R plants/Pn.patch`;
  4. `git diff --quiet -- apps/frontend/src` asserted.

  Reproducible, reviewable and exempt from comment hygiene (`.planning/`). No product code carries a switch, and nothing ships.
- Alternatives:
  - (b) ad-hoc edits described in the SUMMARY (the 272-07 "R1/R2 plant" practice). Acceptable, but not re-runnable at 274.
  - (c) a dev-only env flag or a test-only module behind a Vite alias. **Rejected:** it is a product seam that exists only for tests (CLAUDE.md "test hooks of dubious nature"), and an env-toggled leak path in shipped code is exactly what RES-05 forbids.
- The dev server must start **after** the patch is applied (the wrapper spawns it), so no HMR half-state arises (P11).

### D6. The plant set — **STOP S2**
| Plant | Edit (one hunk each) | Leak class | Deterministic? | Tests it must turn red |
|---|---|---|---|---|
| ★ **P1** | `routes/+layout.ts`: a module-level `let cached` filled once with `appCustomizationData`, `appSettingsData` and `electionData`, then reused | unkeyed module cache (the roadmap's example) | yes: the first project's reads served to both | data, settings, overrides |
| ★ **P2** | `projectLocales.ts:75`: `entryOf(reader.projectId)` → `entryOf('')` | unkeyed memo | yes, within the 10 s window | default locale, subset, redirects |
| ★ **P3** | `requestScope.ts`: `runInI18nScope` runs every request in **one** shared scope object (`Object.assign(shared, scope)`) | request state shared under concurrency | **no**: crosses only when requests interleave | overrides, default locale/subset **in the bursts only** |
| ★ **P4** | `namedProjectHandle.ts`: grants cached in a module `Map` keyed by session user id only | admission cached per user, not per project | yes, once α has been admitted to A | α at `/admin/<B>` must be a **bare 404**; under P4 the handle admits and the layout's second line answers something else (P10) |
| ★ **P5** | `routes/+layout.server.ts`: `projectId` taken from a module `let` set on first use | page project from an unkeyed cache | yes | the ticket filed on B's host lands in A |

- ★ All five, one red run each (five runs). P3 is the one that shows the bursts matter. Before the bursts it may be recorded in a sequential variant as green (optional control, Q4).
- Alternatives:
  - (b) **P1 only**, the roadmap's literal example: one red run. It does not show that concurrency, locales, admission or tickets are watched.
  - (c) P1 + P3: the minimal pair that shows both "unkeyed cache" and "concurrent".

### D7. The closing full run (SC3's last sentence) — **STOP S1**
- ★ Move it to Phase 274 with a dated note, as 272 did. Proposed ROADMAP text, appended to SC3:

  > (2026-12-2x) The full E2E run moved to Phase 274 under the operator's E2E policy of 2026-12-18; Phase 273 closed on scoped runs, the two-project spec (`scratch-two-project-isolation`, both host-mode flags) green — see 273-0N-SUMMARY.

- Phase 274's "Canonical suite" paragraph (ROADMAP.md:395) gains `tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts` (project `scratch-two-project-isolation`) beside 271's and 272's scratch specs. 274 SC2 already requires "the two-project `host`-mode spec is green".
- Alternative: one full single-mode run at 273's close (~42 min on this box). It contradicts the policy of 2026-12-18 and is not recommended.

### D8. `projectChoices` in host mode (271's hand-over) — **STOP S3**
- `projectChoices` exists only with a downstream selection registered (F7). The wrapper refuses the downstream overlay with either host flag.
- ★ **(b)** A unit test of the protected layout's `projectChoicesFor` with a host-mode config and three callers (α, β, γ), in `layout.server.test.ts`, which exists. Red first: a planted `servesEvery` without the project filter. The spec covers the browser-side admission instead:
  - α and β land on their own project from `/admin`;
  - γ lands on the first by name and reaches both;
  - each named cross-project URL is a bare 404.
- Alternatives:
  - **(a)** Allow `PLAYWRIGHT_DOWNSTREAM_FIXTURE` with `PLAYWRIGHT_FRONTEND_HOST_MODE` for the 273 project alone. That means lifting two wrapper refusals (`:833`, `:845`) and adjusting `e2eRunFrontendHostMode.test.ts` and `e2eRunEdgeHostMode.test.ts`. The spec then reads the fixture's selection in AdminNav. It is closest to 271's "belongs in its spec", at the cost of more harness change and a third flag on every 273 run.
  - **(c)** Defer to 274, when the scratch specs join the suite.

## Architecture Patterns

### System architecture (the spec's data flow)

```
 Playwright worker (one test)                          frontend dev server (ONE process, host mode)
  ├─ Node fetch bursts ─┐                                ┌─ projectResolutionHandle ── hostProjects memo (host key) ── project_for_host
  │   Promise.all(N×    │  http://e2e-273-a.localhost ──►│      locals.projectId = A | B
  │   {A,B}×{/, /sv,    │  http://e2e-273-b.localhost ──►├─ projectLocalesHandle ──── projectLocales memo (project key)
  │   /fi, /help…})     │  (localhostResolution          │      runInI18nScope({default, locales, overrides:{}})  ← ALS, per request
  │                     │   rewrites to localhost:5173   ├─ paraglideHandle → renderHtmlRoot: <html lang data-default-locale data-locales>
  ├─ browser ctx A ─────┤   with Host header)            │                                       <body data-project-id>
  ├─ browser ctx B ─────┘                                └─ routes/+layout(.server).ts: settings, customization→overrides, elections (per request)
  │
  ├─ central host (admin.localhost): α, β, γ sessions ──► namedProjectHandle (grants per request) → protected layout → RLS
  ├─ ticket via SupportForm on each tenant host ────────► file_support_ticket(page projectId) → trigger → pg_net → support-notify (host mode)
  └─ Mailpit ◄────────────────────────────────────────── one mail per opted-in admin of THAT project, link http://admin.localhost:5173/admin/<p>/support?ticket=…

 Each answer is asserted on its own: project id, election name, contact, appName override, lang / default / locales, redirect status
```

### Recommended file layout
```
tests/global-setup.ts                                   # host-mode branch: H1–H3; single branch unchanged
tests/tests/support/servedProject.ts (or hostModePreflight.ts)   # pure, injectable host-mode check (+ moved assertServedProject)
tests/tests/utils/servedProject.test.ts (or hostModePreflight.test.ts)  # unit, red first
tests/playwright.config.ts                              # scratch-two-project-isolation; guard message; header bullet
tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts   # the spec (helpers local to the file)
tests/tests/specs/_scratch/README.md                    # a row + run command (both flags)
tests/scripts/fixtures/support-throttle-clear.psql      # + the two 273 project ids
tests/README.md                                          # host-mode section: the preflight's host-mode checks
apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/layout.server.test.ts  # S3 ★ (b)
.planning/workstreams/multi-tenant/phases/273-…/plants/P1..P5.patch              # D5
```

### Anti-patterns to avoid
- **Toggling a leak with an env var or a test-only module in product code** (D5 (c)).
- **Using Playwright's `request` fixture against `*.localhost`.** It bypasses Node's dispatcher (F10).
- **Asserting "some response was right".** Assert every response of a burst and report the count that crossed; one crossed answer is a failure.
- **Loose status assertions on the admin gates** (`not 200`). P4 hides behind the second line unless the assertion is exactly a bare 404 with an empty body (P10).
- **Reading the locales right after a service-role write.** Poll with `awaitServedLocales` per host first (P5).
- **New helpers outside the spec file** (scratch README rule). Importing existing fixtures and utils is fine.
- **Comments in the spec citing plan numbers or `.planning/` paths.** `see phase 274` is the only phase reference, as in the other scratch specs.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Reaching `*.localhost` from Node | DNS overrides, `/etc/hosts`, a custom Agent | `installLocalhostResolution()` (already installed under the flags) | Measured to work under `NODE_USE_ENV_PROXY=1`; Node 24's bundled undici refuses a foreign Agent (272-06) |
| Reading lang/default/locales | New regexes | `readServedLocales`, `awaitServedLocales` (`tests/tests/utils/servedLocales.ts`) | Already handles absent attributes and polling |
| Reading the served project | New parsing | `describeServedProject` (`servedProject.ts`) | Placeholder and absent are mismatches by contract |
| A project with data | SQL inserts | dev-seed `runPipeline` + `Writer({ projectId })` (272-07 recipe) | Elections and nominations the apps render |
| Mapping a host | Direct `project_domains` insert | `test_project_subdomain_set` (installed by the wrapper under the flag) | Verified on insert by the subdomain trigger; torn down by the wrapper |
| Filing, queue, mail | New RPC wrappers | `supportNotify.fixture.ts`, `supportQueue.fixture.ts`, the SupportForm fixtures of `support-tickets` | Witness-based, address-safe assertions |
| Concurrency | Worker-level scheduling tricks | `Promise.all` inside one test | Deterministic in what overlaps |

## Common Pitfalls

- **P1 Single-mode branch drift.** Any change of text or order in the single-mode `assertServedProject` is a change to every run. Keep it behind `!E2E_FRONTEND_HOST_MODE` and byte-identical. Review the diff, then make one single-mode scoped run.
- **P2 The H3 host label.** A fixed label could one day be mapped by a test. Use `preflight-<random>.localhost`. The host memo keeps 1024 hosts and a negative answer for 10 s; one entry per run is harmless.
- **P3 Wrapper plants W2/W3 vs. the wrapper's own check.** `e2e-run.sh:1680-1684` exits 3 before the preflight. The plant must disable that check too, or the run proves the wrapper, not the preflight.
- **P4 W2's other project.** Mapping `e2e.localhost` to the default project `…0001` makes it a subdomain primary of that project. The wrapper's teardown deletes subdomain hosts under `localhost`. Confirm that `…0001` has no custom host (OV104). Check `project_domains` is clean after the run.
- **P5 Memo windows.** The locale memo serves a changed value only after ≤10 s plus one request. A host just mapped may hold a 10 s negative answer if it was hit before mapping. So: map, write the locales, then `awaitServedLocales` per host before any burst. Never request a host before mapping it.
- **P6 Vite cold start under a burst.** The first SSR request compiles modules. On 4 CPUs a cold burst of 2×N can exceed readiness waits. Warm each host with one sequential GET first (that also fills the memos, which is what P2 needs), then burst. N≈8 per host per round, 3 rounds (A2).
- **P7 P3 is probabilistic.** A shared scope crosses only when requests interleave. Record the number of crossed answers in the red run. If a red run shows 0 crossed, the burst is too small: raise N or rounds. Never count a P3 run that stayed green as evidence of anything.
- **P8 The host-memo plant is caught by the preflight.** With M1 keyed by a constant, H3's unmapped host and `e2e.localhost` share one entry, so the preflight aborts (exit 6) before the spec. Good evidence for SC1. Do not list it as the spec's plant.
- **P9 Support throttles across red/green runs.** The per-caller window is 3 per 10 min per project. Add the two 273 ids to `support-throttle-clear.psql` and apply it before every run of the project. The spec's `afterAll` cannot clear `private.access_throttle` (owner only).
- **P10 Defence in depth hides P4.** If the handle wrongly admits, the protected layout or RLS still refuses with a different response (an error page, a redirect or an empty page). Assert exactly: status 404, empty body, no `location`. An `/api/admin/<B>/jobs` read as α must be refused too.
- **P11 Applying a plant while a server runs.** The wrapper owns the server and starts it after `git apply`. Never patch during a run (Vite HMR would mix states). Revert after the wrapper has exited.
- **P12 The guard message and the default listing.** Adding the project to `SCRATCH_FRONTEND_HOST_MODE_PROJECTS` and the guard text must leave `--list --grep-invert @probe` at 1199 and 0 `scratch-` entries. Re-check after every config edit.
- **P13 Edge host mode and the identity provider.** Under `PLAYWRIGHT_EDGE_HOST_MODE` the functions refuse projects without a verified primary. The suite project has `e2e.localhost` (primary). A and B get theirs from `test_project_subdomain_set`, primary when the project has none (272-05).
- **P14 Mail timing.** `pg_net` → `support-notify` is asynchronous. Poll Mailpit with `NOTIFY_TIMEOUT` (270.1-12). Assert "nothing for B's admins" only after A's notice arrived and `notify_state` reached its final value (the witness pattern, 272-10 deviation 3), never with a fixed wait.
- **P15 The `request` fixture and redirect reading.** Read a 307 by `fetch(url, { redirect: 'manual' })` in Node (through the dispatcher), not with `page.goto`.
- **P16 Run cost on this box.** Each host-mode wrapper run pays `db:start`, the IdP preparation, the dev server, global setup and the closing stack restore (~30 s). Expect about 4–6 min per run (A5) and about 15–18 runs over the phase. Runs cannot overlap: one stack, fixed port 5173.

## Code Examples

```ts
// Host-mode served-project check: pure and injectable (D1). The shape follows preflight.ts's assertServedApp.
export async function assertServedProjectByHost(args: {
  baseURL: string; centralOrigin: string; expectedProjectId: string;
  getHtml: (url: string) => Promise<{ status: number; html: string }>;
  projectForHost: (host: string) => Promise<string | null>;
  freshLabel: () => string;
}): Promise<void> {
  const host = new URL(args.baseURL).hostname;
  const inDatabase = await args.projectForHost(host);
  const served = await args.getHtml(args.baseURL);
  const reading = describeServedProject(served.html);
  const unmapped = await args.getHtml(`${new URL(args.baseURL).protocol}//${args.freshLabel()}.localhost:${new URL(args.baseURL).port}/`);
  const central = await args.getHtml(`${args.centralOrigin}/`);
  // each failure: FAILURE_HEADLINE + observed / expected / database answer / remedy (host mapping, PROJECT_RESOLUTION=host)
}
```

```ts
// A concurrent burst over both tenant hosts. Node fetch reaches *.localhost through localhostResolution (installed in workers).
const origin = (label: string) => { const u = new URL(runOriginFromEnv()); u.hostname = `${label}.localhost`; return u.origin; };
const targets = [...Array(8)].flatMap(() => [
  { p: A, url: `${origin('e2e-273-a')}/` }, { p: B, url: `${origin('e2e-273-b')}/` },
  { p: A, url: `${origin('e2e-273-a')}/fi` }, { p: B, url: `${origin('e2e-273-b')}/sv` }
]);
const answers = await Promise.all(targets.map(async (t) => ({ t, html: await (await fetch(t.url)).text() })));
const crossed = answers.filter(({ t, html }) => !servedAs(t.p, html)); // project id, election tag, contact, appName, lang/default/locales
expect(crossed.map(({ t }) => t.url), `${crossed.length} of ${answers.length} answers crossed`).toEqual([]);
```

```diff
# plants/P2-locale-memo-unkeyed.patch (applied for one run, reverted)
-      const entry = entryOf(reader.projectId);
+      const entry = entryOf('');
```

## Runtime State Inventory

Not a rename or migration phase. The run-local state the phase touches, with what must be left clean:

| Category | Items | Action |
|---|---|---|
| Stored data | Two projects `…273a01`/`…273b01` with datasets, settings, hosts, tickets, admins (address prefix `e2e-273-`) | Spec hooks remove them, and assert `leftovers = 0` in `afterAll` |
| Live service config | `private.deployment_settings.tenant_zone` (run-local `localhost`), `test_project_subdomain_set`/`test_project_primary_host_set` helpers | Wrapper teardown and start-of-run sweep (272-05); check `tenant_zone` is NULL and there are 0 `*.localhost` rows after each run |
| OS-registered state | None: verified, nothing registers with the OS | — |
| Secrets/env vars | None new. `E2E_FRONTEND_HOST_MODE` is set and unset by the wrapper only | — |
| Throttle rows | `private.access_throttle` keys for the two projects | `support-throttle-clear.psql` before each run (P9) |

## State of the Art

| Old | Current | When | Impact |
|---|---|---|---|
| One served-project check (`PUBLIC_PROJECT_ID` pin) | + host-mode resolution proof | this phase | A single-mode server can no longer pass a host-mode run |
| `host` mode proven by unit tests and `project_for_host` pgTAP (265) | + a two-project browser proof under concurrency | this phase | RES-05 |
| Module `projectDefaultLocale` memo, global overrides (pre-XC-56) | request ALS scope + project-keyed memos | XC-56 `5be3ce6cf`, 268 | The plants reintroduce these as negative controls |

## Standard Stack

No new dependency. Playwright and vitest as installed (vitest 5.1.1 measured). The dev-seed `runPipeline`/`Writer` and `@openvaa/dev-seed`'s `createServiceRoleClient` are already used by scratch specs.

## Package Legitimacy Audit

| Package | Registry | Disposition |
|---|---|---|
| — | — | No package is installed by this phase |

**Packages removed:** none. **Flagged:** none.

## Test strategy (operator policy of 2026-12-18)

**Unit (every plan; `yarn test:unit` fully green):**
- The host-mode preflight function: one case per abort (H1 other or none, H2 other/404/placeholder, H3 unmapped 200, H3 central 200), each asserting that both ids are in the message, plus the success line. It is red on the missing module first. The negative control is a planted check that skips H3, under which the single-mode case goes green when it must be red.
- S3 ★ (b): `layout.server.test.ts`, `projectChoicesFor` in host mode for α, β and γ. Red under a plant that drops the grant filter.

**E2E, scratch, all with `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/273-<name> --no-db-reset --no-watch --project scratch-two-project-isolation`, `support-throttle-clear.psql` applied first.** Tests, in file order, with no `describe.serial` (each independent; the 272 form):

| # | Test | Red seen under |
|---|---|---|
| 0 | both modes served, both hosts map to their projects, central `/` 404, a project-less function call answers host mode | the spec before the projects/hosts exist (first run) |
| 1 | data and settings under bursts: each answer's `data-project-id`, election tag and published contact are its own | P1 |
| 2 | translation overrides under bursts: `dynamic.appName` per project and locale | P1, P3 |
| 3 | default locale under bursts: `/` lang + `data-default-locale` (A `en`, B `fi`) | P2, P3 |
| 4 | locale subset under bursts: `data-locales`; `/sv` on A → 307 `/`, on B 200 `sv`; `/en` on A → 307 (its default) | P2, P3 |
| 5 | hydrated view in two parallel contexts: title, `lang`, language switcher offers only the subset | P1/P2 |
| 6 | admin gates: α, β, γ on the central host in parallel contexts. `/admin` lands on own; a named foreign project is a bare 404; `/api/admin/<foreign>/jobs` is refused; tenant host `/admin` is 404 | P4 |
| 7 | support: one ticket filed via SupportForm on each tenant host concurrently. Each lands in its own project; α's queue shows only A's and β's only B's; Mailpit: A's opted-in admin gets exactly A's notice with the `http://admin.localhost:5173/admin/<A>/support?ticket=` link, B's admin none for A's (and vice versa) | P5 |

- Ceiling on the listing: 8 tests + 0 dependencies = **8** (no `data-setup-base`). Record the `--list` count.
- Red runs:
  - D2's W1–W3 (preflight, exit 6);
  - the first spec run before the setup is complete (test 0);
  - P1–P5 (S2 ★), one run each.

  Then one green run after the last code commit.

**Closing scoped runs (single plan at the end; no full run, S1):**
- `scratch-two-project-isolation` (both flags);
- `scratch-central-bank-id` (frontend flag), N=9, compared with `272-close-central-bank-id`;
- `scratch-central-recovery` (both flags), N=6;
- one single-mode project for global setup's unchanged branch, ★ `invitation-contract` (18).

Record the canonical delta 0, the default listing 1199 and 0 `scratch-` entries.

## Validation Architecture

| Property | Value |
|----------|-------|
| Framework | vitest 5.1.1 (`tests/`, `apps/frontend`); Playwright (scratch E2E) |
| Config files | `tests/vitest.config.ts`, `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts` |
| Quick run | `cd tests && npx vitest run tests/utils/servedProject.test.ts tests/utils/preflight.test.ts tests/utils/servedLocales.test.ts` |
| Full unit | `yarn test:unit` |
| Scoped E2E | `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/273-<name> --no-db-reset --no-watch --project scratch-two-project-isolation` |
| Listing gates | `cd tests && npx playwright test --list --grep-invert @probe` → 1199; `PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 npx playwright test --list --project scratch-two-project-isolation` → 8 |

| Req | Behaviour | Type | Command | Exists? |
|-----|-----------|------|---------|---------|
| RES-05 / SC1 | host-mode checks H1–H3; both ids named | unit | vitest `servedProject.test.ts` (or `hostModePreflight.test.ts`) | ❌ Wave 0 |
| RES-05 / SC1 | aborts on a real server: W1 single-mode spawn, W2 other project, W3 unmapped | E2E (planted wrapper) | scoped run, exit 6 | ❌ |
| RES-05 / SC1 | single mode unchanged | E2E existing | `--project invitation-contract` | ✅ |
| RES-05 / SC2 | data, settings, overrides, default, subset, gates, tickets never cross under bursts | E2E scratch | scoped run above | ❌ |
| RES-05 / SC2 | `projectChoices` per caller in host mode | unit (S3 ★ b) | vitest `layout.server.test.ts` | ✅ extend |
| RES-05 / SC3 | red under P1–P5, green without | E2E scratch + patch | five red runs + one green | ❌ |

Wave 0 gaps: the host-mode preflight module and its test; the scratch project and spec; the plant patches; the throttle-clear ids.

## Environment Availability

| Dependency | Required by | Available here | Note |
|------------|-------------|----------------|------|
| Node 24, yarn | unit, listing | ✓ | vitest baseline green; `--list` 1199 |
| Docker + Supabase | every E2E | ✗ at research time | `openvaa-stack-up` before the first run (CLAUDE.md cloud notes) |
| Port 5173 free | both host flags | must be checked per run | the wrapper refuses other ports under the flags |
| `psql` (host or container) | throttle clear, wrapper | per 270.1 | the wrapper falls back to the container's psql |
| Mailpit | test 7 | part of the stack | — |

## Security Domain

| ASVS | Applies | Control |
|---|---|---|
| V4 Access control | yes | Admin admission per (user, named project) on the central host; RLS; proven by test 6 and P4 |
| V5 Input validation | indirectly | host normalisation (`normaliseHost`), canonical uuids in Admin URLs |
| V8 Data protection | yes | no cross-project data in SSR HTML or hydration payloads (tests 1–5); no admin address published (267's leak test, unchanged) |
| V2/V3 | no change | session cookies stay host-only (272) |

| Threat | STRIDE | Mitigation proven here |
|---|---|---|
| Cached data of project A served on B's host | Information disclosure | per-request reads; tests 1–2 under P1 |
| Request-scoped i18n state shared under load | Information disclosure / Tampering | ALS scope; test 2–4 bursts under P3 |
| Admin of A admitted to B | Elevation of privilege | `namedProjectHandle` + layout + RLS; test 6 under P4 |
| Ticket of B filed into A / notified to A's admins | Information disclosure | page project per request; DB recipients; test 7 under P5 |
| A single-mode server passing a host-mode run | Repudiation of evidence | preflight H3; W1 |

## Operator touchpoints and STOP items

**STOP items (operator round):**
- **S1 = D7.** SC3's "closes on a green full E2E run in `single` mode" moves to Phase 274 by the dated note proposed in D7. ★ adopt. Alternative: a ~42 min full run at 273's close.
- **S2 = D6.** The plant set. ★ P1–P5, five red runs. Alternatives: (b) P1 only; (c) P1 + P3.
- **S3 = D8.** `projectChoices` (271's hand-over). ★ (b) a unit test plus browser checks of admission and landing. Alternatives: (a) lift the downstream-fixture × host-mode refusals for this project and check the fixture's selection in the spec; (c) defer to 274.

**Reversible, planned at ★ unless the operator ticks otherwise:** D1 (H1–H3), D2 (unit + W1–W3), D3 (one project, both flags), D4 (two own projects), D5 (patch files).

**No operator touchpoint outside the round:** nothing hosted, no provider setting, no Terraform.

## Assumptions Log

| # | Claim | Section | Risk if wrong | Settled by |
|---|-------|---------|---------------|-----------|
| A1 | Vite dev SSR shares one module graph across requests, so module state behaves as in `adapter-node` | F10, D6 | Plants would not show; the proof would say little about production | P1's red run (a module `let` crossing between hosts in dev proves the sharing) |
| A2 | 3 rounds × 8 requests per host interleave enough for P3 to cross at least once | P7, D6 | P3's red run stays green | P3's red run; raise N/rounds |
| A3 | Under P4 the protected layout answers something other than a bare 404 (so the exact assertion goes red) | P10 | P4 stays green | P4's red run; else plant the layout's admission alongside |
| A4 | SupportForm on a tenant host files with the page's `projectId` from the root server load (P5 reaches it) | F8 | P5 stays green | P5's red run |
| A5 | A host-mode wrapper run costs ~4–6 min here; an abort at the preflight less | P16 | Phase takes longer | first run |
| A6 | The default project `…0001` has no custom host, so W2's subdomain mapping and teardown are clean | P4 | OV104 warning, row kept | psql check before W2 |

## Open Questions (RESOLVED)

Each is resolved at its ★ by `273-CONTEXT.md` and `273-OPERATOR-ROUND.md` (2026-12-21); the operator may revise a non-stop item there.

- **Q1 Where the host-mode function lives.** ★ `tests/tests/support/servedProject.ts`, beside `describeServedProject`, with `assertServedProject` moved there unchanged. Alternatively, a new `hostModePreflight.ts`. RESOLVED: ★ (CONTEXT D-03).
- **Q2 Should single mode gain a "not host mode" check?** ★ No. A host-mode server on `localhost` already answers 404 and fails the existing check ("attribute absent"). Keep single mode byte-identical (P1). RESOLVED: ★ (CONTEXT D-01).
- **Q3 Are W1–W3 worth three runs?** ★ Yes. Each aborts before any spec, and SC1's "aborts naming both ids" is otherwise only ever seen in unit form. RESOLVED: ★ (CONTEXT D-04).
- **Q4 A sequential control for P3** (the same assertions without bursts, expected green under P3). ★ Optional. Record it if cheap (it runs in the same red run as an extra `test.step`), since it shows that the bursts are what catch P3. It is not a test of its own (it would be red-never). RESOLVED: ★ (CONTEXT D-12).
- **Q5 Run the 272 host-mode scratch projects at close?** ★ Yes, both. The preflight branch they take changed. RESOLVED: ★ (CONTEXT D-14).
- **Q6 The per-project analytics switch.** ★ Out of the spec (no SSR observable; unit-proven by 263/267). Listed under Deferred. RESOLVED: ★ (CONTEXT Deferred).
- **Q7 Plan count and waves.** See § Proposed plan breakdown. RESOLVED: ★ (CONTEXT D-15).

## Proposed plan breakdown (for the planner; 6 plans, 5 waves)

| Plan | Wave | Content | E2E runs |
|---|---|---|---|
| 273-01 | 1 | Operator round (S1–S3) recorded; host-mode preflight module + unit tests red→green; global-setup host branch; W1–W3 planted wrapper runs (exit 6), one green host run (`scratch-central-bank-id`), one single-mode run (`invitation-contract`) | 5 |
| 273-02 | 2 | `scratch-two-project-isolation` project (both flags; guard message; README row; throttle-clear ids); spec skeleton with D4's setup/teardown and test (0) red→green | 2 |
| 273-03 | 3 | Tests 1–5 (bursts and parallel contexts); plants P1, P2, P3 (patch files) red; green | 4 |
| 273-04 | 4 | Test 6 (admin gates, α/β/γ) + S3 ★ (b) unit test; plant P4 red; green | 2 |
| 273-05 | 4 | Test 7 (support in host mode, Mailpit); plant P5 red; green. It may run after 04 on the box, since E2E runs serialize | 2 |
| 273-06 | 5 | Docs (`tests/README.md` host-mode preflight; scratch README; CLAUDE.md line handed back as text; ROADMAP SC3 dated note; 274 canonical-suite list; REQUIREMENTS RES-05 complete); close: gates, listing 1199, four scoped runs, stack clean | 4 |

Total ≈ 19 wrapper runs, about 1.5–2 h of E2E wall clock on this box (A5).

## Sources

### Primary (HIGH — read in this tree)
- `tests/global-setup.ts`; `tests/tests/support/{preflight,servedProject,localhostResolution}.ts`; `tests/tests/utils/{runOrigin,servedLocales,supabaseAdminClient}.ts`; `tests/playwright.config.ts:1244-1340,1447`; `tests/scripts/e2e-run.sh:1-80,100-104,833-866,1656-1730,1839-1852`; `tests/scripts/fixtures/support-throttle-clear.psql`; `tests/tests/specs/_scratch/{README.md,central-bank-id.scratch.spec.ts}`; `tests/tests/specs/support/support-notify.spec.ts`; `tests/tests/fixtures/support/{supportNotify,supportQueue}.fixture.ts`; `tests/tests/specs/contestant/candidate-mail.spec.ts:57-62`
- `apps/frontend/src/hooks.server.ts`; `app.html`; `routes/+layout.ts`; `routes/+layout.server.ts`; `routes/admin/[[project=uuid]]/(protected)/+layout.server.ts`; `lib/server/project/{projectResolutionHandle,hostProjectMemo,resolution,namedProjectHandle}.ts`; `lib/server/i18n/{projectLocales,requestScope,serverStrategy,setProjectLocales}.ts`; `lib/i18n/{scope,overrides,init}.ts`; `lib/server/analytics/{projectAnalytics,runtime,env}.ts`; `lib/server/clientErrors/runtime.ts`; `lib/routes/hostRoutes.ts`; `lib/dynamic-components/support/SupportForm.svelte`; `lib/server/admin/jobs/README.md`
- `apps/supabase/supabase/schema/306-project-domains.sql:283-335`; `functions/_shared/servedProjectEnv.ts`; `functions/support-notify/{index,notify}.ts`
- Planning: ROADMAP.md § 273, § 274, standing rules; REQUIREMENTS.md RES-04/05; STATE.md hand-overs; 272-RESEARCH, 272-CONTEXT, 272-05/06/07/10/16-SUMMARY, 272-VERIFICATION; 271-12-SUMMARY; 270.1-14-SUMMARY; 268-13-SUMMARY; 265-11-SUMMARY
- Measured: default listing 1199 / 167 files; `scratch-central-bank-id` listing 9; `tests/` vitest 4 files, 31 tests green

### Tertiary (LOW)
- None. No external source was needed. Node and Playwright behaviour claims rest on 272's measurements in this tree.

## Metadata

- Standard stack: HIGH (no new dependency)
- Architecture: HIGH (every mechanism read from the tree; the module-state inventory is exhaustive over the searched paths)
- Pitfalls: HIGH for P1–P6 and P8–P16 (read or measured by 272); MEDIUM for P7 (A2)
- Research date 2026-12-21. Valid until the next rebase onto v2.21/`akita-ship-wip`: re-check the E2E count, the wrapper line numbers and the root load's shape.
