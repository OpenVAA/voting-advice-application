---
phase: 197
slug: slow-first-route-load-fixed
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-28
---

# Phase 197 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.
> Source: `197-RESEARCH.md` § Validation Architecture. The root cause is unknown at planning time; the plans that name it fill in the fix-specific rows.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Playwright 1.63.0 (E2E); vitest for the harness scripts' unit tests (`yarn test:unit:tests`, config `tests/vitest.config.ts`) |
| **Config file** | `tests/playwright.config.ts`; `tests/global-setup.ts`; `tests/vitest.config.ts` |
| **Quick run command** | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-<name> --no-db-reset --no-watch --project <p>` (the wrapper keeps only its last `--project`) |
| **Full suite command** | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-<name> --no-db-reset --no-watch` (750 tests on HEAD `a155d6fc6`, 3 workers under `E2E_SLOW_HOST=1`) |
| **Verdict** | `node tests/scripts/e2e-evidence.mjs <dir>` and `node tests/scripts/e2e-spec-verdict.mjs <dir>` (exit 0 required); wrapper exit 0; no `VOID-host-suspend.txt` |
| **Estimated runtime** | ~2400 seconds per full run (about 38 to 42 min); a one-project run a few minutes; `yarn test:unit:tests <name>` seconds |

Prerequisite for every E2E run on this box: `openvaa-stack-up` from the repo root (Docker is not started at boot).

**E2E lock convention (workstream-wide):** every `tests/scripts/e2e-run.sh` call, every `yarn db:reset` / `openvaa-stack-up`, and every control-arm change of a served or test source file (revert, run, restore) runs under `flock "$HOME/.openvaa-e2e.lock" <command>`, the steps that belong together inside one locked `bash -c`. It supplements the idle checkpoints of plans 04, 06 and 07 and replaces any `pgrep -f` guard (which matches its own parent shell). Every run's evidence records its exact locked command line.

**Idle check:** `cat /proc/loadavg` plus `bash .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-idle-check.sh` (written by plan 04): process names and PIDs from `comm` only, never arguments (T-197-01), with this session's own process tree excluded (its whole ancestry up to PID 1, here `process_api`, plus the session root's descendants); descendants of `containerd-shim*`/`dockerd` (the Supabase containers, whose storage and studio run `node`) are printed as `stack:` lines and never count as foreign; prints `NO-FOREIGN-PROCESS` when no foreign process remains.

**Code-tree pin (plans 04, 06, 07):** each checkpoint records its HEAD (`EVIDENCE_HEAD=`, `CONTROL_HEAD=`, `CLOSING_HEAD=`) before its own docs commit; with `commit_docs: true` HEAD then moves, so every later check compares code trees: `git diff --quiet <pin> HEAD -- . ':!.planning'` before a run and `git diff --quiet <pin> "$(cat <dir>/head)" -- . ':!.planning'` after it; plan 06 also requires `git log <pin>..HEAD -- . ':!.planning'` to be empty after the alternation.

**Tree-state rule (all E2E-running plans 01-07):** a targeted or full green run is evidence only if, when it starts, `git status --porcelain -- apps packages tests` prints nothing and no plan of this or a sibling phase has an open red window (red-first tests committed, fix not yet committed); otherwise it is not diagnosed, not counted, and made again under a new run dir. This phase's own locked scratch-edit/revert arms are judged by the state outside the arms.

**Cold-burst verdict (per-leg rule, plan 03):** `COLD_BURST_CONTEXTS=K` (1..5) runs the five entry routes in waves of K concurrent first loads. Each leg is timed from its own goto or click; the sign-in-then-home route is three legs (form, post-submit redirect, protected home readiness). A run is red when a first-round leg exceeds the budget the suite gives that wait (form and page readiness `TIMEOUTS.slowPage`, redirect `SIGN_IN_REDIRECT_TIMEOUT`) or errored. cold-burst.json is attached inline and extracted from results.json (playwright-results/ is wiped by the next run); traces of failed tests are read from `<run>/html/data/*.zip`.

