# Phase 250: Test Speed — Measure, Then Cut - Research

**Researched:** 2026-12-13
**Domain:** Playwright 1.63 project scheduling, the E2E wrapper, Vitest 5 unit suites
**Confidence:** HIGH for structure and CI numbers (read from source and from CI logs); MEDIUM for this host's savings, which wait on the baseline run

Research constraint: a full baseline run (`tests/e2e-runs/250-baseline`) was in progress while this was written. Nothing here comes from Playwright, Vitest, Docker or Supabase runs. Everything was read from source, the installed `node_modules`, the GitHub Actions logs, or a throwaway graph script that loads `tests/playwright.config.ts` through tsx without starting a browser or a server (`/tmp/claude-0/s/265529498115/scratchpad/graph.mts`, `phases.mjs`). The scratchpad can be wiped, so the planner should move this into `tests/scripts/` (see Pattern 1).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### Measurement
- The baseline is one complete full run at this branch's base (`b300f161f` plus planning commits only) under `tests/e2e-runs/250-baseline`, with `--vite-debug`, analysed with the existing `tests/scripts/e2e-timing.mjs` and `results.json`. No new timing tool unless those cannot answer a question; extend `e2e-timing.mjs` if so.
- The analysis computes, from `results.json`: wall time per project and per scheduling phase, the critical path through the project dependency graph (the serial perm chain is the suspected dominant term, because every perm setup replaces the one project's `app_settings` row), worker utilisation (busy worker-seconds over 3 x wall), the slowest 30 tests, and the time before the first test (wrapper start, Supabase, dev-server warm-up) and after the last (the closing stack restart).
- Unit suites: `yarn test:unit` timed per workspace with Turbo's summary, plus the pgTAP run; the frontend Vitest config's pool, isolation and environment settings are part of what is examined.
- The measurement is written to `250-MEASUREMENT.md` with the commands that produced it, so a later run can repeat it.

#### What may change
- Allowed: the project dependency graph where two projects provably share no state; worker count per host posture, if measured faster and green; replacing fixed waits with awaited conditions; sharing seeding or sign-in work that several projects repeat; dev-server warm-up before the first spec; the wrapper's own start and closing steps; Vitest pool and isolation settings, where the suites stay green and isolated.
- Not allowed: removing or skipping a test, loosening an assertion, adding retries, raising a timeout to hide slowness, or merging two tests into one that asserts less. Each test keeps its title; test-count deltas are recorded.
- Parallelising the perm chain across datasets is in scope only if the research shows a way that keeps each dataset's `app_settings` row its own (e.g. a project per dataset with a server able to serve it); otherwise it is recorded with the measured cost and deferred.
- A change that turns out to need a schema migration is deferred to a later phase, not made here.

#### Proof
- Every change is followed by targeted `--project` runs of the projects it touches, then one full run at the phase's end, which must be green, hold the baseline's test titles plus recorded deltas, and be faster. The saving is stated in minutes, same host, same posture.
- A void run (exit 8) is re-run, never counted.

### Claude's Discretion
- How plans are split, the order of the speed-ups, and whether a candidate is worth its risk given the measured saving (one under ~1 minute on the full run need not be taken).

### Deferred Ideas (OUT OF SCOPE)
- CI-side speed (Yarn cache, consolidating the Supabase-hosting jobs): phase 251.
- A Docker-free local Supabase: needs an operator decision.
</user_constraints>

<phase_requirements>
## Phase Requirements (success criteria of ROADMAP Phase 250)

| ID | Description | Research Support |
|----|-------------|------------------|
| SC-1 | Measure the full E2E run (setup projects, per project and per test, seeding and teardown, cold dev server, worker idle, wrapper start and restore) and the unit suites per workspace, with the commands, in the phase directory | § Measurement method; Pattern 1 (phase graph and timeline); § Unit suites; the CI breakdown below |
| SC-2 | Make or record every speed-up the measurement points to | § Speed-up candidates (ranked), each with its mechanism, saving, risk, files and branch overlap |
| SC-3 | A final full run that is green, holds the same titles plus deltas, and is faster, with the saving in minutes | § Validation Architecture; Pitfalls 1-4 |
| SC-4 | `expected_workers` honours `--workers` and `E2E_SLOW_HOST` | § Q7: bug confirmed live in `250-baseline/env-posture.txt` (`expected_workers=6` on a 3-worker host); the fix is in Code Examples |
| SC-5 | Close the test-speed todos that fit | § Todo status: two live with small fixes, one partly done, one to measure after the baseline, one recommended to stay pending |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- **Cardinal E2E rule:** no failing E2E test, no known-flaky exemption. A test that did not run counts as failed. A void run (exit 8, `VOID-host-suspend.txt`) is not evidence and is made again under a new `--run-dir`.
- **Within a phase:** each plan proves itself with one-project runs (new or rewritten tests red first, then green), plus one targeted green run per affected project after its last code commit (`tests/scripts/e2e-run.sh ... --project <p>`; only the last `--project` counts). Each plan records its per-project test-count deltas and title pins. The phase's final plan makes the one complete full-suite run.
- **The preflight cannot be skipped:** global setup asserts that the server serves this checkout through Vite's `/@fs` endpoint, and that it serves the project the harness seeds. There is no flag or environment variable that bypasses it, so a production-build server for E2E is out of scope.
- **Playwright must not manage the dev server** (`e2e-run.sh` step 6 comment: a Playwright-managed `webServer` entry is FORBIDDEN).
- **Host:** 4 CPUs and `E2E_SLOW_HOST=1` (3 workers, 180 s per-test ceiling). Run `openvaa-stack-up` before any `yarn db:*`, `yarn dev` or E2E run.
- **Comment hygiene** under `apps/`, `packages/`, `tests/`, `infra/`: no historical narrative and no planning references beyond `see phase N`. This applies to every comment the phase touches in `playwright.config.ts` and `e2e-run.sh`.
- **TypeScript strict:** no `any`. Every comment, ESLint or Svelte warning that is accepted uses the documented `// reason:` / `// svelte-warning: accepted` forms.
- **Code review checklist:** `.agents/code-review-checklist.md`.

## Summary

The full E2E run's wall time is set by how Playwright schedules projects, not by fixed waits or seeding. In Playwright 1.63 the runner groups projects into **phases**. Phase k holds every project whose dependencies (and, for a teardown, every dependent of its setup) finished in earlier phases. Phases run **strictly one after another**, and each one ends with `await dispatcher.run(...)` and then `dispatcher.stop()` [VERIFIED: node_modules/playwright/lib/runner/index.js:6502-6547, 6558-6578]. This suite's 139 runtime projects form **66 phases**. 62 of them contain a single project. Phases 4-61 are the perm chain, two phases per dataset [VERIFIED: graph script over the loaded config].

The CI log of run 48626024304 (2026-12-10, 1018 tests, 4 workers, Playwright 36.5 min) splits as follows [VERIFIED: gh api job logs, per-test start stamps]:

| Window | Time | Share |
|--------|------|-------|
| Phases 1-2 (base family, parallel) | 0-634 s | 29% |
| Phase 3 | 640-904 s | 12% |
| 24 small perm datasets | 905-1096 s | 9% |
| The 4 large perm datasets (organization-editing 137 s, unnominated-entities 105 s, contestant-nominations 381 s, candidate-editing 117 s), each on one worker | 1096-1862 s | 35% |
| Analytics | about 52 s | |
| identity-provider tail, one worker | 207 s | |
| Closed project | 23 s | |
| Teardowns | 25 s | |

About 70% of the run therefore keeps one of 4 workers busy. Two other CI runs show the same shape (2824 s and 1961 s).

What phase 250 can do:
- **Reorder projects inside phases 2 and 3** (longest-processing-time first). The dispatcher takes jobs in queue order, and the long serial admin projects are queued last, so today they start at 293-317 s. Config only, no change to any test.
- **Reuse an admin session** in the two long admin specs, which sign in through the UI 63 times.
- **Split the serial `contestant-identity-provider` tail** if its describes prove independent.
- **Change the frontend Vitest environment layout.** It takes 188.7 s on CI with "environment 63%", jsdom for 405 of 450 files.
- **Fix `expected_workers`** and close the two live test todos.

Parallelising the perm chain across datasets is **not realistic in this phase**. `PUBLIC_PROJECT_ID` is a process-level constant read once by the Vite process. The preflight pins one served project per run, the `send-email` edge runtime reads one project id, and every harness helper resolves one E2E project. That makes it a multi-server harness redesign (effort L, risk high), recorded below with its cost. Fixed waits are negligible (under 30 s in total). Seeding is cheap (each perm setup takes 1-6 s on CI).

**Primary recommendation:** first extend `e2e-timing.mjs` so that it reports phases and the critical path from `results.json` plus a config-derived graph. Then apply the LPT reorder of phases 2 and 3 (largest expected saving per unit of risk), then the admin session reuse and the identity-provider split if the baseline confirms they sit on the critical path. Finish with the Vitest environment split, the `expected_workers` fix and the todos.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Project scheduling (phases, workers, order) | Test harness: `tests/playwright.config.ts` | Playwright runner | Phases are derived from config edges; queue order is config order |
| Per-dataset state (settings row, rows by prefix) | Database (`app_settings` keyed by `project_id`) | Test setups (`setupFromTemplate`) | The settings row is per project; only one project is served per run |
| Served project | Frontend server process (`PUBLIC_PROJECT_ID` env, `hooks.server.ts:56`) | Wrapper (sets it on spawn) | Read once at process start; one value per Vite process |
| Run start and end (stack, IdP, dev server, restore) | Wrapper `tests/scripts/e2e-run.sh` | Supabase CLI | Owns the stack lifecycle and evidence files |
| Warm-up before the first spec | Global setup (`tests/global-setup.ts`) | Wrapper | The preflight already fetches `/` there; phase 197 designed `warmRoutes.ts` there |
| Unit-suite environment and pool | `apps/frontend/vitest.config.ts` | Turbo `test:unit` | Per-workspace Vitest config |
| Timing analysis | `tests/scripts/e2e-timing.mjs` | `results.json`, `devserver.log`, `heartbeat.log` | After-the-fact; never changes an outcome |

## Q1. The project dependency graph, its phases and its critical path

### Facts

- **Global workers:** `process.env.CI ? 1 : GITHUB_ACTIONS === 'true' ? 4 : ON_SLOW_HOST ? 3 : 6` [VERIFIED: tests/playwright.config.ts:1173]. The wrapper unsets `CI` [VERIFIED: e2e-run.sh:1268]. `ON_SLOW_HOST = E2E_SLOW_HOST === '1'` [VERIFIED: tests/tests/helpers/timeouts.ts].
- **Global `fullyParallel: true`** [VERIFIED: playwright.config.ts:1166]. 48 projects set `fullyParallel: false`, which makes a file's tests run in order in one worker while separate files still run in parallel. Two projects cap workers at 1: `perm-contestant-nominations` and `perm-candidate-editing` [VERIFIED: playwright.config.ts:363-366, with the documented reason that the specs change the project's locks, nomination shapes, answers and the Contestant App flag].
- **Perm chain:** `PERM_CHAIN` holds 28 datasets [VERIFIED: :331-367 region]. `dataTriad` makes `data-setup-<n>` (depending on the previous spec project, or on `PERM_CHAIN_ANCHOR` for the first), `data-teardown-<n>` and the spec project `<n>` (`fullyParallel: false`) [VERIFIED: :201-232]. The anchor lists 19 base leaves [VERIFIED: :310-330]. After `PERM_CHAIN_TAIL` come `data-setup-perm-analytics-tracking` → `voter-prefs-tracking` → {`data-setup-identity-provider`, `data-setup-admin-auth`} → {`contestant-identity-provider`, `admin-access`} → `perm-closed-project` (depends on every derived leaf) [VERIFIED: config code].
- **Totals:** 139 runtime projects (36 `data-setup-*`, 36 `data-teardown-*`). `_probes` is in the config but excluded by `--grep-invert @probe` [VERIFIED: graph script].
- **Playwright phase semantics:** `createPhasesTask` builds phases breadth-first. A teardown waits for the whole dependent closure of its setup. `createRunTestsTask` runs phases one after another and calls `dispatcher.stop()` after each, which shuts the phase's workers down [VERIFIED: node_modules/playwright/lib/runner/index.js:6502-6547, 6552-6585].
- **Queue order inside a phase:** the dispatcher picks `_findFirstJobToRun()`, the first queued group that fits [VERIFIED: index.js:5539-5553]. The queue is the phase's test groups in config project order [VERIFIED: index.js:6560-6569]. A `fullyParallel: false` file is one group; a parallel file contributes one group per test [VERIFIED: `createTestGroups`, index.js:2384+].

