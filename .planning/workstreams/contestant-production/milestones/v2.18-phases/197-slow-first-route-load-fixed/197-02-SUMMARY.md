---
phase: 197-slow-first-route-load-fixed
plan: 02
subsystem: e2e-harness
tags: [e2e, harness, analysis, vite-debug, cold-reopen]
requires:
  - 197-01 (host-state.log, --vite-debug)
provides:
  - tests/scripts/e2e-timing.mjs -> timing.json (ratioByPhase, devserver, heartbeat, failedWindows, coldReopens, void)
  - classifyTests records carry results[].startMs and annotations
  - signInFromCold leaves a cold-reopen annotation per opening whose wait runs out
affects: [197-04, 197-06, 197-07]
tech-stack:
  added: []
  patterns: [after-the-fact verdict-neutral analysis script, like e2e-evidence.mjs]
key-files:
  created:
    - tests/scripts/e2e-timing.mjs
    - tests/tests/utils/e2eTiming.test.ts
  modified:
    - tests/scripts/e2e-report.mjs
    - tests/tests/utils/e2eReport.test.ts
    - tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts
decisions:
  - "e2e-timing.mjs zero = earliest result startMs; heartbeat beats before it are counted in heartbeat.beforeRunStart, not in a phase bucket"
  - "devserver offsets (crawlEndedOffsetMs, firstAtOffsetMs) are read from the first ISO timestamp in devserver.log; vite:time lines are logged when a response ends"
  - "p95 is nearest-rank; a PSI maximum over samples that are all na is the string 'na'"
metrics:
  duration: ~2 h wall (most of it queued on the shared E2E lock)
  completed: 2026-11-28
requirements: [PERF-05]
---

# Phase 197 Plan 02: Post-run timing analysis and cold-reopen record Summary

`node tests/scripts/e2e-timing.mjs <run-dir> [--reference <dir>]` now turns a run directory into `timing.json`: the median duration ratio by run phase against a reference, Vite first-request latencies, the crawl-end time, optimizer reload counts, heartbeat lateness by phase, host state in each failed result's window and the `cold-reopen` count. `signInFromCold` records every opening whose sign-in-form wait runs out as a `cold-reopen` annotation. Its budget and attempt count are unchanged.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Additive startMs and annotations in classifyTests | c91fcca5d |
| 2 | e2e-timing.mjs and its process-level tests | 620ff72fd (RED), b5b3c0d2e (GREEN) |
| 3 | cold-reopen annotation in signInFromCold, provoked red + green auth-setup runs | 67d454fd3 |

## What was built

- **e2e-report.mjs:** each result now also has `startMs` (`Date.parse(startTime)`, `NaN` when missing). Each record also has `annotations`: the test's and every result's, as `{ type, description }`, with `description` defaulting to `''`, de-duplicated on type plus description, test annotations first. No existing field was renamed, removed or reordered. The only removed lines are the old docblock sentence and the old `results.map` line, which still carries `status` and `endMs`. `kindOf` and the cut-off rule are untouched.
- **e2e-timing.mjs** (270 lines, mode 644 like its siblings) has the same shape as e2e-evidence.mjs. Usage errors exit 2, a ReportError (on the run or on the reference) exits 3 naming its code, and the only file it writes is `timing.json` (one `writeFileSync`). The void marker is only labelled: the JSON gets `"void": true` and the console line says `VOID (...): not evidence`. Query strings and fragments are removed before a path is recorded (T-197-05; a unit test asserts that `?token_hash=SECRET123#frag` and `?v=abc` do not appear in timing.json or stdout). Durations ending in `ms` or `s` are parsed. Colour escapes are stripped. The reload counters are substring counts over every devserver.log line, including Vite's non-debug `[vite]` info lines. Each counter is separate, so the one line `optimized dependencies changed. reloading` increments both `depsChanged` and `reloading`.
- **Line formats confirmed** against `node_modules/vite/dist/node/chunks/node.js`: `timeMiddleware` (around line 19857) logs `${timeFrom(start)} ${prettifyUrl(url)}` from `res.end`; the crawl end is `debug$2("static imports crawl ended")` (line 35757); `optimized dependencies changed. reloading` is at 35692 and `Forced re-optimization of dependencies` at 28247. They were also checked against the real devserver.log of `tests/e2e-runs/197-01-proof`. On that run the script reports `/` at 8207.27 ms, crawl end at 185 ms and forced re-optimization 1.
- **Fixture:** `import { expect, test } from '@playwright/test'`. Inside the loop, when `formShown` is false, it pushes `{ type: 'cold-reopen', description: \`opening ${attempt} of ${signIn} showed no sign-in form within ${COLD_SIGN_IN_FORM_WAIT_MS} ms\` }` onto `test.info().annotations`. The TSDoc was extended in the present tense. `git diff 02e9d72ca..HEAD` on the fixture changes no line containing `COLD_SIGN_IN_ATTEMPTS =`, `COLD_SIGN_IN_FORM_WAIT_MS =`, `for (let attempt` or `timeout:` (grep exit 1).

## Verification

- TDD red, task 1: before the implementation, `yarn test:unit:tests e2eReport e2eSpecVerdict` had 4 failing cases out of 76: "names a test by its describe titles and its own, and sums its durations and error text" (its strict `toEqual` on `results` now includes `startMs`), "records each result start as startMs, and NaN when a result has no startTime", "merges the test annotations and every result annotation, description defaulting to empty" and "lists an annotation present on both the test and its result once". After the implementation all 76 passed.
- TDD red, task 2: before the script existed, `yarn test:unit:tests e2eTiming` failed all 17 cases (commit 620ff72fd). Afterwards 17/17 passed.
- Final: `yarn test:unit:tests e2eReport e2eSpecVerdict e2eTiming` passes 93/93 across 3 files.
- `node tests/scripts/e2e-timing.mjs; echo $?` prints `e2e-timing.mjs: <run-dir> is required` and then 2. `head -15` contains `Usage:` and "a bug here can never change a run's outcome".
- eslint and prettier are clean on all five touched files. `npx tsc --noEmit -p tests` is clean.

