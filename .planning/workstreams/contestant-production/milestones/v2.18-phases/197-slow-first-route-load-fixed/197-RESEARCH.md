# Phase 197: Slow First Route Load Fixed - Research

**Researched:** 2026-11-28
**Domain:** E2E harness and Vite dev-server cold-start behaviour (SvelteKit 2.70 / Vite 8.3 / Playwright 1.63), intermittent-failure diagnosis
**Confidence:** MEDIUM. The record and the mechanisms are verified from the repository and the installed sources. The root cause is **not known**, and finding it is this phase's work.

## Summary

The defect has been chased since Phase 176 (todo `2026-11-01-e2e-intermittent-slow-first-route-load.md`, debug sessions `slow-first-route-load-179-1-66.md`, `172-closing-run-red-on-slow-host.md`, resolved `admin-email-sent-devserver-stall.md`, and the merged todo `candidate-journey-135-intermittent.md`). Read together, the record is **not one defect**. It mixes at least five classes, and two of them are already closed in this tree:

1. **Browser-held request** (Chromium strands a request that starts while `page.unroute()` sends `Fetch.disable`). Fixed by `b64c1cf18` (`tests/tests/utils/endableRoute.ts`, ESLint ban on `unroute`). Both are in HEAD. `179.1-39-green`'s "client module `nodes/52.js` never answered" and `179.1-89`'s "76 client-module requests never answered" have this signature but were recorded before the fix.
2. **The sign-in click returned before its post was answered** (a same-document `history.replaceState` released it). Plan 189.1.1-22 re-budgeted it to `SIGN_IN_REDIRECT_TIMEOUT` = 30 s. That is a timeout raise, already in HEAD, and it can hide the slowness this phase must name.
3. **A host-wide slowdown from outside the suite** (`179.1-66-final`, `179.1-33-close`, `179.1-09-held`: every test slower, database-only ones too, late heartbeat). The 179.1-66 session concluded it was "no defect of the tree" and left the source unconfirmed. Its remedy, a 5 s `host-state.log` recorder in `e2e-run.sh`, **is not in this tree**: it was on a line of history that is not an ancestor of HEAD (`git grep host-state HEAD` finds nothing).
4. **A cold first load of a route on a freshly cleaned dev server.** This is the class the phase is named for. It has never been measured. Every wrapper run starts with `yarn dev:clean`, which wipes `apps/frontend/.svelte-kit` and `node_modules/.vite`, so every run starts with no dependency pre-bundle and no transform cache. No `server.warmup` and no `optimizeDeps` setting exists in `apps/frontend/vite.config.ts`. The preflight warms only `/`.
5. **A client that takes 4 to 12 s to draw a page whose data it already has** (`179.1-47-close`: no request pending, slowest 470 ms). This is renderer starvation or a client defect, unexplained.

The phase runs on the 4-CPU cloud box under `E2E_SLOW_HOST=1` (3 workers, 180 s ceiling, about 38 to 42 min per full run). **No record of this defect on the cloud box exists.** The cloud full run `191-06-full` was green, 742/742. The only cloud datum is the measurement behind PR #909: at 6 workers this box "pushed the load average past 27 and timed out the 10 s readiness waits" (`tests/playwright.config.ts` comment). This matters for the negative control. The failure has to be **provoked** under a stressor that is chosen and justified, because waiting for a natural recurrence at 1 in 5 to 10 runs, at 40 min a run, is not a plan.

**Primary recommendation:** First instrument: restore the in-run host sampler (with Linux PSI), turn on Vite's `vite:time`/`vite:deps` debug output, and log every reopen made by `signInFromCold`. Then measure the cold-start profile on this box. Then provoke the failure with a cold-start burst control and name the cause by discriminating between the five classes above, using the signatures in § Diagnosis decision tree. Fix only what that names. Prove the fix by reverting it under the same control. Close with N = 3 consecutive green full runs, fixed in the plan before the first one starts.

## Project Constraints (from CLAUDE.md)