### The 66 scheduling phases (`E2E_SLOW_HOST=1`, as Playwright 1.63 builds them)

| Phase | Projects |
|-------|----------|
| 1 (4) | data-setup-base, storage-cleanup, auth-service-contract (+ `_probes`, which gets no tests from the gate's grep) |
| 2 (28) | auth-setup, performance, a11y-smoke, bank-auth, voter-journey*, eperm07-term-trigger, voter-pageview-only, voter-locale-prefix, cold-entry-dataroot, voter-dark-mode, voter-journey-mobile*, voter-alliance, voter-nominations, voter-results-redraw, voter-portrait-cache, invitation-contract*, candidate-mail*, invitation-landing*, contestant-email-registration*, contestant-code-registration*, contestant-password-recovery*, admin-account-flows*, admin-contestants*, admin-nomination-review*, contestant-entry-scan*, data-setup-passwordless-session, data-setup-contestant-journey, data-setup-entity-selection |
| 3 (7) | contestant-a11y-scan, client-error-reporting, cold-entry-dataroot-contestant, contestant-terms-gate-phone, contestant-entry-phone*, contestant-journey*, contestant-entity-selection* |
| 4-59 (1 each) | data-setup-perm-X, then perm-X*, for each of the 28 datasets in `PERM_CHAIN` order |
| 60 | data-setup-perm-analytics-tracking |
| 61 | voter-prefs-tracking* |
| 62 | data-setup-identity-provider, data-setup-admin-auth |
| 63 | contestant-identity-provider (file-level `mode: 'default'`, so it is serial), admin-access* |
| 64-65 | data-setup-perm-closed-project, perm-closed-project* |
| 66 (36) | every `data-teardown-*` |

(\* = `fullyParallel: false`.) The CI timeline matches this exactly. Phase 3 starts only after the last phase-2 project ends (634 → 640 s), and every teardown runs at the end (2160-2185 s) [VERIFIED: CI log 48626024304].

### Critical path

Because phases are barriers, the critical path is the **sum over the 66 phases of each phase's makespan**. It is not a longest dependency chain. Inside a phase, the makespan is max(the longest serial group, the phase's work divided by the workers), plus the queue-order delay before the longest group starts. The phase-graph chain is:

`data-setup-base → [phase 2 straggler: admin-contestants / admin-nomination-review] → [phase 3 straggler: contestant-entity-selection] → 28 × (data-setup-perm-X → perm-X) → data-setup-perm-analytics-tracking → voter-prefs-tracking → data-setup-identity-provider → contestant-identity-provider → data-setup-perm-closed-project → perm-closed-project → teardowns`

On CI (run 48626024304) the stragglers were:
- Phase 2 ended with `admin-contestants` (293→632 s, 46 tests, one serial file) and `admin-nomination-review` (317→634 s), which started about 5 minutes late because they are queued last.
- Phase 3 ended with `contestant-entity-selection` (708→904 s), which started 68 s into the phase.
- In the chain, the four large perm projects took 740 s on one worker.
- Phase 63 ended with `contestant-identity-provider` (207 s, one worker).

### Load-bearing edges and those that might relax

| Edge / serialisation | Load-bearing? | Evidence |
|---|---|---|
| perm setup N+1 → perm spec N | **Yes** | Each setup REPLACEs the one `app_settings` row of the E2E project (`setupFromTemplate.ts` step 3, `replaceAppSettings`) and pre-clears `test-` and `e2e-perm-` rows (`extraTeardownPrefix`, e.g. `perm-hide-hero.setup.ts`) |
| first perm setup → `PERM_CHAIN_ANCHOR` (19 base leaves) | **Yes** | The config's docblock gives a reason per leaf (settings row, the `test-` pre-clear deleting reserved rows) [playwright.config.ts:244-309] |
| `data-setup-identity-provider` / `data-setup-admin-auth` → `voter-prefs-tracking` | **Yes** | `perm-access-disable` sets `access.underMaintenance`, so the admin pages would render `MaintenancePage` [config comment at :962] |
| `contestant-entry-phone` → `contestant-entry-scan` | **Yes** | Both reserve the same two candidates (anchor docblock) |
| `workers: 1` on perm-contestant-nominations / perm-candidate-editing | **Yes, as written** | Project-wide locks, nomination shapes, the Contestant App flag (config :363-366) |
| `fullyParallel: false` on perm-unnominated-entities (53 tests, 1 file) | **Probably yes** | "Every test begins with a state step that writes … the nominations lock" (spec header). The lock is project-wide, and three entities are shared across tests |
| `mode: 'default'` on contestant-identity-provider | **Partly** | Only the "both entity types" describe writes the settings row (spec :81-82). The other describes need a per-describe review before they could run in parallel |
| Phase-2 project **order** | **No**: it carries no edge, only queue order | Dispatcher index.js:5539 |

### Can perm datasets get their own project and run in parallel?

The database side is ready, because `app_settings` is keyed by `project_id` [CITED: CONTEXT integration points; `apps/supabase/supabase/schema/106-app-settings.sql`]. Everything else serves exactly one project per run:

1. **Server:** `SERVED_PROJECT_ID = constants.PUBLIC_PROJECT_ID` [VERIFIED: apps/frontend/src/hooks.server.ts:56]. The adapter resolves `constants.PUBLIC_PROJECT_ID` [VERIFIED: supabaseAdapter.ts:30], which comes from the process environment through `defineEnvVars` (read at run time, per process) [VERIFIED: apps/frontend/src/env.ts, vite.projectIdEnv.ts]. **A second project needs a second Vite process.** Two Vite dev servers in one checkout would share `.svelte-kit/` and `node_modules/.vite` (`clean` removes both [VERIFIED: apps/frontend/package.json `clean`]) unless each had its own `outDir` / `cacheDir`, a config change. A production build served twice is ruled out by the preflight's `/@fs` checkout proof (CLAUDE.md).
2. **Preflight:** `assertServedProject({ baseURL, expectedProjectId: resolveE2eProjectId() })` checks one base URL against one project [VERIFIED: tests/global-setup.ts:85]. It would have to check N servers.
3. **Harness:** `setupFromTemplate` calls `resolveE2eProjectId()` once, globally [VERIFIED: setupFromTemplate.ts]. The admin client, `registerAndStoreSession` and the analytics/IdP helpers all assume one project. Each would need a per-project parameter threaded through about 36 setups and 36 teardowns.
4. **Edge runtime:** the Edge file's `PUBLIC_PROJECT_ID` is the one `send-email` reads [VERIFIED: e2e-run.sh:40]. Only one edge runtime runs.
5. **CPU:** on a 4-CPU host, a second Vite process cold-compiles the whole app again and competes with 3 browser workers. On this host the gain is uncertain.

**Verdict:** effort L (several plans: wrapper multi-server, preflight per server, project id threaded through the harness, per-project baseURL for the perm projects, cacheDir/outDir split). Risk high: preflight trust model, edge `send-email`, CPU contention. Upper-bound saving on CI: the perm chain is 1278 s. Two parallel lanes would save at most about 8-10 min there, and less on this host because of CPU contention. **Record and defer, as CONTEXT directs.**

## Q2. Fixed waits (`tests/`, excluding `e2e-runs`)

| Site | Wait | Kind | Cost on a full run |
|------|------|------|--------------------|
| `tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts:652` | `page.waitForTimeout(500)` before the file chooser | Fixed sleep (hydration guess) | 11 call sites (fixture 3, contestant-journey 3, storage-cleanup 3, admin-contestants 1, act-as-locks 1): about 5.5 s |
| `tests/tests/specs/admin/admin-contestants.spec.ts:708` | `setTimeout(1000)` inside a `route` handler | **Deliberate**: slows a reload so a stale-version race is exercised | 1 s; must stay (test meaning) |
| `tests/tests/specs/voter/analytics-privacy.spec.ts:132` | 250 ms loop interval, until `arrived()` | Condition poll | Only adds up to 250 ms per wait |
| `tests/tests/utils/multiChoice.ts:99` | 50 ms poll in `pollEnabled` | Condition poll | Negligible |
| `tests/tests/utils/supabaseAdminClient.ts:504` | 250 ms poll (`LINK_WITNESS_POLL_INTERVAL_MS`, :79) | Condition poll | Negligible |
| `tests/tests/support/preflight.ts:102-130` | `sleep(pollIntervalMs)` | Preflight poll | Negligible |
| `toPass` intervals | client-error-reporting `intervals: [2_000]` (:192); contestant-journey / storage-cleanup `[500, 1000, 2000]` | Condition polls with coarse steps | Under 10 s in total |
| `settleNetworkIdle` (`helpers/settle.ts:48`) | `networkidle` (at least 500 ms quiet) | 11 call sites | About 6 s |

**Total fixed-wait cost: under 30 s on a full run.** This is not a speed lever. Replacing the 500 ms upload wait is still worth doing for the hydration todo, because the attribute it should await now exists (Q8).

## Q3. Repeated work

