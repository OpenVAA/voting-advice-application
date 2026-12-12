---
phase: 199-correctness-fixes
plan: 07
subsystem: phase-close
tags: [e2e, full-run, phase-close, verification]
requires: ["199-01", "199-02", "199-03", "199-04", "199-05", "199-06", "Phase 197 closed (operator, 2026-11-29)"]
provides:
  - "evidence/199-07-full-run.md: GATE=open, PHASE_E2E=green, per-project reconciliation, dev-server log scan, unit result"
  - "199-VALIDATION.md status complete, with approval recorded"
affects: [phase 199 verification, phases 201 and 202 (FIX-05 and FIX-10 are in place)]
tech-stack:
  added: []
  patterns: ["per-project count reconciliation from two results.json files (scratch counts.mjs)"]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/199-correctness-fixes/199-07-SUMMARY.md
  modified:
    - .planning/workstreams/contestant-production/phases/199-correctness-fixes/evidence/199-07-full-run.md
    - .planning/workstreams/contestant-production/phases/199-correctness-fixes/199-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/199-correctness-fixes/deferred-items.md
requirements-completed: [FIX-05, FIX-06, FIX-07, FIX-08, FIX-09, FIX-10]
decisions:
  - "The Phase 197 gate opens on the operator's close-on-evidence decision (2026-11-29). The plan's literal criterion (197-VERIFICATION.md passed, or ROADMAP Complete) is not visible in this branch's copies."
  - "Baseline for the count check: tests/e2e-runs/199-02-perm-closed-project (750 passed at 5796cb70a), the last full-suite execution on this branch"
  - "199-01 Back/Forward: keep as built (operator). A popstate navigation inside an entity does not refresh it."
metrics:
  duration: "gate check 2026-11-29T04:14Z (34f811c28); closing run 13:26:36Z-14:13:57Z (orchestrator); close-out documentation about 15 min"
  completed: 2026-11-29
---

# Phase 199 Plan 07: Phase close gate and closing full run Summary

**Phase 199 closes green. Phase 197's gate opened on the operator's close-on-evidence decision. One complete, non-void full-suite run at `ffe330b0e` (`tests/e2e-runs/199-full`) passed all 758 tests: 0 failed, 0 did not run, 0 flaky, wrapper exit 0. Every one of its 129 projects reconciles with the 750-test baseline plus the phase's deltas (perm-unnominated-entities +4, contestant-entry-phone +4). The dev-server log has 0 `reading 'map'` lines, and `yarn test:unit` passed 27/27 tasks on the same tree.**

## Tasks

| Task | Result | Commit |
|------|--------|--------|
| 1 Close gate | First check at `93ee0f986`: Phase 197 open, so no run was made. Re-check at `ffe330b0e`: `GATE=open`, and SUMMARYs 01-06 are present with their deltas tabled | `34f811c28` (first check), `d67127fdc` |
| 2 Full run, counts, log scan, unit | `PHASE_E2E=green` | `d67127fdc` |

## Orchestrator record

### Closing runs (made by the orchestrator, verified here from the run dir)

- **Full E2E:** `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && test -z "$(git status --porcelain -- apps packages tests)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-full --no-db-reset --no-watch'`
  - `head` ffe330b0e, `dirty_files=0`. Playwright started at 13:27:16Z on 3 workers. Result `758 passed (46.1m)`; `results.json` stats expected 758, unexpected 0, flaky 0, skipped 0. `exit`=0, `wrapper-exit`=0, no `VOID-host-suspend.txt` (`heartbeat_max_late_ms=207`), `restore: ok`. Both preflight checks passed (checkout and served project `…00e2`).
  - Counts: `counts.mjs 199-02-perm-closed-project/results.json 199-full/results.json` gives `projects 129 baseline 750 final 758 mismatches 0`. perm-unnominated-entities went from 70 to 74 and contestant-entry-phone from 24 to 28; all other projects are unchanged.
  - `grep -c "reading 'map'" tests/e2e-runs/199-full/devserver.log` gives `0`.
- **Unit:** `TURBO_ENV_MODE=loose yarn test:unit` at ffe330b0e: exit 0, `Tasks: 27 successful, 27 total`. The `[PromptRegistry] Variable validation failed` lines come from `@openvaa/frontend:build` and are warnings, not failures.

### Requirements closed by the phase