- **E2E Hard Rule (cardinal):** no known-flaky exemptions; a "did not run" test is a failure; no retry-until-green, no skip. A failing test blocks the plan.
- **Void runs:** a void run (wrapper exit 8, `VOID-host-suspend.txt`) is neither pass nor fail. Make it again under a new `--run-dir` and keep the old directory. Void is decided by the marker alone, never by judgement ("the host was probably busy" is not a void). **This phase must not introduce a judgement-based void.** A new void class (for example "contended host") would change this CLAUDE.md rule, and only the operator can decide that.
- **Targeted vs full (operator ruling 2026-11-09):** within a plan, use one-project runs (each new or rewritten test red first, then green) plus one targeted green run per affected project after the last code commit. The wrapper keeps only its last `--project`. Each plan records test-count deltas and title pins against the last full run. The phase's final plan makes the complete full-suite run(s). This phase's success criterion 3 asks for **several consecutive** full runs, which is an explicit phase-level exception the roadmap grants. Set N in the plan before the first run.
- **Full E2E on this box:** `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`. Run `openvaa-stack-up` first. Docker is not started at boot.
- **Comment hygiene:** comments describe the code as it is. No history ("used to", "after the fix"), no `.planning/` paths, plan numbers or D-ids; at most `see phase 197`. Applies to `tests/` and `apps/`.
- **Never commit secrets.** `devserver.log` with `DEBUG` output must not leak keys. The wrapper already avoids `yarn dev`'s stack-key print by using `_dev:concurrent` / `--no-watch`.
- **Code review checklist** (`.agents/code-review-checklist.md`) applies to every touched file.
- **Roadmap standing rules:** a guard or check counts only once it has been seen failing (negative control). Every other phase's closing full run waits for this phase.
- **Success criterion 4:** no timeout raised and no retry added *as the fix*. The todo is closed on that record.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PERF-05 | The intermittent slow first route load that turns full E2E runs red has a named root cause and a fix shown by a negative control (`2026-11-01-e2e-intermittent-slow-first-route-load.md`) | § Prior record (what is already known and closed), § Diagnosis decision tree (signatures that name a cause), § Instrumentation, § Negative control design, § Fix catalogue, § Validation Architecture (judging the consecutive full runs) |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Run orchestration, host sampling, void decision | E2E harness (`tests/scripts/e2e-run.sh`) | — | The wrapper owns the dev server's life, the heartbeat and the run directory. Sampling belongs beside the heartbeat. |
| Cold transform / dependency pre-bundle | Frontend dev server (Vite 8 in `apps/frontend`) | — | On-demand transforms and the dep optimizer exist only in dev. A production build has none. |
| Warm-up before specs (if chosen) | E2E harness (wrapper or `tests/global-setup.ts`) | Dev server (`server.warmup` in `vite.config.ts`) | The harness decides when specs start. `server.warmup` is fire-and-forget and cannot tell the harness it has finished. |
| Readiness waits, sign-in helper | Test fixtures (`tests/tests/fixtures/**`, `setup/shared/registerAndStoreSession.ts`) | — | This is where failures surface. They must not be "fixed" by budget here (criterion 4). |
| Protected first load (`GET /contestant`) server work | Frontend server (`hooks.server.ts`, protected layout load) | Supabase Auth (GoTrue in Docker) | `safeGetSession`/`getUser` is a round trip to the auth container. Phase 198 changes this path (PERF-03). |
| Post-run analysis (duration ratios, first-request latency) | Harness scripts (`tests/scripts/*.mjs`) | — | Derived after the fact, as with `e2e-evidence.mjs`, so a bug in it cannot change a verdict. |

## Prior Record (read before planning anything)

All [VERIFIED: repository read, this session].

| Source | What it establishes |
|---|---|
| `.planning/todos/pending/2026-11-01-e2e-intermittent-slow-first-route-load.md` | 8 red runs (Mac, 14 cores) plus measurements. Raising the wait (`dd7450857`) did not cure it. It does not reproduce on demand. One-project runs pass. Load alone (peaks 38 to 83) left runs green. `quiet-6` was a different defect (Icon race, fixed 179.1-44). The `--no-watch` comparison was inconclusive. "Done when: the cause is measured, a fix is committed, and full runs under held load are green." Its § What to do: (1) sample load during runs, (2) measure time to a route's first answer with and without heavy outside processes, (3) then warm routes, lower cold-start parallelism, or fix what the measurement shows; "do not raise another wait without a measurement behind it". |
| `.planning/debug/slow-first-route-load-179-1-66.md` | The host-wide class. CPU busy loops at the suite's priority (up to 42 loops), loops above its priority, a 6 GiB memory hog and thermal throttling were all tried and **none reproduced the 3 to 4x stretch**. Vite used at most 0.8 core while the browsers used 4 to 6. On 14 cores the suite alone keeps the host about 95 % busy in its cold phase, with no headroom. The ratio-by-phase method (median duration ratio against a reference run, in the first 150 s and after) separates the classes. The operator's remedies were harness or policy: record, refuse to start, void on contention, fewer workers. |
| `.planning/debug/172-closing-run-red-on-slow-host.md` | A sleep, not slowness, caused the run. That produced the heartbeat and void machinery. Useful facts: greens' `devserver.log` holds exactly one "Forced re-optimization" line and no "optimized dependencies changed" / "page reload"; on cold starts after a production build the Paraglide recompile takes 27 to 31 s before Vite is ready; `yarn dev` runs `dev:clean`, so the Vite cache is always cold; a trace entry with status -1 and no failure text is what a document leaves when the page navigates away, **not** a stall signature. |
| `.planning/debug/resolved/admin-email-sent-devserver-stall.md` | **The method to copy.** A never-answered module request was traced to the `unroute` → `Fetch.disable` window. It was proven by a standalone repro (3 to 20 stranded per 1000 iterations with unroute, 0 with the fix), plus revert-and-reconfirm at the mechanism level, plus one full green run. On a new occurrence: "compare the trace's stuck request against every route/unroute window before suspecting the dev server." |
| `.planning/todos/completed/candidate-journey-135-intermittent.md` | 2026-08-28 step-13.5 `waitForURL` timeout. The unconfirmed suspect was `appContext`/`inheritContextMembers`. Merged into the open todo. |
| 189.1.1-21/22 (deployment workstream) | The sign-in helper's 10 s wait ran out because the click was released by a same-document navigation before the post's 303. This was reproduced under a scratch route hold, and the fix raised the budget to 3 × `slowPage`. All 21 client-nav URL waits were swept the same way. **Technique to reuse:** a scratch `page.route` that holds one named request for a fixed time reproduces a readiness-wait failure deterministically. |
| 189.1.1 `deferred-items.md` | `contestant-journey` took 43 to 103 s on one source within an hour on a loaded Mac. The cause was read from load snapshots, not reproduced. |
| `tests/playwright.config.ts`, `timeouts.ts` | `E2E_SLOW_HOST=1` → 3 workers and `testMax` 180 s. "On a 4-CPU cloud container 6 workers pushed the load average past 27 and timed out the 10 s readiness waits, while 3 ran the full suite green." Traces are `retain-on-failure` on this box (no `GITHUB_ACTIONS`). The recorder costs about 350 ms per results render, and about a third of a full run on a 4-vCPU runner. |
| `contestantLoginPage.fixture.ts` `signInFromCold` | **An existing retry:** it opens the sign-in screen up to `COLD_SIGN_IN_ATTEMPTS = 3` times, each with a 10 s wait, "a backend that is still starting can keep it there". This masks cold-start slowness today and records nothing when it fires. |
| deploy repo `191-06-SUMMARY.md` (read-only) | Cloud box full run, `E2E_SLOW_HOST=1`, 3 workers: 742/742 in 37.9 min, exit 0. |