### E2E runs (targeted, project auth-setup: 2 auth-setup tests plus data-setup-base and data-teardown-base = 4)

Red (provoked: 1 ms wait as a scratch edit, restored inside the same locked shell). Exact command, as run:
```
cd /home/user/vaa-wt/p197 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && sed -i "s/const COLD_SIGN_IN_FORM_WAIT_MS = 10_000;/const COLD_SIGN_IN_FORM_WAIT_MS = 1;/" tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts && grep -q "const COLD_SIGN_IN_FORM_WAIT_MS = 1;" tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts || exit 1; (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-02-reopen-red --no-db-reset --no-watch --project auth-setup; rc=$?; git checkout -- tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts; exit $rc'
```
- `tests/e2e-runs/197-02-reopen-red`: wrapper-exit **1**, no void marker, restore ok. e2e-evidence: 4 total, 2 passed (data setup/teardown), 2 failed (both auth-setup tests: "The sign-in form did not appear in 3 openings").
- e2e-timing: `coldReopens.count` = **6** (3 per test, on both tests), with failedWindows for both. After the restore, `git status --porcelain -- tests` is empty.
- An earlier attempt of the same command was killed by my own tool timeout while it was still waiting for the lock, before the sed ran. No run dir was created and the tree stayed clean. It is not a run.

Green. Exact command, as run (the porcelain check was echoed before and inside the lock):
```
cd /home/user/vaa-wt/p197 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)]" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-02-reopen-green --no-db-reset --no-watch --project auth-setup'
```
- Tree-state rule: `git status --porcelain -- apps packages tests` was empty both before and inside the lock, at HEAD 67d454fd3 (started 2026-11-28T19:17Z). This worktree has no open red window.
- `tests/e2e-runs/197-02-reopen-green`: wrapper-exit **0**, no void marker. `e2e-evidence.mjs` exits 0 (4 passed). `e2e-spec-verdict.mjs` exits 0 (`VERDICT OK: 4 tests`).
- `coldReopens.count` = **0**.
- These two runs were made without `--vite-debug`, which the plan does not prescribe, so `viteTimeLines` is 0 in both.

Test-count delta against the last full run: auth-setup **0** (no spec added, renamed or retitled; the fixture change adds no test). Title pins: none.

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution and wrapper form.** Every lock the plan writes as `flock "$HOME/.openvaa-e2e.lock"` was run as `flock -o "$HOME/.openvaa-e2e-v2.lock"`, because the old lock is permanently held by dockerd. Each run also re-points the stack at this checkout inside the lock with `(yarn db:stop ... || true) && openvaa-stack-up`. The exact commands are quoted above.
2. **[Rule 1] One existing e2eReport case updated.** The plan requires the existing cases to pass unchanged, but "names a test by its describe titles..." asserts `results` with a strict `toEqual`, so a new field on a result necessarily fails it. Its expected objects now include `startMs`; its other assertions are unchanged. This was the fourth red case of task 1.
3. **[Rule 2] `heartbeat.beforeRunStart`.** Beats before the first test started (DB prep and dev-server start, most of a short run) fall in no phase bucket. They are now counted there instead of being silently dropped. The test was extended to cover it.
4. **Task 1 RED and GREEN share one commit (c91fcca5d).** The red was run and recorded above before the implementation, but it was not committed separately. Task 2 has separate test and feat commits.

## TDD Gate Compliance

Task 2: test commit 620ff72fd, then feat commit b5b3c0d2e. Task 1: red observed (4 named failures), committed together with the green (deviation 4).

## Known Stubs

None.

## Threat Flags

None. T-197-05: query strings and fragments are stripped, and a unit test asserts it. T-197-06: there is a single `writeFileSync` to `timing.json`, and the void case asserts that the directory listing is unchanged apart from timing.json and that results.json is byte-identical. T-197-07: the annotation is the only change, as the diff grep shows.

## Orchestrator record

- REQUIREMENTS: PERF-05 is NOT complete with this plan (analysis tooling and the record only). Do not tick it.
- STATE: plan 197-02 complete (3 tasks, 5 files). Decisions to add: "tests/scripts/e2e-timing.mjs writes timing.json (ratio by phase, Vite first requests, crawl end, reload counts, heartbeat by phase, failed-window host state, cold-reopen count), verdict-neutral"; "signInFromCold annotates every opening whose 10 s wait runs out as cold-reopen; zero cold-reopen across the closing full runs is a phase metric". Metric: 197-02, about 2 h wall, 3 tasks, 5 files.
- ROADMAP: phase 197 plan progress 2/7.

## Self-Check: PASSED

- Files: tests/scripts/e2e-timing.mjs, tests/tests/utils/e2eTiming.test.ts, tests/scripts/e2e-report.mjs, tests/tests/utils/e2eReport.test.ts and the fixture: FOUND.
- Commits c91fcca5d, 620ff72fd, b5b3c0d2e and 67d454fd3: FOUND in `git log 02e9d72ca..HEAD`.
- Run dirs tests/e2e-runs/197-02-reopen-red (wrapper-exit 1) and tests/e2e-runs/197-02-reopen-green (wrapper-exit 0): FOUND (git-ignored).