- **Seeding:** 36 setup projects. Nothing logs seed durations (no timers in `setupFromTemplate.ts` or the dev-seed writer). From the CI stamps, a perm setup takes 1-6 s (e.g. organization-editing 1096→1102 s) and base about 4 s. In total about 2 min of serial time on CI. **Not a lever**, beyond the fact that each setup is its own phase (worker restart; see Pitfall 3).
- **Teardown:** 36 teardowns, all in phase 66, about 25 s on CI. Not a lever.
- **UI sign-ins:**
  - `registerAndStoreSession` (UI sign-in through `signInFromCold`) is called in 4 perm setups plus auth/base helpers.
  - `storeEditorSessions` signs in each editor through the UI in 5 perm setups.
  - **`signInToAdminApp(page, personas.admin)` runs 63 times**: 34 in `admin-contestants.spec.ts` (28 tests) and 29 in `admin-nomination-review.spec.ts` (19 tests). Each is goto login → fill → submit → `expectAdminHome` [VERIFIED: fixtures/admin/adminContestants.fixture.ts:833-838].
  - These two specs are the phase-2 stragglers, so every second saved there shortens the run directly. Estimate: about 2-3 s per sign-in on CI, about 63 × 2.5 s ≈ 2.6 min of straggler time, split between two parallel serial projects, so about 1-1.5 min off phase 2 once LPT starts them first [ASSUMED estimate; measure the per-sign-in cost in the baseline traces].

## Q4. Wrapper overhead

**Start** (e2e-run.sh steps 1-6):
1. posture → heartbeat/sampler
2. `yarn db:start` (or `db:reset`)
3. link witness
4. readiness poll (2 s steps)
5. `tsx` resolves the project id
6. IdP preparation: JWKS server, mock issuer, `supabase functions serve identity-callback`, wait for the edge issuer in 2 s steps, edge→JWKS probe
7. `yarn dev:clean && yarn workspace @openvaa/frontend dev` (under `--no-watch`)
8. wait for the port (2 s steps)

On CI this whole start took about 18 s of the step's 2227 s, with Supabase already up [VERIFIED: CI log 19:18:49 ready → 19:19:01 Playwright start → 19:19:07 "Running 1018 tests"].

**There is no warm-up.** The only request before the first spec is the preflight's `fetch(baseURL)` of `/` [VERIFIED: global-setup.ts:16]. That compiles the root SSR path only, not the client modules. `dev:clean` wipes `node_modules/.vite`, so every run re-optimises the dependencies. Phase 197 measured that as one cold optimize, finished before the first request, with **no mid-run re-optimise reload** [CITED: .planning/workstreams/contestant-production/milestones/v2.18-phases/197-slow-first-route-load-fixed/197-DIAGNOSIS.md:264-265]. Cold first loads of `/contestant/login/email` and `/contestant` measured 7168 and 9075 ms [same file :256].

**End:** `restore_stack` runs `yarn db:stop` then `yarn db:start`, checks the edge container, OPTIONS on the four functions and the ports [VERIFIED: e2e-run.sh:1045-1097]. On CI: stop 6 s + start 12 s ≈ 19 s, twice per job (the main run and the consent-free run). CLAUDE.md gives about 30 s on this host.

**Would a warm-up help?** The design exists: `tests/tests/support/warmRoutes.ts`, called from `global-setup.ts` after both gates. It imports every `.svelte-kit/generated/client/nodes/*.js` and fetches the session-less entry documents [CITED: 197-DIAGNOSIS.md:242]. Expected effect on **wall time is small** (about 0 to 1 min): the cold transforms overlap with the first tests across workers, and a sequential warm-up adds its own seconds before the first test. Its value is moving cold work out of timed waits, which lowers the 7-9 s first-load risk against the 10 s budgets. **Recommendation:** take it only if the baseline's `e2e-timing.mjs` `ratioByPhase` / `devserver` first-request latencies show the 0-150 s window stretched. Otherwise record it as "under 1 min, not taken". The voter-journey cold-server todo does **not** depend on it (Q8).

## Q5. CI timings (`main.yaml`, green runs)

| Run | Branch | e2e-tests job | "Run E2E tests" step | Playwright | Tests |
|-----|--------|---------------|----------------------|-----------|-------|
| 48626024304 | ci-evidence/207-final-3 (2026-12-10) | 2476 s | 2227 s | 36.5 min | 1018 |
| 48484705573 | ci-evidence/207-final-2 (2026-12-10) | 3094 s | 2799 s | (log: about 2824 s span) | 1018 |
| 47701833484 | ci-evidence/akita-ship-wip-marker (2026-12-06) | 2214 s | 1931 s | 31.4 min | 750 |
| 46956838305 | ci-evidence/190.1.1-final (2026-12-02) | 1856 s | — | — | — |

[VERIFIED: `gh api repos/OpenVAA/voting-advice-application/actions/runs/{id}/jobs` and `/actions/jobs/{id}/logs`]

- **e2e-tests steps (48626024304):** Setup Yarn 28 s, Install playwright 32 s, Build all packages 25 s, Start Supabase 68 s, wiring guards 6 s, **Run E2E tests 2227 s**, consent-free analytics run 62 s, Stop Supabase 5 s.
- **Top jobs by duration (48626024304):**

| Job | Time |
|-----|------|
| e2e-tests | 2476 s |
| frontend-and-shared-module-validation | 573 s (of which "Run Frontend and shared module tests" 266 s) |
| e2e-visual | 319 s |
| docker-image-build | 198 s |
| sql-lint | 194 s |
| dev-seed-integration | 182 s |
| supabase-types-drift | 137 s |
| supabase-tests | 134 s (Start Supabase 90 s, pgTAP 18 s) |
| infra-validate | 101 s |

- **CI workers:** 4. The wrapper unsets `CI`, and `GITHUB_ACTIONS=true` selects 4 ("Running 1018 tests using 4 workers" in the log). CONTEXT's 1382-1415 s figure is older. Current CI E2E is 1931-2799 s, so CI variance is about ±20%.

## Q6. Unit suites

| Workspace | Config | Env | Pool / isolate | Test files | CI duration (48626024304) |
|-----------|--------|-----|----------------|-----------|---------------------------|
| apps/frontend | `apps/frontend/vitest.config.ts` (svelte plugin, many `$app/*` aliases) | **jsdom** default; 45 files override to `node` via `@vitest-environment node` | default (`forks`, `isolate: true` [VERIFIED: vitest 5.1.1 typings, plugin.d.*.ts:3767-3798]) | 450 (171 `*.svelte.test.ts`; 160 reference DOM/render) | **188.71 s, "environment 63%, tests 16%, import 14%"**: 420 passed, 1 skipped |
| packages/dev-seed | `export default {}` | node | default | 82 | 58.5 s (tests 65%) |
| packages/data | default | node | default | 49 | about 20 s |
| packages/app-shared | own config | node | default | 21 | about 16 s |
| apps/supabase | `environment: 'node'`, functions + scripts | node | default | 43 | about 10-14 s |
| others (core, matching, filters, llm, question-info, argument-condensation) | `{}` | node | default | 1-6 each | 1-7 s each |
| root `test:unit:tests` | `tests/vitest.config.ts` | node | default | 24 | 5.4 s |
| root `test:unit:infra` | `infra/vitest.config.ts` | node | default | 29 | small |
| scripts | `scripts/vitest.config.ts` (via the root `projects`) | node | default | 13 | small |

