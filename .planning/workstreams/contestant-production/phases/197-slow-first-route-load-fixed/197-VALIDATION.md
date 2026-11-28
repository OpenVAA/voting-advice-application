---
phase: 197
slug: slow-first-route-load-fixed
status: draft
nyquist_compliant: false
wave_0_complete: false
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

---

## Sampling Rate

- **After every task commit:** the touched project's one-project run (each new or rewritten test red first, then green); `yarn lint:check` for `tests/`; the analysis script's unit tests (`yarn test:unit:tests <name>`) when it is touched.
- **After every plan:** one targeted green run per affected project after the plan's last code commit, recording test-count deltas and title pins against the phase's baseline full run. No full run inside a plan except the phase-gate runs below.
- **Phase gate (before `/gsd:verify-work`):** N = 3 consecutive complete green full runs (N fixed in the plan before the first one starts), each judged against the phase's baseline instrumented full run (same 750-test title set ± the summed deltas of the phase's plans), no `VOID` marker, `didNotRun = 0`, wrapper exit 0, sampler and analysis output kept in each run directory. A void run is remade under a new `--run-dir` and does not break the count; a red run resets the count and is diagnosed.
- **Max feedback latency:** ~2400 seconds for full-run feedback; one-project runs and unit tests are the per-task loop.

---

## Per-Task Verification Map

Task IDs are assigned by the planner; rows are keyed by success criterion until then.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 197-TBD (sampler) | 01 | 1 | PERF-05 (SC1) | T-197-01 | Sampler records executables only (`ps -Ao pcpu=,pid=,comm=`), never arguments; changes no exit code; leaves no orphan on the void path | instrumented run | green-path wrapper run (samples span start to teardown) + void-path proof (no orphan sampler) | ❌ W0 | ⬜ pending |
| 197-TBD (vite debug) | 01 | 1 | PERF-05 (SC1) | T-197-02 | `DEBUG=vite:time,vite:deps` prints no env or keys; dev server still started via `_dev:concurrent` / `--no-watch`, never root `yarn dev` | instrumented targeted run | same projects with and without `DEBUG`; compare log size and duration ratio | ❌ W0 | ⬜ pending |
| 197-TBD (cold-reopen) | 01 | 1 | PERF-05 (metric) | — | N/A (adds no retry, removes none) | E2E one-project run | `tests/scripts/e2e-run.sh ... --project <auth-setup project>`; annotation visible in `results.json` | ❌ W0 | ⬜ pending |
| 197-TBD (analysis) | 01 | 1 | PERF-05 (SC1) | — | N/A | unit + run analysis | `yarn test:unit:tests <analysis>`; `node tests/scripts/<analysis>.mjs <dir>` | ❌ W0 | ⬜ pending |
| 197-TBD (baseline) | 01 | 1 | PERF-05 (SC1, SC3) | — | N/A | full E2E (reference) | full suite command, instrumented | ✅ wrapper | ⬜ pending |
| 197-TBD (diagnosis) | 02 | 2 | PERF-05 (SC1) | — | N/A | provoked run + analysis | cold-burst control at K = 3, then K = 6 if needed, or `npx playwright test --workers 6 --project <cold-phase projects>`; classify by § Diagnosis decision tree signatures | ❌ W0 (control) | ⬜ pending |
| 197-TBD (control) | 02/03 | 2-3 | PERF-05 (SC2) | — | N/A | negative control | `node`/`tsx tests/scripts/<cold-burst control> …` red on unfixed tree, green with fix, fix reverted and re-applied ≥ 2× on a pinned HEAD | ❌ W0 | ⬜ pending |
| 197-TBD (no budget) | final | last | PERF-05 (SC4) | — | N/A | static diff check | `git diff <phase base>..HEAD -- tests/tests/helpers/timeouts.ts tests/playwright.config.ts` shows no budget or retry increase; grep the fix commits for `timeout` / `retries` / `ATTEMPTS` changes | ✅ git | ⬜ pending |
| 197-TBD (full runs) | final | last | PERF-05 (SC3) | — | N/A | full E2E ×3 | full suite command ×3 serially (or refreshed `tests/scripts/determinism-batch.sh`) + both verdict scripts per run | ✅ wrapper; batch script needs refresh | ⬜ pending |
| 197-TBD (zero reopens) | final | last | PERF-05 (metric) | — | N/A | report scan | analysis script counts `cold-reopen` annotations in each full run's `results.json` = 0 | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Threat refs: T-197-01 secrets in sampled process arguments (information disclosure); T-197-02 stack keys or env printed into `devserver.log` (information disclosure). `tests/e2e-runs/` is git-ignored.

---

## Wave 0 Requirements

- [ ] In-run host sampler (with Linux PSI, guarded for its absence) in `tests/scripts/e2e-run.sh`, plus its green-path and void-path proof runs
- [ ] `DEBUG=vite:time,vite:deps` wiring for the dev server in `tests/scripts/e2e-run.sh`, with its overhead measured
- [ ] `cold-reopen` annotation in `signInFromCold` (`tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts`)
- [ ] Analysis script `tests/scripts/<analysis>.mjs` (duration ratio by phase against a reference run, first-request latency, crawl-end time, reload/rerun count, PSI and top-CPU in failure windows, `cold-reopen` count) and its unit tests under `tests/tests/utils/`
- [ ] Cold-start burst control script
- [ ] Baseline instrumented full run on this box (the reference; `tests/e2e-runs/` is absent in this checkout)
- [ ] `tests/scripts/determinism-batch.sh` refresh (`EXPECTED_EXECUTED` 165 → current listing, `--no-watch` / `--no-db-reset` pass-through) **or** a plan rule for N serial wrapper runs

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Classifying a red or provoked run into one of the five classes | PERF-05 (SC1) | The analysis script supplies the numbers; matching them to a class signature (§ Diagnosis decision tree) and checking every `route`/`routeUntilEnded` window in the trace is a reading step | For each red or provoked run: read the failed test's trace (network start/end/status, console), `devserver.log`, `host-state.log`, `heartbeat.log` and the analysis output; record the matching signature and the rejected ones |
| Box is otherwise idle during control and full runs | PERF-05 (SC2, SC3) | Sibling sessions (Phases 198-200) on the same 4-CPU box are outside the harness's control | Coordinate with the operator before each evidence run; confirm from the sampler's top-CPU samples that no foreign build or E2E run overlapped |
| Operator decision if the cause is class 3 (outside load) | PERF-05 (SC2) | A harness gate or a new void class changes CLAUDE.md policy, which only the operator decides | `checkpoint:decision` in the diagnosis plan, entered only if the evidence lands on class 3 |
| Whether a provoked failure satisfies "sampled during a failing run" | PERF-05 (SC1) | Interpretation of the criterion (Assumption A3) | Confirm with the operator before relying on the provoked control as the SC1 evidence |
| HEAD pinned across each control pair | PERF-05 (SC2) | Phase 198 may change the protected first load between arms | Record HEAD in each control arm; re-run the control after 198 lands if the named cause involves the protected load |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 2400s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