| Req | Plan | What now holds | Proof in the closing run |
|-----|------|----------------|--------------------------|
| FIX-05 | 199-01 | The entity load registers `app:contestant-entity`. The entity layout invalidates it from `afterNavigate` on every in-app navigation inside one entity, question to question included. It applies only changed data and keeps the last good data when the refresh fails. An administrator's nomination or answer change shows on the candidate's next in-app navigation | perm-unnominated-entities 74/74, including the four `follow:` tests |
| FIX-06 | 199-02 | `Input`'s select-multiple effect reads `value` through a local array, which is empty after a spread-parent reset, and drops unknown ids | contestant-journey `pageerror` assertion green; 0 `reading 'map'` in the dev-server log |
| FIX-07 | 199-03 | A multiple-text row fits 320 and 390 px. The label is `sr-only` while translations are hidden, and the 1280 px layout is unchanged | contestant-entry-phone 28/28, including the four phone tests |
| FIX-08 | 199-04 | Escape closes the navigation drawer in the shared `Layout` and returns focus to the menu button. Escape does nothing when the key was already handled or a modal is open | contestant-journey `closeNavByEscape()` steps green; `Layout` serves every project, and all of them are green |
| FIX-09 | 199-05 | A link-list answer renders one link per item. An invalid item renders nothing, and `checkUrl`/`sanitizeHtml` are kept | Component proof by design (199-05). Consumer projects green |
| FIX-10 | 199-06 | `t()` renders an omitted parameter as `''`. An override fills absent ICU arguments and falls back to the compiled message on a parse/format error or a missing date. A catalogue guard covers every compiled message | Unit catalogue guard green; `t()` serves every project, and all of them are green |

### Operator decision: 199-01 Back/Forward, keep as built

199-01 found that refreshing on a `popstate` (Back/Forward) broke contestant-entity-selection's pin "Back to the home reads nothing from the server" after a failed sign-out. The fix is `b2a8eaf0e`: `afterNavigate` also returns on `type === 'popstate'`. As a result, FIX-05 holds for in-app navigations (link, `goto`, form). A Back/Forward shows the browser's copy of the page until the next in-app navigation. The operator ruled to **keep this as built**. No change follows from it in this phase, and the closing run is green with that behaviour.

### Gate

- Phase 197 (PERF-05) was closed on evidence by operator decision on 2026-11-29, and PERF-05 is ticked with that annotation (orchestrator). On `gsd/v2.18-phase-197` this appears as `8d843c8e7` (decision), `c0342a4ab` (three green closing full runs, 750/750) and `073a52cf2` (197-07 complete).
- This branch's ROADMAP, REQUIREMENTS and STATE copies predate that close and still show 197 "Not started" and PERF-05 unticked. This plan does not edit them, as instructed.

## Deviations from Plan

**1. [Orchestrator] `4a0ce8b9e` style(199-02): a blank line separating the steps 12-13 header from its comment in `tests/tests/specs/contestant/contestant-journey.spec.ts`**
- A comment-hygiene layout fix made after 199-06. It changes no test or count (contestant-journey 3 tests before and after), and the closing run covers it.

**2. [Orchestrator, Rule 3 - Blocking] `ffe330b0e` test(dev-seed): a 60 s describe timeout on `packages/dev-seed/tests/cli/localityGuard.test.ts` › `seed CLI locality guard`**
- **Issue:** the pre-close `yarn test:unit` at `93ee0f986` failed three seed-CLI subprocess tests with `Test timed out in 5000ms` under load average 22.9 (logged in `deferred-items.md`).
- **Fix:** the describe now carries a 60 s timeout, matching the subprocess bound, as the teardown describe already did. This is a unit-test bound, not an E2E budget. The closing `yarn test:unit` at `ffe330b0e` is green, and the deferred item is marked resolved.

**3. [Orchestrator] Lock file, run-dir name and who ran it**
- The plan names `flock "$HOME/.openvaa-e2e.lock"` and `tests/e2e-runs/199-final`. The run used `flock -o "$HOME/.openvaa-e2e-v2.lock"`, the workstream's current lock. The `-o` keeps daemons the stack start spawns from inheriting the lock (199-02's deadlock). The run dir is `tests/e2e-runs/199-full`. The orchestrator made the stack start and the full run inside one lock hold. The evidence file quotes the command exactly as run.

**4. Gate criterion read through the operator decision**
- The plan's literal gate test (197-VERIFICATION `status: passed`, or ROADMAP `Complete`) is not met in this branch's files. The gate is opened by the operator's 2026-11-29 close-on-evidence decision, and the evidence file names its commits.

## SUMMARYs 01-06

All six exist, read as complete and end with `## Self-Check: PASSED`. 199-01, 02, 03 and 05 carry `requirements-completed`. 199-04 (FIX-08) and 199-06 (FIX-10) do not carry the key, but they name their requirement in `decisions`. This SUMMARY's `requirements-completed` lists all six.

## Threat Flags

None. This plan is verification only and changes no source.

## Self-Check: PASSED

- FOUND: evidence/199-07-full-run.md with exactly one `GATE=open` line and a `PHASE_E2E=green` line
- FOUND: 199-VALIDATION.md `status: complete`, with approval recorded
- FOUND: tests/e2e-runs/199-full (exit 0, results.json 758 expected)
- FOUND commits: 34f811c28, 4a0ce8b9e, ffe330b0e, d67127fdc, b2a8eaf0e