- `yarn test:unit` runs `assert:unit-coverage && turbo run test:unit && test:unit:tests && test:unit:infra`. Turbo's `test:unit` has `dependsOn: ["build"]` and `cache: false` [VERIFIED: turbo.json]. On CI, Turbo's test step took **3m53.6 s**, and the frontend's 188.7 s is its critical path [VERIFIED: CI log].
- **The expensive part is jsdom environment setup per file with isolation**: 63% of the frontend's cumulative time across about 405 jsdom files. About 245 of those files show no DOM use by a static grep [VERIFIED: grep counts; ASSUMED that grep absence means no DOM need, which a run decides].
- Vitest 5.1.1 supports inline `test.projects` with `extends: true` [VERIFIED: node_modules/vitest typings, `TestProjectInlineConfiguration`]. `environmentMatchGlobs` is not in the 5.1.1 typings, so it is removed and projects are the mechanism.
- **pgTAP:** `yarn workspace @openvaa/supabase test:db` = `supabase test db` over 85 `.sql` files in `apps/supabase/supabase/tests/`. CI: 18 s (after a 90 s stack start). Not a lever locally.

## Q7. The `expected_workers` bug

`tests/scripts/e2e-run.sh:1286` writes `echo "expected_workers=$( [ "${GITHUB_ACTIONS:-}" = true ] && echo 4 || echo 6 )"`. It ignores `WORKERS` (`--workers`, recorded separately at :1284) and `E2E_SLOW_HOST`; `E2E_SLOW_HOST` appears nowhere in e2e-run.sh [VERIFIED: grep]. **Confirmed live:** `tests/e2e-runs/250-baseline/env-posture.txt` reads `expected_workers=6` with `workers_override=none` on this `E2E_SLOW_HOST=1` host, where the config resolves 3 (read-only inspection). The fix mirrors the config's precedence (`CI` is already unset at :1268), with `--workers` winning (Code Examples). Add a `--self-test` case or a small vitest in `tests/tests/utils/` that keeps the shell mirror and `playwright.config.ts:1173` in step.

## Q8. The todos named in CONTEXT