---

## Sampling Rate

- **After every task commit:** the touched project's one-project run (each new or rewritten test red first, then green); `yarn lint:check` for `tests/`; the analysis script's unit tests (`yarn test:unit:tests <name>`) when it is touched.
- **After every plan:** one targeted green run per affected project after the plan's last code commit, recording test-count deltas and title pins against the phase's baseline full run. No full run inside a plan except the phase-gate runs below.
- **Phase gate (before `/gsd:verify-work`):** N = 3 consecutive complete green full runs (N fixed in the plan before the first one starts), each judged against the phase's baseline instrumented full run (same 750-test title set ± the summed deltas of the phase's plans), no `VOID` marker, `didNotRun = 0`, wrapper exit 0, sampler and analysis output kept in each run directory. A void run is remade under a new `--run-dir` and does not break the count; a red run resets the count and is diagnosed.
- **Max feedback latency:** ~2400 seconds for full-run feedback; one-project runs and unit tests are the per-task loop.

---

## Per-Task Verification Map

Task IDs are `<plan>-T<n>`. Plan 197-05's fix tasks depend on the named cause; their rows hold for the class-4 route and are rewritten by 197-05 if the decision picks another.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 197-01-T1 (sampler) | 01 | 1 | PERF-05 (SC1) | T-197-01, T-197-03 | Executables only; changes no exit code; no orphan on TERM, owner death or the void path | self-test | `tests/scripts/e2e-run.sh --self-test` | ✅ wrapper (cases W0) | ✅ green (`--self-test`, 197-01-SUMMARY) |
| 197-01-T2 (vite debug, --grep, --workers) | 01 | 1 | PERF-05 (SC1) | T-197-02 | `DEBUG=vite:time,vite:deps` only in the dev-server subshell; never root `yarn dev`; no key shapes in devserver.log; sampler PID gone after the run (`ps -p` of `host_state_pid`) | flag checks + one-project run | `tests/scripts/e2e-run.sh --self-test --vite-debug` (exit 2); locked proof run `197-01-proof` | ✅ | ✅ green (`tests/e2e-runs/197-01-proof`) |
| 197-02-T1 (report fields) | 02 | 2 | PERF-05 (SC1) | — | additive fields only; verdicts unchanged | unit | `yarn test:unit:tests e2eReport e2eSpecVerdict` | ✅ | ✅ green (unit, 197-02-SUMMARY) |
| 197-02-T2 (analysis) | 02 | 2 | PERF-05 (SC1) | T-197-05, T-197-06 | query strings stripped; writes only timing.json | unit (process-level) | `yarn test:unit:tests e2eTiming` | ❌ W0 (created by the task) | ✅ green (unit, 620ff72fd red → b5b3c0d2e green) |
| 197-02-T3 (cold-reopen) | 02 | 2 | PERF-05 (metric) | T-197-07 | adds no retry, removes none; the 1 ms scratch value exists only inside the locked red run | provoked red + green one-project runs | `flock ... bash -c '<sed "..."> && grep -q "..." || exit 1; openvaa-stack-up && tests/scripts/e2e-run.sh ... --project auth-setup; rc=$?; <restore>; exit $rc'`; `node tests/scripts/e2e-timing.mjs <dir>` | ✅ | ✅ green (provoked red + green auth-setup runs, 197-02-SUMMARY) |
| 197-03-T1 (cold-burst probe) | 03 | 2 | PERF-05 (SC2) | T-197-08..10 | `@probe`, gate listing unchanged; no results route; per-leg timers and budgets; allSettled + inline attachment in finally; locale from staticSettings `isDefault` | listing | `npx playwright test -c tests/playwright.config.ts --list --project _probes --grep @cold-burst` | ❌ W0 (created by the task) | ✅ green (listing, 197-03-SUMMARY) |
| 197-03-T2 (instrument run) | 03 | 2 | PERF-05 (SC2) | — | N/A | one-probe run | `flock "$HOME/.openvaa-e2e.lock" bash -c 'openvaa-stack-up && COLD_BURST_CONTEXTS=3 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-03-instrument --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'`, then the cold-burst extraction (7 legs per round) | ✅ after T1 | ✅ green (`tests/e2e-runs/197-03-instrument`) |
| 197-04-T2 (baseline + provocation) | 04 | 3 | PERF-05 (SC1, SC3) | T-197-11, T-197-12 | idle box (197-idle-check.sh, names and PIDs only, `stack:` lines not foreign), code tree pinned to EVIDENCE_HEAD, every run locked | full E2E + probe runs + analysis | locked full suite `--vite-debug` → `197-baseline`; burst K=3 (K=5, then `--workers 6` if needed); `node tests/scripts/e2e-timing.mjs` | ✅ | ✅ green (`tests/e2e-runs/197-baseline` 750/750, burst K=3/K=5 x2, `197-04-w6-1`) |
| 197-04-T3 (diagnosis) | 04 | 3 | PERF-05 (SC1) | T-197-11 | paths only in quotes | record check | heading grep on 197-DIAGNOSIS.md | ❌ W0 (created by the task) | ⚪ waived (operator decision 2026-11-29): record check green; criterion 1 closed as not reproducible at 3 workers, class 4 leading candidate (197-DIAGNOSIS.md § Operator decision) |
| 197-05-T2 (fix) | 05 | 4 | PERF-05 (SC2, SC4) | T-197-14..17 | warm step after both gates; no budget/retry change | unit (route-dependent) | `DECISION=` selects the tests (`yarn test:unit:tests warmRoutes` for class-4 warm; frontend build + unit for the optimizer route; the route's own tests otherwise); `git show` of each `FIX_SHAS` commit over the budget files is empty | ❌ W0 (created by the task) | ⚪ waived (operator decision 2026-11-29, plan 05 not executed: no fix) |
| 197-05-T3 (targeted green) | 05 | 4 | PERF-05 (SC2) | T-197-17b | idle check before the fixed control, else labelled non-evidence | targeted E2E + fixed control | one locked wrapper run per affected project; locked `197-05-control-fixed` | ✅ | ⚪ waived (operator decision 2026-11-29, plan 05 not executed) |
| 197-06-T2 (control) | 06 | 5 | PERF-05 (SC2) | T-197-18..20 | worktree-only reverse patch that exists only inside the arm's locked shell; code tree pinned to CONTROL_HEAD (`.planning/` excluded) | negative control A,B,A,B | locked control command per arm; `git diff --quiet HEAD -- <fix files>` | ✅ | ⚪ waived (operator decision 2026-11-29, plan 06 not executed: criterion 2 waived, no red arm) |
| 197-07-T2 (full runs) | 07 | 6 | PERF-05 (SC3) | T-197-21 | counting rule fixed in advance; CLOSING_HEAD vs CONTROL_HEAD compared, one A and one B arm re-run on relevant drift | full E2E x3 | locked full suite command x3 + both verdict scripts + `e2e-timing.mjs` | ✅ | ✅ green (`tests/e2e-runs/197-07-full-1`, `-2`, `-3`: 750/750 each) |
| 197-07-T2 (zero reopens) | 07 | 6 | PERF-05 (metric) | T-197-22 | N/A | report scan | `coldReopens.count` in each timing.json = 0 | ✅ after 02 | ✅ green (coldReopens.count 0 in all three timing.json) |
| 197-07-T3 (no budget) | 07 | 6 | PERF-05 (SC4) | T-197-24 | N/A | static diff check | `git log ba862d9d5..HEAD` (197 commits) + `git show` of the budget files; all-commit `git log`/`git diff ba862d9d5..CLOSING_HEAD` of the budget files with every non-197 hit explained | ✅ git | ✅ green (197-DIAGNOSIS.md § Criterion 4) |

The checkpoint tasks (197-04-T1, 197-05-T1, 197-06-T1, 197-07-T1) have no automated verify. No two of them are consecutive without an automated task between them.

*Status: ✅ green · ❌ red · ⚠️ flaky · ⚪ waived by the operator decision of 2026-11-29 (197-DIAGNOSIS.md § Operator decision)*

Threat refs: T-197-01 secrets in sampled process arguments (information disclosure); T-197-02 stack keys or env printed into `devserver.log` (information disclosure). `tests/e2e-runs/` is git-ignored.

---

## Wave 0 Requirements

- [x] In-run host sampler (with Linux PSI, guarded for its absence) in `tests/scripts/e2e-run.sh`, plus its green-path and void-path proof runs
- [x] `DEBUG=vite:time,vite:deps` wiring for the dev server in `tests/scripts/e2e-run.sh`, with its overhead measured
- [x] `cold-reopen` annotation in `signInFromCold` (`tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts`)
- [x] Analysis script `tests/scripts/<analysis>.mjs` (duration ratio by phase against a reference run, first-request latency, crawl-end time, reload/rerun count, PSI and top-CPU in failure windows, `cold-reopen` count) and its unit tests under `tests/tests/utils/`
- [x] Cold-start burst control script
- [x] Baseline instrumented full run on this box (the reference; `tests/e2e-runs/` is absent in this checkout)
- [x] Plan rule for N = 3 serial wrapper runs (197-07). `determinism-batch.sh` is not refreshed: its pinned `EXPECTED_EXECUTED` is the kind of count pin the PR #914 rule forbids, and the expected count is derived from the gate listing at the pinned HEAD instead

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Classifying a red or provoked run into one of the five classes | PERF-05 (SC1) | The analysis script supplies the numbers; matching them to a class signature (§ Diagnosis decision tree) and checking every `route`/`routeUntilEnded` window in the trace is a reading step | For each red or provoked run: read the failed test's trace (network start/end/status, console), `devserver.log`, `host-state.log`, `heartbeat.log` and the analysis output; record the matching signature and the rejected ones |
| Box is otherwise idle during control and full runs | PERF-05 (SC2, SC3) | Sibling sessions (Phases 198-200) on the same 4-CPU box are outside the harness's control | Coordinate with the operator before each evidence run; run every stack start and wrapper run under `flock "$HOME/.openvaa-e2e.lock"`; run 197-idle-check.sh (names and PIDs only) before each run; confirm from the sampler's top-CPU samples that no foreign build or E2E run overlapped |
| Operator decision if the cause is class 3 (outside load) | PERF-05 (SC2) | A harness gate or a new void class changes CLAUDE.md policy, which only the operator decides | `checkpoint:decision` in the diagnosis plan, entered only if the evidence lands on class 3 |
| Whether a provoked failure satisfies "sampled during a failing run" | PERF-05 (SC1) | Interpretation of the criterion (Assumption A3) | Confirm with the operator before relying on the provoked control as the SC1 evidence |
| HEAD pinned across each control pair | PERF-05 (SC2) | Phase 198 may change the protected first load between arms | Record HEAD in each control arm and CONTROL_HEAD in 197-DIAGNOSIS.md, compare code trees with `git diff --quiet <pin> <head> -- . ':!.planning'`; plan 07 compares CLOSING_HEAD with it and re-runs one A and one B arm when a commit in between touches hooks.server.ts, the protected contestant layout, the Supabase data writer or a fix file |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (checkpoints excepted)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [ ] Feedback latency < 2400s (not met: the closing full runs took 2511 to 2591 s on this box)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** complete 2026-11-29 (plan 197-07). Criteria 1 and 2 closed or waived by the operator decision of 2026-11-29; criteria 3 and 4 hold (197-DIAGNOSIS.md § Closing runs, § Criterion 4).