**Current listing on HEAD `a155d6fc6`:** `npx playwright test -c tests/playwright.config.ts tests --grep-invert @probe --list` → **750 tests in 140 files** [VERIFIED: run this session]. This is the count a full run must execute.

## Standard Stack

No new package. Everything needed is installed and verified in `node_modules`:

| Tool | Version | Purpose | Source |
|---|---|---|---|
| vite | 8.3.1 | dev server; `server.warmup`, `optimizeDeps.*`, `DEBUG=vite:*` | [VERIFIED: node_modules/vite/package.json] |
| @sveltejs/kit | 2.70.3 | sets `optimizeDeps.entries` = every `src/routes/**/+*.{svelte,js,ts}` except `+*server.*` | [VERIFIED: node_modules/@sveltejs/kit/src/exports/vite/index.js:350] |
| @sveltejs/vite-plugin-svelte | 7.3.1 | Svelte compile in the transform pipeline | [VERIFIED] |
| @playwright/test | 1.63.0 | traces (request start/end, console), `--workers` CLI override | [VERIFIED] |
| Linux PSI | kernel | `/proc/pressure/{cpu,memory,io}`: separates CPU, memory and IO stall time. **Present on this box.** | [VERIFIED: cat /proc/pressure/* this session] |
| vmstat | procps | run-queue, swap and IO per interval | [VERIFIED: /usr/bin/vmstat] |

`pidstat`, `mpstat` and `sar` are **absent**. Use `ps -Ao pcpu,pid,comm` (as `host_snapshot` already does) plus `/proc/<pid>/stat` deltas for per-process CPU.

## Package Legitimacy Audit

No external package is installed by this phase. Slopcheck was not run because there is nothing to check. If a plan proposes a package, add it here and gate it behind `checkpoint:human-verify`.

## Architecture Patterns

### System Architecture Diagram (where a first route load can stall)

```
e2e-run.sh ──► dev:clean (wipes .svelte-kit + node_modules/.vite)
     │           └─► vite dev  ──► [listen]  (Paraglide compile, kit sync, dep SCAN of all route entries)
     │                               │
     │  wait for LISTEN ◄────────────┘
     ▼
playwright globalSetup ──► preflight GET /  and /@fs probe   (warms only "/" and its graph)
     ▼
3 workers start at once ─► data-setup-*, auth-setup (registerAndStoreSession → signInFromCold),
                           voter leaves, admin setup … each the FIRST to ask for its route
     │
     ├─► Chromium ── request ──► [Playwright interception?  route/unroute window → held forever: class 1]
     │                    │
     │                    ▼
     │        Vite middleware ─► SSR: transform the route's module graph on demand (single Node thread)
     │                    │         └─► hooks.server.ts → safeGetSession → GoTrue (Docker)  [Phase 198 path]
     │                    ├─► client modules: transform on demand; optimized deps HELD until the
     │                    │      cold-start "static imports crawl" ends (holdUntilCrawlEnd=true)   [class 4]
     │                    └─► late dependency discovered → optimizer rerun → "optimized dependencies
     │                           changed. reloading" → full-reload sent to EVERY connected page   [class 4b]
     ▼
page hydrates and renders ─► readiness wait (5 / 10 / 30 s) passes or fails
     ▲
     └── renderer CPU (3 Chromium + Vite + Docker Supabase on 4 CPUs) [class 3/5]
```

### Recommended file touch-points

```
tests/scripts/e2e-run.sh           # in-run sampler (host-state.log + PSI), DEBUG for vite, optional warm step
tests/scripts/<analysis>.mjs       # duration-ratio-by-phase + first-request latency from devserver.log
tests/global-setup.ts              # only if the warm step lives here (after preflight, before ensureProject)
tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts  # signInFromCold: record each reopen
apps/frontend/vite.config.ts       # only if the named cause is dep pre-bundle / warmup
```

### Pattern 1: Discriminate by signature, not by load numbers
**What:** Each class leaves a different fingerprint. Classify a failing (or provoked) run by fingerprint before proposing a fix (see § Diagnosis decision tree).
**Why:** The record shows load alone failing to separate red from green (`quiet-4` green at peak 83, `179.1-47` red at 53). The 179.1-66 session's ratio-by-phase did separate the classes.

### Pattern 2: Mechanism-level negative control (the unroute precedent)
**What:** A control that reproduces the failure on demand (a standalone script, or a scratch route hold, or a defined stressor) is red on the unfixed tree and green with the fix, alternated at least twice. The full E2E runs then show no regression and no recurrence.
**Why:** A defect that shows in 1 of 5 to 10 runs cannot be proven gone by green runs alone. `admin-email-sent-devserver-stall` was accepted on this basis.

### Anti-Patterns to Avoid
- **Raising a budget or adding a reopen/retry as the fix.** This is criterion 4. Also, do not count `SIGN_IN_REDIRECT_TIMEOUT`, `signInFromCold`'s 3 attempts or `E2E_SLOW_HOST`'s 180 s as evidence of health. Each of them hides the symptom.
- **Calling a red run void by judgement.** Only the wrapper's marker voids.
- **Diagnosing from end-of-run snapshots.** `env-posture.txt` samples only at start and teardown. Criterion 1 needs samples *during* the failure.
- **Blaming the dev server before checking route windows.** Check every `route`/`routeUntilEnded` window in the trace first (the resolved session's rule).
- **Running the evidence runs while sibling sessions load the box.** Wave A runs Phases 198, 199 and 200 in parallel on the same 4-CPU box, and their builds and E2E runs are exactly the "outside load" of class 3. A second wrapper on the same port is refused (`e2e-run.sh` exit 5, "port already has a listener"). Builds, unit runs and turbo from other sessions are **not** refused.
- **Switching the E2E server to a production build to dodge cold transforms.** The preflight asserts Vite's `/@fs` endpoint and the absolute module root in the served HTML (`tests/tests/support/preflight.ts`). A production server fails it by design. This would be an architectural change to the gate, out of scope.

## Diagnosis decision tree (signatures)

For each red or provoked run, read: `results.json` durations, the trace of the failed test (network: start, end, status; console), `devserver.log` (with `DEBUG=vite:time,vite:deps`), the in-run sampler, and `heartbeat.log`.

| Class | Signature that names it | Already handled? |
|---|---|---|
| 1. Browser-held request | Stuck request has `willBeSent` then silence, starts inside a route end/unroute window, every other request answered, Vite logs the same URL never (no `vite:time` line) or answers others meanwhile | Fixed (`endableRoute.ts`, lint ban). A recurrence means a route toggle path still exists. |
| 2. Wait started early | Trace: the action's wait released by a same-document navigation before the server answer; the server answered within budget of the *chain* | Re-budgeted in 189.1.1-22. Not this phase's fix, but must not mask class 4. |
| 3. Host-wide contention | Median duration ratio ≥ about 1.4 across **all** tests in the window, database-only tests included; heartbeat lateness above green levels; PSI `cpu some` / `memory some` high; foreign processes in top-CPU samples | Not fixed. The remedy is harness/policy (operator). |
| 4. Cold first load (transform / optimizer hold) | Slowness concentrated on the **first** request of each route/module after start; a second load of the same route is fast; `vite:time` shows multi-second first transforms; `vite:deps` "static imports crawl ended" lands seconds after the first page requests; optimized-dep requests (`/node_modules/.vite/deps/…`) answered only after that; database-only tests at normal speed | Not measured yet. **Prime candidate for the phase name.** |
| 4b. Optimizer full reload | `devserver.log` "optimized dependencies changed. reloading" or "new dependencies optimized"; browser console "[vite] connecting…" / page reload mid-test; requests answered 504 "Outdated Optimize Dep"; "Failed to fetch dynamically imported module" | Not seen in greens per the 172 record. Check every red. |
| 5. Client render stall | All requests answered quickly, but the next frame arrives seconds later; renderer CPU high in the sampler; no reload | Unexplained (`179.1-47`). |

Mechanism facts behind class 4 [VERIFIED: node_modules/vite/dist/node/chunks/node.js]:
- With no cached metadata (always, after `dev:clean`), the optimizer sets `waitingForCrawlEnd = true` and holds the first optimized-deps result until `environment.waitForRequestsIdle()` resolves (line ~35552). `holdUntilCrawlEnd` defaults to `true` (line 37063). Its type doc says: "hold the first optimized deps results until all static imports are crawled on cold start … If all dependencies are found by the scanner plus … `include`, it is better to disable this option to let the browser process more requests in parallel" [VERIFIED: node_modules/vite/dist/node/index.d.ts:995-1005].
- Crawl end fires only once the set of in-flight transform requests has been empty for 50 ms (`callCrawlEndIfIdleAfterMs = 50`, `setupOnCrawlEnd`, line 36813). Three workers that keep requesting new routes at start can keep that set non-empty, which would delay every optimized-dep response. **This is the mechanism to measure, not a conclusion.**
- A late-discovered dependency that changes chunk hashes logs "optimized dependencies changed. reloading" and sends `full-reload` with `path: "*"` to every connected client (lines 35692, 35711-35716). That reloads every worker's page.
- `DEBUG=vite:time` logs `<duration> <url>` only when a response **ends** (`timeMiddleware`, line 19858). An unanswered request leaves no line, and the trace supplies its start. `DEBUG=vite:deps` logs the crawl end and the reruns. The `debug` logger prefixes an ISO date when stdout is not a TTY (`getDate`, line 1768), so lines can be aligned with traces.
- SvelteKit scans every route entry for dependencies at startup (`optimizeDeps.entries`), so late discovery should be rare. `hooks.client.ts` is not a route entry, but its only bare import is `@openvaa/app-shared`, which routes also import. `resolve.preserveSymlinks: true` makes the workspace `@openvaa/*` packages resolve under `node_modules`, so they are pre-bundled deps [ASSUMED: inferred from Vite's node_modules rule; confirm from `node_modules/.vite/deps/_metadata.json` on a run].

## Instrumentation (Plan 1: commit-able, verdict-neutral)

1. **Restore the in-run host sampler** in `e2e-run.sh`, as the lost `host-state.log` did: every 5 s from before DB prep to the end of teardown, record load averages, `MemAvailable`, swap used, **`/proc/pressure/{cpu,memory,io}`** (Linux; guard for its absence on macOS), and the top-10 CPU processes by executable name only (never arguments, as `host_snapshot` already does). Start and stop it like the heartbeat, and make it change no exit code. Its proof is two runs: one green (samples span start to teardown) and one void path (no orphan sampler left), mirroring `hs-1-performance` and `hs-2-void-path` of the 179.1-66 session.
2. **Vite request and optimizer timing:** export `DEBUG=vite:time,vite:deps` into the dev server's environment, behind a wrapper flag or always. Measure the cost once (log size and duration ratio on a targeted run). On 4 CPUs the logging can perturb the very timing being studied (a Heisenbug risk), so record a run with it and one without for the same projects.
3. **`signInFromCold` reopen record:** emit an annotation (`test.info().annotations.push({type: 'cold-reopen', …})`, or a console line the report keeps) every time the loop opens the screen again. A reopen is direct evidence of a slow first load that the suite currently swallows. This adds no retry and removes none. It makes the existing one visible.
4. **Analysis script** (`tests/scripts/*.mjs`, after-the-fact like `e2e-evidence.mjs`): (a) median duration ratio by run phase against a reference run, using the 179.1-66 method (0 to 150 s, 150 to 300 s, rest; n per bucket); (b) from `devserver.log`, the first-request latency per route document and per `nodes/N.js`, the time of "static imports crawl ended", and a count of reload/rerun lines; (c) heartbeat lateness by bucket; (d) PSI and top-CPU in the window of each failed test; (e) the count of `cold-reopen` annotations.

## Negative control design (criterion 2)

The control must (a) reproduce the failure's **signature** from the record on the unfixed tree, (b) be red there and green with the fix, and (c) be alternated (fix reverted, then re-applied) at least twice, as in the unroute precedent.

Recommended order of attempts, cheapest first:

1. **Cold-start burst (class 4).** A standalone Playwright script (scratch, or committed under `tests/scripts/`), run straight after a fresh `dev:clean` dev server start against the seeded E2E project. K contexts fire their **first** loads of distinct entry routes at t = 0: `/en/contestant/login/email`, a sign-in followed by `GET /contestant`, the voter `/`, `/questions`, `/results` and `/admin/login`. Record time to each route's readiness test id and to its first document byte. Red criterion: any first readiness > `TIMEOUTS.slowPage` (10 s), the budget the record's failures hit. Run it at K = 3 (the suite's concurrency on this box). If that does not reproduce, raise K to 6 (the documented PR #909 failure posture on this box). Then load each route a second time: a fast second load is what names a cold cost.
2. **Full or targeted suite at 6 workers on this box** (`npx playwright test --workers 6`, or a wrapper pass-through). Per the PR #909 note this reproduced red readiness waits. Use it only if its failing tests show the class-4 signature, because it also raises contention throughout the run (class 3).
3. **Scratch route hold** (the 189.1.1-22 technique): `page.route` holding the protected `GET /contestant` document or a `nodes/N.js` for 12 s. This only proves that a wait **fails** when a first load is that slow. It does not prove the cause, so it is a test-side control, not the PERF-05 control.

If the named cause is class 3 (outside load), the control is a defined outside load (for example a fixed number of busy loops plus a memory hog, as in t3 to t9 of the 179.1-66 session, or a concurrent `yarn build --force`, which is what sibling sessions really do). The "fix" is then a harness gate, which needs an operator decision (§ Open Questions 1).

## Fix catalogue (choose only after the cause is named; none is a timeout or a retry)

| Named cause | Fix | Notes |
|---|---|---|
| 4: cold SSR/client transforms | A **warm step before the first spec**: after the preflight and before Playwright's projects start, request every route's document (SSR graph) and its client modules (`.svelte-kit/generated/client/nodes/*.js` and their imports), and await each response. Vite answers only after transforming, so completion is deterministic. Place it in `global-setup.ts` after both preflight gates, or in the wrapper after LISTEN. | Dev-only: production serves built bundles. Optionally pair it with `server.warmup.{clientFiles,ssrFiles}` in `vite.config.ts` [VERIFIED: index.d.ts:2366-2378, "Warm-up files to transform and cache the results in advance. This improves the initial page load during server starts and prevents transform waterfalls"]. Warmup alone does not tell the harness when it is done. Protected and parametrised routes redirect without a session, so decide which graphs a session-less warm crawl reaches. |
| 4: optimizer hold until crawl end | Pre-optimise before the specs: let the warm step finish the crawl (wait for "static imports crawl ended" in the log, or for the warm requests to settle), or set `optimizeDeps.holdUntilCrawlEnd: false` **only if** the scanner provably finds every dependency (the doc's own condition), or list stragglers in `optimizeDeps.include`. | Each changes `vite.config.ts` for every developer. Run `yarn dev` and the frontend unit tests after the change. |
| 4b: optimizer full reload | `optimizeDeps.include` for the dependency the log names. Vite itself prints that suggestion ("add to optimizeDeps.include to avoid a full page reload during cold start", line ~35683). | Test by grep: no "optimized dependencies changed" in N runs. |
| `dev:clean` cost itself | Keep `node_modules/.vite` between wrapper runs (clean `.svelte-kit` only). | Only helps repeat runs on one box. A first run after `yarn install` is still cold. `dev:clean` exists for stale-cache hygiene (Phase 78). Check why before dropping it. |
| 3: outside load | A harness gate chosen by the operator: refuse to start when PSI or foreign CPU exceeds a threshold, a box-wide lock so sibling sessions' E2E runs serialise, or fewer workers in the cold phase. | A new **void** class would change CLAUDE.md's void rule. Only the operator can do that. |
| 5: client render stall | Product fix after the trace names the component. | Out of scope until named. |

After the fix, consider whether `signInFromCold`'s reopen loop is still needed. Removing it is a behaviour change that needs its own red/green, and "zero `cold-reopen` annotations across the N full runs" is a cheap acceptance metric whether it stays or goes.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Per-request server timing | A custom Vite middleware plugin in product config | `DEBUG=vite:time,vite:deps` (built in, ISO-stamped) plus the Playwright trace for request starts | No product change, and it can be switched off. A plugin is needed only if a request-**start** log proves necessary. |
| Consecutive-run ledger | A new batch runner | `tests/scripts/determinism-batch.sh`, **refreshed**: it hard-codes `EXPECTED_EXECUTED=165` (HEAD lists 750) and passes neither `--no-watch` nor `--no-db-reset`. Or N serial wrapper runs plus `e2e-evidence.mjs` and `e2e-spec-verdict.mjs` per run | Its validity rules (void stops the count, did-not-run fails, HEAD pinned) are what criterion 3 needs. |
| Run verdicts | Reading `stdout.log` by eye | `node tests/scripts/e2e-evidence.mjs <dir>` and `node tests/scripts/e2e-spec-verdict.mjs <dir>` | Mechanical, and they handle void and status 9. |
| Duration-ratio analysis | Ad-hoc spreadsheet | A committed `.mjs` reading `results.json` (the 179.1-66 `ratio.js` method) | Reusable when the next occurrence happens. |

## Runtime State Inventory

Not a rename phase. One runtime-state item matters: **`node_modules/.vite` and `apps/frontend/.svelte-kit`** are wiped at every wrapper start by `yarn dev:clean` (`apps/frontend/package.json` `"clean": "rm -rf .svelte-kit node_modules/.vite"`). Any fix that relies on a persisted cache must account for fresh containers (the cloud setup script builds a new checkout every time a container is created fresh). Stored data, live service config, OS registrations and secrets: none touched (verified by the scope of the phase).

## Common Pitfalls

### Pitfall 1: The defect never reproduces on the cloud box
**What goes wrong:** N instrumented full runs are all green, and no cause is ever named.
**Why:** The record is from a loaded 14-core Mac. The cloud box at 3 workers was green (`191-06-full`).
**How to avoid:** Plan the provoked control (cold-start burst, or 6 workers) as the main route to criterion 1. Criterion 1 says "sampled during a failing run". A provoked run whose failures match the record's signature (a readiness wait at 10 s on a first load, the server answering other workers, no void) qualifies, and the plan should state this explicitly. If no stressor reproduces the signature, report that honestly and stop at a checkpoint rather than inventing a cause.

### Pitfall 2: The stressor creates a different failure
**What goes wrong:** At 6 workers, tests fail all through the run for plain CPU starvation (class 3), and the fix (warmup) does not move them.
**How to avoid:** Judge the provoked run by signature: first-load-only slowness, fast second loads and normal database-only tests. Compare duration ratios at 0 to 150 s against later.

### Pitfall 3: Sibling sessions on the box
**What goes wrong:** Phases 198, 199 and 200 build and run E2E on the same 4 CPUs during this phase's evidence runs. A wrapper run also restarts the shared Supabase stack at its end, which interrupts anyone else using it.
**How to avoid:** Record foreign processes in the sampler. Schedule the control and the full runs when the box is otherwise idle, and say so in the plan (operator coordination). Do not count a run red-or-green-by-contention without the sampler's evidence.

### Pitfall 4: Instrumentation perturbs timing
`DEBUG=vite:time` on 750 tests writes a very large log, and trace recording already costs about a third of a run on 4 vCPUs. Measure the overhead (the same projects with and without it) before trusting ratios.

### Pitfall 5: Paraglide recompile and the build before the run
After a production build, the dev server's first start recompiles Paraglide (27 to 31 s on the Mac). The wrapper waits for LISTEN, not for readiness. Keep "build → run" sequencing identical between control arms.

### Pitfall 6: Phase 198 changes the protected first load
PERF-03 removes one `getUser()` round trip from protected loads in `hooks.server.ts`. If 198 merges between this phase's control arms, the arms differ in more than the fix. Pin HEAD for each control pair, and re-run the control after 198 lands if the named cause involves the protected load.

### Pitfall 7: Masking by existing budgets
With `SIGN_IN_REDIRECT_TIMEOUT` (30 s), the 3 reopens of `signInFromCold` and the 180 s ceiling, a 25 s first load passes silently. The control must measure latency directly against the 10 s first-readiness criterion, not just pass or fail the suite.

## Code Examples

```ts
// Verified mechanism (node_modules/vite/dist/node/chunks/node.js:36813) — crawl end needs 50 ms with no in-flight transform
const callCrawlEndIfIdleAfterMs = 50;
function checkIfCrawlEndAfterTimeout() {
  if (cancelled || registeredIds.size > 0) return;
  ...setTimeout(callOnCrawlEndWhenIdle, callCrawlEndIfIdleAfterMs);
}
```

```ts
// Vite 8 config surface (node_modules/vite/dist/node/index.d.ts) — candidate fix shape only, after diagnosis
server: { warmup: { clientFiles: ['./src/routes/**/+*.svelte'], ssrFiles: ['./src/routes/**/+*.{ts,svelte}', './src/hooks.server.ts'] } },
optimizeDeps: { holdUntilCrawlEnd: true /* default */, include: [/* deps the log names */] }
```

```bash
# Dev-server timing for diagnosis (no product change): add to the dev server's environment in e2e-run.sh
export DEBUG='vite:time,vite:deps'
# PSI sample line for the in-run sampler (Linux only; guard with [ -r /proc/pressure/cpu ])
echo "psi_cpu=$(sed -n 1p /proc/pressure/cpu) psi_mem=$(sed -n 1p /proc/pressure/memory) psi_io=$(sed -n 1p /proc/pressure/io)"
```

## State of the Art

| Old approach (this repo) | Current approach | Impact |
|---|---|---|
| Raise readiness budgets (`dd7450857`, 189.1.1-22 sweep) | Measure, name and fix (this phase), no budget raise | The budgets stay. Criterion 4 forbids adding more as the fix. |
| End-of-run host snapshots (`env-posture.txt`) | 5 s in-run sampler (existed on another line of history, lost) | Must be restored for criterion 1. |
| `page.unroute()` mid-test | `routeUntilEnded` + lint ban | Class 1 closed. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Workspace `@openvaa/*` packages are pre-bundled deps because `preserveSymlinks: true` keeps their `node_modules` path | Diagnosis tree | Low. It only changes which requests the optimizer holds. Confirm from `_metadata.json`. |
| A2 | Three concurrent workers at cold start can delay crawl end long enough to matter | Diagnosis tree | Medium. If false, class 4's optimizer part is irrelevant and only transform cost remains. Measure "crawl ended" time. |
| A3 | A provoked failure (cold burst or 6 workers) satisfies criterion 1's "evidence sampled during a failing run" | Negative control | Medium. If the verifier reads criterion 1 as "a natural failure", the phase needs many more full runs. Confirm with the operator. |
| A4 | `server.warmup` files are transformed only after the server listens, and the harness cannot observe their completion | Fix catalogue | Low. It decides only whether a harness-side warm crawl is needed in addition. |
| A5 | No record of this defect exists on the cloud box | Summary | Low. Based on the planning records read. Cloud run directories (`tests/e2e-runs/`) are not present in this checkout. |

## Open Questions (RESOLVED)

1. **If the cause is outside load (class 3), what fix does the operator accept?**
   - Known: the 179.1-66 session offered record, refuse to start, void on contention, or fewer workers. The operator chose "record", and that recorder is lost from this tree.
   - Unclear: whether a "refuse to start" or "serialise across sessions" gate is acceptable, and that a void class would change CLAUDE.md.
   - Recommendation: a `checkpoint:decision` in the diagnosis plan, entered only if the evidence lands on class 3.
   - RESOLVED: plan 197-05 Task 1 is a `checkpoint:decision` taken on every outcome. Its `option-class3-gate` lists the gates (refuse to start, box-wide lock, fewer cold-phase workers, record only) without choosing one, and stops the phase for a gap replan, because a new void class or refusal rule changes CLAUDE.md and only the operator can decide that. The same checkpoint also confirms Assumption A3 (a provoked run with the record's signature counts as criterion-1 evidence).
2. **N for criterion 3.** Recommendation: **N = 3** consecutive complete green full runs (about 2 h of box time at about 40 min each), stated in the plan before the first one starts. A void run is remade and does not break the count, per the wrapper's rule. A red run resets the count and is diagnosed. Statistically, 3 greens cannot prove a 1-in-5 defect gone, so the mechanism-level control carries the proof, as in the unroute precedent.
   - RESOLVED: N = 3, fixed in plan 197-07 before its first run. Counting rule: a void run is remade and neither counts nor breaks the streak; a red or interrupted run resets the streak and is diagnosed; all three runs use one pinned HEAD and must execute the gate listing's derived count. Plan 197-06's alternated control (A, B, A, B) carries the statistical proof.
3. **Does the reference for duration ratios exist on this box?** `tests/e2e-runs/` is absent in this checkout. Plan 1 must make its own baseline full run (instrumented) as the reference.
   - RESOLVED: plan 197-04 Task 2 makes `tests/e2e-runs/197-baseline` (full, `--vite-debug`, pinned HEAD, idle box) as the reference for every duration ratio. If it is red, it is classified as a natural failure and the next green full run becomes the reference.
4. **Why does a green `devserver.log` print "Forced re-optimization of dependencies"** (172 record) when the cache was wiped? That line prints only when `optimizeDeps.force` is set (`node.js:28247`). Its source was not found in this session. Read it from a run's `devserver.log` with `DEBUG=vite:deps`. It may mean the optimizer always runs fully at start.
   - RESOLVED: measured, not assumed. Plan 197-04 Task 2 records whether the line prints in `197-baseline/devserver.log` and quotes the `vite:deps` lines around it, and Task 3 records the explanation in 197-DIAGNOSIS.md § Notes. Assumption A1 (`_metadata.json` dependency list) is checked at the same time.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker + local Supabase | every E2E run | not started (by design) | — | `openvaa-stack-up` from the repo root |
| Node | harness, Vite | ✓ | 24 (`/opt/node24`) | — |
| Playwright browsers | E2E | ✓ (listing ran) | 1.63.0 | `yarn playwright install` |
| `/proc/pressure/*` | sampler | ✓ | kernel PSI | omit the PSI fields on macOS |
| `vmstat` | sampler (optional) | ✓ | procps | `ps` + `/proc` |
| `pidstat` / `mpstat` / `sar` | — | ✗ | — | `ps -Ao pcpu,pid,comm`, `/proc/<pid>/stat` |
| 4 CPUs, 15 GB RAM | posture | ✓ | — | `E2E_SLOW_HOST=1` (3 workers) |
| vite.dev docs | research | ✗ (network allow-list) | — | installed Vite type docs and source used instead |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Playwright 1.63.0 (E2E); vitest for any `.mjs` analysis-script unit tests (`yarn test:unit:tests` covers `tests/` unit tests) |
| Config file | `tests/playwright.config.ts`; `tests/global-setup.ts` |
| Quick run command | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-<name> --no-db-reset --no-watch --project <p>` |
| Full suite command | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-<name> --no-db-reset --no-watch` (about 40 min, 750 tests, 3 workers) |
| Verdict | `node tests/scripts/e2e-evidence.mjs <dir>` and `node tests/scripts/e2e-spec-verdict.mjs <dir>` (exit 0 required); wrapper exit 0; no `VOID-host-suspend.txt` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PERF-05 (SC1) | Root cause named from samples taken during a failing (provoked) run | instrumented run + analysis | wrapper run with sampler + `DEBUG=vite:time,vite:deps`; `node tests/scripts/<analysis>.mjs <dir>` | ❌ Wave 0 (sampler, analysis script) |
| PERF-05 (SC2) | Control red on the unfixed tree / fix reverted, green with the fix, alternated ≥ 2× | standalone control script or provoked targeted run | `node`/`tsx tests/scripts/<cold-burst control> …` or `npx playwright test --workers 6 --project <cold-phase projects>` | ❌ Wave 0 (control) |
| PERF-05 (SC3) | N = 3 consecutive complete green full runs, no void, no did-not-run, 750 executed (± the plans' summed deltas) | full E2E | full suite command ×3 serially (or refreshed `determinism-batch.sh`) | ✅ wrapper; batch script needs refresh |
| PERF-05 (SC4) | No timeout raised, no retry added as the fix | static diff check | `git diff <phase base>..HEAD -- tests/tests/helpers/timeouts.ts tests/playwright.config.ts` shows no budget or retry increase; grep the fix commits for `timeout`/`retries`/`ATTEMPTS` changes | ✅ (git) |
| PERF-05 (metric) | Zero `cold-reopen` annotations across the N full runs | report scan | analysis script counts annotations in `results.json` | ❌ Wave 0 (annotation) |

### Sampling Rate
- **Per task commit:** the touched project's one-project run (wrapper keeps the last `--project` only); `yarn lint:check` for `tests/`; the analysis script's unit tests if any.
- **Per plan:** one targeted green run per affected project after the last code commit, with test-count deltas against the reference full run.
- **Phase gate:** the N = 3 consecutive green full runs, each judged against the phase's baseline full run (same 750-test title set ± the summed deltas of the phase's plans, which should be 0 unless a probe spec is added), with no `VOID` marker, `didNotRun = 0`, wrapper exit 0, and the sampler and analysis output kept in each run directory. Then close the todo (move to `completed/` with a resolution naming the cause, the fix commit and the control and run directories).

### Wave 0 Gaps
- [ ] In-run host sampler (with PSI) in `tests/scripts/e2e-run.sh`, plus its green-path and void-path proof runs
- [ ] `DEBUG=vite:time,vite:deps` wiring for the dev server, with its overhead measured
- [ ] `cold-reopen` annotation in `signInFromCold`
- [ ] Analysis script (duration ratio by phase, first-request latency, crawl-end time, reload count, PSI in failure windows)
- [ ] Cold-start burst control script
- [ ] Baseline instrumented full run on this box (the reference)
- [ ] `determinism-batch.sh` refresh (expected count, `--no-watch`/`--no-db-reset` pass-through) **or** a plan rule for N serial wrapper runs

## Security Domain

Low applicability: harness and dev-server only, no product auth, data or endpoint change.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | — |
| V3 Session Management | no | — |
| V4 Access Control | no | — |
| V5 Input Validation | no | — |
| V6 Cryptography | no | — |
| V7 Error Handling and Logging | yes | Logs and samples must not capture secrets: process **executables only**, never arguments (as `host_snapshot` already does); the `DEBUG` output must not print env or keys; keep `devserver.log` out of git (`tests/e2e-runs/` is git-ignored) |

| Pattern | STRIDE | Mitigation |
|---------|--------|-----------|
| Secrets in sampled process arguments | Information disclosure | `ps -Ao pcpu=,pid=,comm=` (executable name only) |
| Stack keys printed into `devserver.log` | Information disclosure | Keep starting via `_dev:concurrent` / `--no-watch`, never `yarn dev` |

## Sources

### Primary (HIGH confidence)
- Repository records read this session: the todo, the three debug sessions, the 189.1.1-21/22 plans and summaries, deployment `deferred-items.md`, `190-13-SUMMARY.md`, and the read-only `191-06-SUMMARY.md` in `deploy-nuortenvaalikone`
- `node_modules/vite/dist/node/chunks/node.js` (8.3.1): optimizer hold, crawl end, reload, `vite:time`, the `debug` date prefix
- `node_modules/vite/dist/node/index.d.ts`: `server.warmup`, `holdUntilCrawlEnd` docs
- `node_modules/@sveltejs/kit/src/exports/vite/index.js`: `optimizeDeps.entries`/`exclude`
- `tests/scripts/e2e-run.sh`, `tests/playwright.config.ts`, `tests/tests/helpers/timeouts.ts`, `tests/global-setup.ts`, `contestantLoginPage.fixture.ts`, `registerAndStoreSession.ts`, `apps/frontend/vite.config.ts`, `package.json` scripts
- `git grep`/`git merge-base` on HEAD `a155d6fc6`: host-state recorder absent; `b47a6b2d8` (unroute fix record) is an ancestor

### Secondary / Tertiary
- None. vite.dev was unreachable from this session (network allow-list), so the installed sources stood in for it.

## Metadata

**Confidence breakdown:**
- Prior record and harness facts: HIGH (read directly)
- Vite mechanisms: HIGH (installed source), but their *relevance* is MEDIUM until measured
- Root cause: LOW. Unknown by design. This phase finds it.
- Validation plan: MEDIUM. Depends on the control reproducing the failure on this box.

**Research date:** 2026-11-28
**Valid until:** 2026-12-28, or sooner if Vite/SvelteKit/Playwright are bumped or Phase 198 lands