| Todo | Live on this branch? | Evidence | Smallest fix |
|------|----------------------|----------|--------------|
| `2026-11-29-env-posture-expected-workers-ignores-override` | **Live** | e2e-run.sh:1286; baseline posture shows 6 | Q7 fix; move to completed with `resolves_phase: 250` |
| `2026-08-26-146-select-election-walk-path-nondeterministic` | **Live** | `tests/tests/fixtures/voter/voter-journey.fixture.ts:259-266` still clicks `options.first()` (an expand click when one option shows, then `first()`); `tests/tests/utils/selectElection.ts:4` still documents the coin flip; visual-regression pins Regional afterwards (`visual-regression.spec.ts:122,142`) | Pin step 7: pass an explicit election (default `/Regional/i` for the base dataset) and select it by name through `selectElectionByName` (selectElection.ts:19). Single-election perm callers (`perm-org-matching`, `perm-show-feedback-survey`, deployed smoke) keep the list-first branch. Projects to re-run: those using `answeredVoterPage` / `answerAndAdvanceToResults` (voter projects, `perm-org-matching`, `perm-show-feedback-survey`; visual opt-in). v2.20's change to this fixture is already in this base (`git diff HEAD origin/feat/voter-production-readiness -- …voter-journey.fixture.ts` is empty) |
| `2026-10-09-175-e2e-steps-that-work-around-a-missing-shared-step` | **Part 1 live, part 2 mostly done** | (1) `resultsPage.fixture.ts:169-172` still clicks the `entity-card-action` inside the card; three callers click the title (`organizationDetail.fixture.ts:75`, `voter-results-redraw.spec.ts:114-115/423`, `perm-show-feedback-survey.spec.ts`). (2) The profile fixture now waits on `data-entity-loaded` (`contestantProfilePage.fixture.ts:165-169`, product `+page.svelte:147,473`), so the nominations-block wait is gone. The remaining hydration workaround is `uploadPortrait`'s `waitForTimeout(500)` (:652) | (1) Let `openEntityDetailsForCard` click `card.getByTestId('entity-card-action').or(<ancestor wrapping link>)`, or click the card title (inside the anchor in both shapes), and re-point the three callers. The proof is the voter projects plus perm-organization-editing and perm-show-feedback-survey. (2) Replace the 500 ms wait with `await expectEntityLoaded()` (the attribute is set after hydration). `contestantPreviewPage.open()` waiting on the card is acceptable (store-filled), so leave it |
| `2026-10-09-175-local-storage-volume-holds-gigabytes-no-row-accounts-for` | **Unknown on this host** (the finding was on the operator's macOS VM) | Cannot be checked now (Docker is forbidden during the baseline) | After the baseline: run read-only `docker exec supabase_storage_openvaa-local du -sm /mnt` (or the volume path) and `select count(*), sum((metadata->>'size')::bigint) from storage.objects`, before and after the final full run. If the volume grows by about the 60-70 MB per run the todo records and the rows do not, file the reset/teardown orphan fix (its option 2 or 3) for phase 252/253. The todo's owner is "the operator", so do not clean anything |
| `2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server` | **Its own diagnosis says it is not a cold-server effect** | The 2026-10-11 rewrite names a host idle sleep that closed Vite's socket, then a client reload. The wrapper now holds `caffeinate -dimsu` (e2e-run.sh:1312-1318). The remaining items are a closed lid (a void-rule change, operator decision), serving without Vite's socket (option 5, a harness-posture change), and the category selection across a reload (a product question) | **A warm-up does not address it.** Recommend leaving it pending with a note: "checked in 250: not a cold-server effect; the remaining items need operator decisions." On this Linux host there is no `caffeinate`, but also no idle sleep |

## Speed-up candidates (ranked by saving per unit of risk)

Saving estimates scale CI-measured phase times. On this host (3 workers, slower) phase-2/3 effects are probably larger and the serial chain about the same or longer, so the baseline must confirm.

| # | Candidate | Mechanism | Est. saving (full run) | How estimated | Risk to test meaning | Files | Changed on v2.20 / v2.21 / akita since merge-base? |
|---|-----------|-----------|------------------------|---------------|---------------------|-------|-----------------------------------------------------|
| C1 | **LPT order in phases 2 and 3** | Reorder `BASE_PROJECTS` so the long serial groups come first in each phase's queue: admin-contestants, admin-nomination-review, contestant-entry-scan, admin-account-flows, contestant-email-registration, voter-journey before the parallel voter projects; contestant-entity-selection and contestant-entry-phone first in phase 3 | **2-4 min** (CI: phase 2 631 s → about 400-480 s; phase 3 264 s → about 200 s) | CI stamps: stragglers started at 293/317 s and 708 s; bound = max(longest serial group, work/workers) | **None**: same tests, same edges, same phase sets. Latent coupling between concurrent projects could surface, which would be a real defect | `tests/playwright.config.ts` | v2.20: 1 commit (`836744f95`, soft budget 136→139, already identical here); v2.21: none; akita: none |
| C2 | **Timing tooling** (prerequisite, not a saving) | Extend `e2e-timing.mjs`: per-project windows, phase makespans, critical path, utilisation, worker restarts (`max workerIndex+1`), slowest 30, pre-first-test and post-last-test spans | 0 | — | None | `tests/scripts/e2e-timing.mjs` (+ a graph emitter, see Pattern 1) | none / none / none |
| C3 | **Admin session reuse** in admin-contestants and admin-nomination-review | `signInToAdminApp` caches the persona's storage state per worker (first call signs in through the UI; later calls add the cookies and open the admin home, still asserting `expectAdminHome`) | **1-1.5 min** (after C1; these are the phase-2 critical groups) | 63 UI sign-ins × about 2-3 s, split over two parallel groups | **Low-medium**: the login page runs once per describe instead of per test (login coverage lives in admin-account-flows). Refresh-token rotation could invalidate a cached cookie, so key the cache by persona email and fall back to the UI on a non-home landing | `tests/tests/fixtures/admin/adminContestants.fixture.ts` (helper only; leave the specs untouched) | fixture: none on all three. **But** v2.21 adds a test to `admin-contestants.spec.ts` (`21c0f1978`) and v2.20 rewrites `adminLoginPage.fixture.ts` (`ca13dc73e`). Do not touch those two files |
| C4 | **Split the identity-provider tail** | Move the "both entity types registered with the provider" describe (the settings-row writer) into its own project after `contestant-identity-provider`; let the rest run with default parallel mode, if a per-describe review shows no shared identities | **1-2 min** (CI tail 207 s on one worker) | CI stamps 1925→2132 s | **Medium**: needs proof that describes do not share mock-IdP identities or users. Titles stay; the project name of the moved tests changes (record as a delta) | `tests/tests/specs/contestant/contestant-identity-provider.spec.ts`, `tests/playwright.config.ts` | none / none / none |
| C5 | **Frontend Vitest environment split** | `test.projects` in `apps/frontend/vitest.config.ts`: a `dom` project (jsdom) for `**/*.svelte.test.ts` plus the DOM-using files, a `node` project for the rest (`extends: true`) | **About 1-1.5 min off `yarn test:unit`** (and CI's frontend job) | 188.7 s × 63% environment × about 60% of jsdom files not needing it, spread over 4 workers [ASSUMED] | Low: a file that needs the DOM fails loudly under node and moves to `dom`. Isolation unchanged | `apps/frontend/vitest.config.ts` (+ maybe a list file) | none / none / none (v2.20 adds 14 new frontend test files, which the globs must place) |
| C6 | `expected_workers` fix | Q7 | 0 (correctness) | — | None | `tests/scripts/e2e-run.sh` | none / none / none |
| C7 | Warm-up before the first spec | `warmRoutes.ts` from global setup (197 design) | **0-1 min**; mainly flake headroom | 197: cold first loads 7-9 s; overlap with tests | None (no budget change) | `tests/global-setup.ts`, new `tests/tests/support/warmRoutes.ts` | none / none / none |
| C8 | Skip the closing restore where the stack is stopped next (CI) | `--no-restore` flag; CI use is phase 251 | About 0.3 min per run here; about 0.6 min per CI job (two runs) | restore.txt: stop 6 s + start 12 s on CI, about 30 s here | None for tests. The posture must record it; exit 9 semantics must stay for the default | `tests/scripts/e2e-run.sh` | none |
| C9 | Hydration-wait replacement in `uploadPortrait` | `expectEntityLoaded()` instead of 500 ms | About 5 s | 11 × 0.5 s | None (stronger condition) | `contestantProfilePage.fixture.ts` | none / none / none |
| D1 | Perm datasets in parallel via a project per dataset | Q1 verdict | ≤ 8-10 min on CI (theoretical) | perm chain 1278 s | High | wrapper, preflight, harness-wide | — **Defer** |
| D2 | Parallelise the four large perm projects inside their stage | Partition by entity; isolate the project-wide lock tests | ≤ about 8 min on CI (740 s on one worker → about 250 s at 3) | CI stamps | **High**: the config and spec headers document shared project-level locks and the settings flag | 4 perm spec sets + config | — **Defer**, with a spike recommended |
| D3 | Merge per-perm setup into its spec project | Removes 28 phase barriers and worker restarts | About 1-2 min | about 1-2 s restart per phase × 56 | Changes setup-test counts and titles (setups are tests): **not allowed** | — | — |
| D4 | More workers on this host | 4 instead of 3 | Likely small (70% of the run is single-worker) | — | Timeout risk on a 4-CPU host also running Vite and Supabase | — | Only if measured |

## Measured baseline (tests/e2e-runs/250-baseline, at 30234d9c7, this host, E2E_SLOW_HOST, 3 workers, --vite-debug)

> **For the orchestrator.** Fill from `node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-baseline` (extended per C2) and from `results.json`, `env-posture.txt`, `restore.txt`, `stdout.log`, `devserver.log`.

| Quantity | Value | Source |
|----------|-------|--------|
| Wrapper exit / void? | exit 0, not void | `wrapper-exit`, `VOID-host-suspend.txt` |
| Tests expected / unexpected / skipped / flaky | 1030 / 0 / 0 / 0 (green) | `env-posture.txt` observed_* |
| Playwright duration (observed_duration_ms) | 3 173 316 ms = 52.9 min (wrapper wall 12:24:28 → 13:18:00 = 53.5 min) | env-posture.txt |
| Wrapper start → first test start | 32 s | `started` vs the earliest `startTime` |
| Last test end → wrapper end (restore) | restore 16 s (db:stop 5 s, db:start 11 s) | restore.txt timings |
| Phase 1-2 makespan; phase-2 straggler and its start offset | 0 → 1001 s. Stragglers admin-contestants (start 490 s, span 507 s) and admin-nomination-review (start 519 s, span 482 s), both one worker; everything else in the phase ends by 777 s | per-project windows |
| Phase 3 makespan; straggler | 1003 → 1409 s; straggler contestant-entity-selection (308 s, one worker); contestant-a11y-scan 87 s before it | |
| 24 small perm stages total; mean per stage | 59 perm projects (setups + specs); 55 small ones span 297 s in total | |
| Large four perm projects (org-editing, unnominated, contestant-nominations, candidate-editing) | 177 + 151 + 535 + 161 = 1023 s, one worker each; perm window 1410 → 2727 s (≈ 22 min) | |
| voter-prefs-tracking; identity-provider tail; closed project; teardowns | voter-prefs-tracking 75 s; admin-access 79 s; contestant-identity-provider 285 s (2809 → 3094 s, one worker); tail to 3135 s | |
| Worker utilisation (Σ duration / (3 × wall)) overall and per window | 58 % overall (91.7 busy worker-min over 52.7 min). Time at concurrency 0/1/2/3: 1.2 / 28.2 / 6.5 / 16.9 min | |
| Worker processes started (max workerIndex + 1) | 152 | |
| Slowest 30 tests | see `/tmp` analysis; top: contestant-journey full 146 s, voter-journey full 68 s, ranking 53 s, 43 s; then a long tail of 36-42 s a11y and results-redraw tests | |
| Cold dev server: crawl-end offset, optimizer reloads, slowest first requests | _tbd_ | timing.json `devserver` |
| `signInToAdminApp` per-call cost (trace of one admin-contestants test) | _tbd_ | html report trace |
| Unit: Turbo per-workspace times; frontend Vitest Duration breakdown; pgTAP time | _tbd_ (run after the E2E baseline, never concurrently) | `yarn test:unit`, `yarn workspace @openvaa/supabase test:db` |
| Storage volume vs `storage.objects` (before and after) | _tbd_ | Q8 commands |

## Architecture Patterns

### System Architecture Diagram

```
e2e-run.sh ──► posture/heartbeat ──► yarn db:start ──► readiness poll ──► resolve E2E project id
     │                                                                          │
     │                          IdP prep (JWKS, mock issuer, functions serve) ◄─┘
     ▼
 dev server (dev:clean → vite dev, PUBLIC_PROJECT_ID=E2E) ──► port listening
     ▼
 playwright test ──► global-setup: preflight(/@fs) → served-project check → ensureProject [→ warm-up (C7)]
     ▼
 Phase 1 ─barrier─► Phase 2 (28 projects; queue order = config order; stragglers decide the end)
     ─barrier─► Phase 3 ─barrier─► [setup-perm-X ─barrier─► perm-X] × 28   (one worker busy)
     ─barrier─► analytics ─► IdP/admin-access ─► closed project ─► 36 teardowns
     ▼
 results.json / html ──► cleanup trap: stop dev server, IdP servers ──► restore (db:stop + db:start) ──► exit
     ▼
 e2e-timing.mjs (after the fact) ──► timing.json  [+ phases / critical path (C2)]
```

### Pattern 1: Derive phases from the config, timings from results.json
**What:** The JSON reporter's `config.projects` omits `dependencies` and `teardown` [VERIFIED: index.js:4072-4085]. Per-result `workerIndex`, `parallelIndex`, `startTime` and `duration` are present [VERIFIED: index.js:4193-4206]. So the graph must come from loading the config. Loading through tsx starts no browser or server: the config's top-level code only runs its guards, reads files, and `runAddressTag` writes an env var.
**When:** In C2, as a small `tests/scripts/e2e-project-graph.ts` that prints `{name, deps, teardown, workers, fullyParallel}` JSON, which `e2e-timing.mjs --graph <file>` consumes. The phase builder mirrors index.js:6502-6547 (the code is in Code Examples).

### Pattern 2: LPT ordering by config position
**What:** Inside a phase, put the longest `fullyParallel: false` single-file projects first in the config array. Edges and the anchor list stay the same.
**Guard:** add a config-load check, in the style of the file's existing guards, that a named list of "long serial" projects precedes the parallel voter projects. Then a later edit cannot quietly undo the order.

### Anti-Patterns to Avoid
- **Raising workers to beat a single-worker chain:** 70% of the run is single-worker; more workers add contention.
- **Moving a project to an earlier phase by deleting an edge** without a written state proof: every anchor entry has a documented reason.
- **Removing `dev:clean` to keep a warm cache:** phase 197 tied the forced re-optimize to `dev:clean`, and stale `.svelte-kit` output is a flake source. Warm up after a clean start instead.
- **Fixed sleeps as warm-up:** await conditions (responses), as the preflight does.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Phase computation | Your own guess at Playwright's scheduler | A mirror of `createPhasesTask` (index.js:6502) over the loaded config | The teardown-closure rule puts all 36 teardowns in the last phase, which is easy to get wrong |
| Per-environment Vitest split | Docblock edits on about 245 files | `test.projects` with `extends: true` | Avoids touching files that v2.20 and v2.21 edit |
| Admin session caching | Custom cookie minting through the Supabase API | Playwright `context.storageState()` / `addCookies` from a real UI sign-in | Keeps the cookie shape the app writes (`@supabase/ssr` chunked cookies) |
| Timing analysis | A new tool | Extend `e2e-timing.mjs` (CONTEXT) | Locked decision |

## Common Pitfalls

### Pitfall 1: Reorder exposes latent cross-project coupling
**What goes wrong:** two phase-2 projects that never overlapped now overlap and race on shared reserved rows or on the settings row (for example `candidate-mail` writes translation-override keys into `app_settings` by read-modify-write).
**How to avoid:** before reordering, list the phase-2 projects that write `app_settings` or project-wide state (candidate-mail; admin-nomination-review's project-wide queue). Then run phase 2 in full (via the anchor projects) twice.
**Warning signs:** red tests in candidate-mail or the admin specs only under the new order.

### Pitfall 2: Proof runs that pull the whole chain
Any `--project` of a perm spec, `admin-access` or `contestant-identity-provider` pulls its whole dependency closure, which is full-suite time [config comment :962]. Plan the targeted runs knowing that a perm-touching change costs about 35-40 min per proof run.

### Pitfall 3: Phase barriers kill workers
`dispatcher.stop()` after every phase means a new worker process and a new browser for each of the 66 phases. Do not count on worker-scoped fixtures surviving across perm stages, and in C3 cache per test file or describe, not per process lifetime.

### Pitfall 4: The baseline is CPU-sensitive
Never run unit suites, builds or Docker commands during an E2E baseline or final run on this 4-CPU host. Compare saving only against a run with the same `E2E_SLOW_HOST=1`, `--no-watch`, `--vite-debug` posture. CI variance is about ±20% run to run (1931-2799 s), so one run per arm says little at small deltas. Claim only savings well above that noise, or repeat.

### Pitfall 5: Test-count and title deltas from project moves
C4 changes the project name of moved tests, and `e2e-spec-verdict` / title pins may key on `[project] › file › title`. Record each as a delta.

## Code Examples

### `expected_workers` (e2e-run.sh around :1286)
```bash
# The worker count tests/playwright.config.ts resolves with CI unset (see its `workers`): GitHub Actions 4, E2E_SLOW_HOST=1 3, otherwise 6.
config_workers() {
  if [ "${GITHUB_ACTIONS:-}" = true ]; then echo 4
  elif [ "${E2E_SLOW_HOST:-}" = 1 ]; then echo 3
  else echo 6
  fi
}
echo "expected_workers=${WORKERS:-$(config_workers)}"
```

### Phase builder (mirror of Playwright 1.63 `createPhasesTask`)
```js
// Source: node_modules/playwright/lib/runner/index.js:6502-6547
function phasesOf(projects) { // [{ name, deps: string[], teardown?: string }]
  const tdSetups = new Map();
  for (const p of projects) if (p.teardown) tdSetups.set(p.teardown, [...(tdSetups.get(p.teardown) ?? []), p.name]);
  const closure = (setups) => { const out = new Set(); let grew = true;
    while (grew) { grew = false; for (const p of projects)
      if (!out.has(p.name) && p.deps.some((d) => setups.includes(d) || out.has(d))) { out.add(p.name); grew = true; } }
    return out; };
  const extra = new Map([...tdSetups].map(([td, s]) => { const c = closure(s); c.delete(td); return [td, [...c]]; }));
  const done = new Set(); const phases = [];
  while (done.size < projects.length) {
    const ph = projects.filter((p) => !done.has(p.name) && [...p.deps, ...(extra.get(p.name) ?? [])].every((d) => done.has(d)));
    if (!ph.length) break; ph.forEach((p) => done.add(p.name)); phases.push(ph.map((p) => p.name));
  }
  return phases;
}
```

### Frontend Vitest split (shape)
```ts
// apps/frontend/vitest.config.ts — test block
test: {
  globals: true,
  projects: [
    { extends: true, test: { name: 'dom', environment: 'jsdom', include: DOM_TEST_GLOBS } },
    { extends: true, test: { name: 'node', environment: 'node', include: ['src/**/*.test.ts', '*.test.ts', 'tools/**/*.test.ts', 'scripts/**/*.test.ts'], exclude: DOM_TEST_GLOBS } }
  ]
}
```
Files with a `@vitest-environment` docblock keep it: the docblock overrides the project environment [ASSUMED: standard Vitest behaviour, verify with one run].

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `environmentMatchGlobs` / `workspace` file | `test.projects` inline with `extends` | Vitest 3 deprecation, removed by 5.x (absent from 5.1.1 typings) | Use projects for the env split |
| CI E2E about 1400 s (CONTEXT figure) | 1931-2799 s at 1018 tests | Suite growth through v2.18 | Recalibrate expectations |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | A UI admin sign-in costs about 2-3 s on CI and more here | Q3, C3 | C3's saving is smaller; measure from a trace first |
| A2 | About 245 frontend test files need no DOM (static grep) | Q6, C5 | Fewer files move to node, so a smaller saving |
| A3 | A `@vitest-environment` docblock overrides a project's environment in Vitest 5.1.1 | Code Examples | The 45 node-docblock files might need explicit placement |
| A4 | Saving ranges scale from CI timings to this host | Candidates | Host numbers come from the baseline; re-rank then |
| A5 | contestant-identity-provider's non-matrix describes share no mutable identity state | C4 | C4 is not safe; leave it serial |
| A6 | A warm-up's net wall-time effect is about 0-1 min | Q4, C7 | Could be negative (adds serial seconds); measure |

## Open Questions (RESOLVED)

1. **Does LPT expose a coupling in phase 2?** Known: projects in phase 2 already run concurrently today; only the timing shifts. Recommendation: two runs of the anchor set after C1. **RESOLVED:** plan 250-03 makes one anchor-set run (`perm-1e1cg1co`) and plan 250-06's full run is the second run under the new order; a second ~24 min anchor run would add no coverage the full run lacks.
2. **How long is a cached-session admin test against the UI sign-in path?** Recommendation: time one test both ways in a one-project run before committing C3. **RESOLVED:** plan 250-05 Task 1 times both paths before the change and gates it on a ≥ 30 s projected saving.
3. **Is the storage volume growing on this host?** Recommendation: measure around the final run (Q8). **RESOLVED:** plan 250-06 Task 2 (before) and Task 3 (after).
4. **What is a worker restart's cost per phase here?** `max workerIndex` from the baseline gives the restart count. Divide the gaps between consecutive perm phases to price D3 (which stays deferred whatever the price). **RESOLVED:** the baseline started 152 worker processes; plan 250-01 prices the restarts in 250-MEASUREMENT.md.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | all | ✓ | v24.21.0 | — |
| Playwright | E2E | ✓ | 1.63.0 | — |
| Vitest | unit | ✓ | 5.1.1 | — |
| Vite | dev server | ✓ | 8.3.8 | — |
| Docker | Supabase, storage check | ✓ (CLI 29.9.3; daemon started by `openvaa-stack-up`) | 29.9.3 | — |
| gh | CI timings | ✓ | 2.89.0 | — |
| python3 | wrapper JWKS server | ✓ | 3.13.18 | — |
| CPUs | posture | 4 | — | — |
| vitest.dev docs | research | ✗ (host not in the session's allowed network domains) | — | Installed typings were used instead |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Playwright 1.63 (E2E), Vitest 5.1.1 (unit), pgTAP via `supabase test db` |
| Config file | `tests/playwright.config.ts`, `apps/frontend/vitest.config.ts`, `tests/vitest.config.ts` |
| Quick run command | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>`; `yarn test:unit:tests` |
| Full suite command | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --vite-debug`; `yarn test:unit` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SC-1 | Timing report has phases, critical path, utilisation | unit + script run | `node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-baseline`; a vitest over a fixture results.json in `tests/tests/utils/` | ❌ Wave 0 (test for the extended analysis) |
| SC-2/C1 | LPT order holds; phase sets unchanged | config-load guard + full run | `npx playwright test -c tests/playwright.config.ts --list` (cheap; only when no run is in flight) + final full run | ❌ guard to add |
| SC-3 | Full run green, same titles + deltas, faster | e2e | full-suite command; `node tests/scripts/e2e-spec-verdict.mjs` / `e2e-report.mjs` against the baseline | ✅ |
| SC-4 | expected_workers honours overrides | shell self-test or vitest | `tests/scripts/e2e-run.sh --self-test` (new case) or `yarn test:unit:tests` | ❌ Wave 0 |
| SC-5 (walk pin) | Landing election deterministic | e2e | `--project voter-journey`, `--project voter-results-redraw`, `--project perm-show-feedback-survey` (chain: full time) | ✅ specs exist |
| SC-5 (card action) | `openEntityDetailsForCard` opens a card without subcards | e2e | `--project voter-results-redraw`; `--project perm-organization-editing` | ✅ |
| C5 | Frontend unit suite green under the split | unit | `yarn workspace @openvaa/frontend test:unit` | ✅ |

### Sampling Rate
- **Per task commit:** the targeted `--project` run(s) of touched projects; `yarn test:unit:tests` for script changes.
- **Per plan:** one targeted green run per affected project after the last code commit, plus count/title deltas.
- **Phase gate:** one complete full run, green, against `250-baseline`, with the saving stated in minutes.

### Wave 0 Gaps
- [ ] The graph emitter plus the `e2e-timing.mjs` extension, and its unit test over a small fixture `results.json`
- [ ] The `expected_workers` mirror test (self-test case or vitest)
- [ ] The LPT order guard in `playwright.config.ts`

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | indirect (C3 caches sessions in test fixtures only) | Real UI sign-in once; storage state kept under `tests/playwright/.auth/` (gitignored) |
| V3 Session Management | indirect | No product change; the cache is keyed by persona email and dropped per describe |
| V4 Access Control | no | — |
| V5 Input Validation | no (test harness) | — |
| V6 Cryptography | no | — |

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Stack keys leaking into run evidence | Information disclosure | Keep every new wrapper command's output through `withhold-stack-keys.mjs`, as `db:start` / restore already do |
| A wider Vitest env split silently running DOM tests in node | Tampering with test meaning | A file that needs the DOM fails loudly; no `try/catch`, no skips |

## Sources

### Primary (HIGH confidence)
- `node_modules/playwright/lib/runner/index.js` (1.63.0): `createPhasesTask` 6502-6547, `createRunTestsTask` 6552-6585, `_findFirstJobToRun` 5539-5553, `createTestGroups` 2384+, JSON reporter 4044-4255
- `tests/playwright.config.ts`, `tests/scripts/e2e-run.sh`, `tests/global-setup.ts`, `tests/tests/setup/shared/*.ts`, `tests/tests/setup/perm/*`, specs and fixtures named above
- `node_modules/vitest` 5.1.1 typings (`projects`, `extends`, `environment`, `isolate`, `pool`)
- GitHub Actions API: runs 48626024304, 48484705573, 47701833484, 46956838305 (jobs and logs)

### Secondary (MEDIUM confidence)
- Phase 197 diagnosis (`197-DIAGNOSIS.md`): cold-load numbers and the warm-up design

### Tertiary (LOW confidence)
- Saving estimates for this host (scaled from CI), pending the baseline

## Metadata

**Confidence breakdown:**
- Scheduling model and critical path: HIGH (source + CI timeline agree exactly)
- Candidate savings: MEDIUM on CI, LOW-MEDIUM on this host until the baseline is filled
- Unit-suite levers: MEDIUM (CI breakdown measured; file classification assumed)

**Research date:** 2026-12-13
**Valid until:** 2027-01-12, or until `tests/playwright.config.ts` or the Playwright version changes
