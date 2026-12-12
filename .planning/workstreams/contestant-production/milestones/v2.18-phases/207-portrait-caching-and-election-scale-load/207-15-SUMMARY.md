---
phase: 207-portrait-caching-and-election-scale-load
plan: 15
subsystem: review-gap-closure
tags: [gap-closure, code-review, load-05, load-06, perf-04, dev-seed, load-check, autosave, vite, e2e-full-run]
status: complete
requires: ["207-13", "207-14"]
provides:
  - "WR-01: load-accounts teardown and verify-clean touch only <prefix>NNNN@<domain> and refuse to run without --email-domain (33c1a6f67)"
  - "WR-04: no decision id in the dev-seed teardown comments (d9aa05790)"
  - "WR-05: an autosave write with no bound target fails explicitly and writes nowhere (4cdba5b82)"
  - "WR-02: the hosted-settings page says how long a deleted or replaced portrait stays served; the choice routed to phase 210 (cf58a764d)"
  - "the verifier's three human items routed to phase 210 by pending todos and a VERIFICATION addendum (c6d3a5cf1)"
  - "WR-06: a candidate session that ends silently counts in journey_failed, thresholded per step by figure.mjs (dcde57354)"
  - "WR-03: infra/scripts/load-check/measure-candidate-shape.mjs, the shape's measuring script beside the harness (a1158c257)"
  - "the review disposition: WR-01, 03, 04, 05 and 06 fixed; WR-02 and IN-01..IN-10 deferred (883848e1e)"
  - "fix 6a5fe9092: the admin contestant form announces its result after the page's data reloads"
  - "style 88417947f: measure-candidate-shape.mjs's doc comment passes the comment-hygiene gate (one line per paragraph)"
  - "fix 142a5c410: the dev server drops a hot update for a .svelte-kit/generated file whose content is unchanged (apps/frontend/vite.ignoreUnchangedGenerated.ts)"
  - "the phase-end full run tests/e2e-runs/207-final-full-5: 1018/1018 at 142a5c410, deltas +0 against 207-final-full-4, titles equal"
affects: ["phase 210 (the portrait-cache lifetime decision and the D-85 dashboard values, by pending todos)", "every E2E run on a loaded host (no reload from a late watcher notice of an unchanged generated file)"]
key-files:
  created:
    - infra/scripts/load-check/measure-candidate-shape.mjs
    - apps/frontend/vite.ignoreUnchangedGenerated.ts
    - apps/frontend/vite.ignoreUnchangedGenerated.test.ts
    - .planning/todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md
    - .planning/todos/pending/2026-12-10-207-d85-dashboard-values.md
    - .planning/debug/resolved/voter-journey-optb-dev-reload.md
  modified:
    - packages/dev-seed/src/loadAccounts.ts
    - packages/dev-seed/src/cli/load-accounts.ts
    - packages/dev-seed/src/cli/load-accounts-help.ts
    - packages/dev-seed/src/cli/teardown.ts
    - packages/dev-seed/tests/loadAccounts.test.ts
    - packages/dev-seed/tests/cli/load-accounts.test.ts
    - packages/dev-seed/README.md
    - infra/scripts/load-check/candidate-journey.js
    - infra/scripts/load-check/candidate-journey-shape.json
    - infra/scripts/load-check/candidate-load-check.sh
    - infra/scripts/load-check/figure.mjs
    - infra/scripts/load-check/README.md
    - infra/scripts/load-check.test.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
    - "apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte"
    - apps/frontend/vite.config.ts
    - apps/frontend/tsconfig.json
    - apps/frontend/README.md
    - "apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md"
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-07-shape.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-REVIEW-DISPOSITION.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VERIFICATION.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VALIDATION.md
    - .planning/workstreams/contestant-production/STATE.md
    - .planning/workstreams/contestant-production/ROADMAP.md
tech-stack:
  added: []
  patterns:
    - "a dev-server-only Vite plugin records each generated module's served content in transform and drops a hot update whose content on disk is unchanged"
    - "a status announcement that reports a server result is made after the page's data reload, in a finally, so it never runs ahead of the data it describes"
key-decisions:
  - "207-15-A (operator): the code review and the verification are closed by option A: WR-01, 03, 04, 05 and 06 fixed; WR-02 documented and routed to phase 210; IN-01..IN-10 not taken; the verifier's human items routed to phase 210; k6 not re-run on staging"
  - "Two load-exposed defects found by the plan's targeted runs were fixed in the plan (6a5fe9092, 142a5c410) rather than deferred, since a red targeted run blocks the plan"
requirements-completed: [PERF-04, LOAD-05, LOAD-06]
metrics:
  started: 2026-12-10T07:39Z
  completed: 2026-12-10T19:30Z
  duration: about 12 h wall clock, most of it targeted E2E runs on a heavily loaded host and the full run (36.3 min)
actuals:
  tokens: 19000
  tasks: 6
  commits: 12
plan_head_before: d788945fb13935620d4a078f5054bc9bf3f1467b
plan_head_after: 88417947fb6e81a3d6ea78b20db36c5a2f8c042f
---

# Phase 207 Plan 15: The code review closed by option A, and the phase-end full run 1018/1018 Summary

**The phase 207 code review is closed by option A (decision 207-15-A).** Five warnings are fixed where they are:

- WR-01: the load-account teardown cannot reach an address outside `<prefix>NNNN@<domain>`.
- WR-05: an autosave write with no bound entity fails and writes nowhere.
- WR-06: a candidate session that ends silently counts as a failed journey.
- WR-03: the shape's measuring script ships beside the harness.
- WR-04: no decision id remains in a comment the phase added.

WR-02 is documented and its decision routed to phase 210, and the verifier's three human items are routed to phase 210.
Two load-exposed defects surfaced in the plan's targeted runs, and both were fixed:

- the admin contestant form announced its result before its data reloaded;
- the dev server full-reloaded open pages on late watcher notices of unchanged generated files.

The phase-end full run `207-final-full-5` is green at the plan's last code commit `142a5c410`: 1018/1018, deltas +0
against `207-final-full-4`.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| plan | The gap-closure plan and decision 207-15-A | `fefc0d1e6` | `207-15-PLAN.md`, `207-OPERATOR-DECISIONS.md` |
| 1 | WR-01: load-accounts teardown and verify-clean scoped to the address shape | `33c1a6f67` | `packages/dev-seed/src/loadAccounts.ts`, `src/cli/load-accounts.ts`, `src/cli/load-accounts-help.ts`, the two tests, `README.md`, `infra/scripts/load-check/README.md`, `evidence/207-session-1.sh`, `evidence/207-session-1-selftest.sh` |
| 2 | WR-04: comment hygiene in the dev-seed teardown | `d9aa05790` | `packages/dev-seed/src/cli/teardown.ts` |
| 3 | WR-05: an autosave write with no bound target fails explicitly | `4cdba5b82` | `answerAutosave.svelte.ts`, `answerAutosave.svelte.test.ts` |
| 6a | WR-02: the portrait lifetime on delete, documented and routed | `cf58a764d` | hosted-settings page, `todos/pending/2026-12-10-207-portrait-cache-lifetime-on-delete.md` |
| 6b | The verifier's three human items routed to phase 210 | `c6d3a5cf1` | `todos/pending/2026-12-10-207-d85-dashboard-values.md`, `207-VERIFICATION.md` |
| 4 | WR-06: silent session ends counted in `journey_failed` | `dcde57354` | `candidate-journey.js`, `figure.mjs`, `candidate-load-check.sh`, `load-check.test.ts`, `README.md` |
| 5 | WR-03: `measure-candidate-shape.mjs` beside the harness | `a1158c257` | `infra/scripts/load-check/measure-candidate-shape.mjs`, `candidate-journey-shape.json`, `README.md`, `evidence/207-07-shape.md` |
| 6c | The review disposition | `883848e1e` | `207-REVIEW-DISPOSITION.md` |
| deviation | The admin contestant form's result announced after its data reload | `6a5fe9092` | `apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte` |
| deviation | The dev server ignores a late notice of an unchanged generated file | `142a5c410` | `apps/frontend/vite.ignoreUnchangedGenerated.ts` (+ test), `vite.config.ts`, `tsconfig.json`, `README.md` |
| deviation | The shape-measuring script's doc comment, one line per paragraph (comment hygiene) | `88417947f` | `infra/scripts/load-check/measure-candidate-shape.mjs` |

## E2E

### Targeted runs (all under `tests/e2e-runs/`)

The plan names four projects that drive answer saving in the Contestant App. `perm-candidate-editing` with its
dependencies runs 112 projects (820 tests), among them `perm-answers-locked` (6), `perm-organization-editing` (47),
`contestant-journey` (3) and `voter-journey` (2). Its last run therefore covers all four. The host was heavily loaded
by unrelated processes all day, with load 15 to 60 during the red runs.

| Run | HEAD | Result | Reading |
|---|---|---|---|
| `207-15-contestant-journey`, `-perm-answers-locked`, `-perm-candidate-editing`, `-perm-organization-editing` | `4cdba5b82` | wrapper exit 4, no spec ran | the run environment lacked the stack's keys; the runner was given the 207-12-B environment |
| `207-15-contestant-journey-2` | `4cdba5b82` | **green 7/7** | |
| `207-15-perm-answers-locked-2` | `cf58a764d` | red 357 passed, 14 failed, 46 did not run | `contestant-a11y-scan` timeouts under host load |
| `207-15-perm-organization-editing-2` | `c6d3a5cf1` | red 395 / 9 / 131 | the same |
| `207-15-perm-candidate-editing-2` | `c6d3a5cf1` | red 309 / 22 / 478 | the same |
| `207-15-perm-candidate-editing-3` | `a1158c257` | void (exit 8, host suspend) | not evidence; rerun as `-3-rerun` |
| `207-15-perm-candidate-editing-3-rerun`, `-4` | `883848e1e` | red 406 / 1 / 411 each | `contestant-journey` timed out under load |
| `207-15-perm-candidate-editing-5` | `883848e1e` | void (exit 8) | not evidence; `-5-rerun` red 408 / 1 / 411 |
| `207-15-perm-candidate-editing-6` | `6a5fe9092` | red 336 / 6 / 478 | `admin-contestants` address announcement ahead of its reload, fixed in `6a5fe9092`; the rest load timeouts |
| `207-15-perm-candidate-editing-7` | `6a5fe9092` | red 408 / 1 / 411 | `voter-journey` Opt-B: a dev-server full reload mid-walk, fixed in `142a5c410` |
| `207-15-voter-journey` | `6a5fe9092` | red 3/4, with the reload probe (R1) | the reproduction, without the fix |
| `207-15-voter-journey-2`, `-3` | `6a5fe9092` + uncommitted fix | green 4/4 (R2 with the probe, R3 plain) | |
| `207-15-voter-journey-4` | `142a5c410` | **green 4/4** | no reload line in the dev-server log |
| `207-15-perm-candidate-editing-8` | `142a5c410` | **green 820/820** | `E2E_SLOW_HOST=1`, load about 9 to 12; every project equal to its `207-final-full-4` count |

### The phase-end full run

207-15 is the phase's final plan, and code changed since `207-final-full-4`, so the phase's one full run was made at the
plan's last code commit.

run-dir 207-final-full-5: tests/e2e-runs/207-final-full-5

- **HEAD:** `142a5c41054a352730bc4ec31cc4d9bb6160c8db`. The tree outside `apps/docs` (residue) and the untracked
  `docs/.svelte-kit/`, `frontend/`, the workstream `state.json` and this plan's debug note was clean.
- **Run:**
  - Started 18:27:40Z and ended 19:04:34Z (36.3 min) with `FRONTEND_PORT=5273 E2E_SLOW_HOST=1`, `--no-db-reset
    --no-watch`, 3 workers, and the 207-12-B environment.
  - It started after a wait for a quiet host, at load 9.48 / 11.94, and nothing heavy ran beside it.
- **Result:** **green**. 1018 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. Wrapper exit 0, no
  `VOID-host-suspend.txt`, preflight 1 success and 0 failures, restore ok.
- **Dev-server log:** `grep -c 'page reload'` gives 0.
- **Against `207-final-full-4` (1018/1018 at `0886c8984`):** 138 projects in both runs and equal project sets. Per-project
  count deltas: none. Per-project title sets are equal.
- **Summed deltas of the plans since `207-final-full-4`:** +0, because 207-15 changed no file under `tests/`. Expected
  1018, measured 1018.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The admin contestant form announced its result before its data reloaded**
- **Found during:** the targeted run `207-15-perm-candidate-editing-6` (`admin-contestants` "address: a taken and a
  placeholder-domain address are refused", red under host load)
- **Issue:** the success branch announced the result before `update()` reloaded the page's data. A status line could
  therefore report an address change that the account list did not yet show, and under load the reload outlasted the
  spec's 5 s wait after the notice.
- **Fix:** the success branch announces after the reload, in a `finally` so a failed reload still announces, as the
  refusal branch already did.
- **Files modified:** `apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte`
- **Commit:** `6a5fe9092` (fixed at top level by the orchestrator)

**2. [Rule 1 - Bug] The dev server full-reloaded open pages on late notices of unchanged generated files**
- **Found during:** the targeted run `207-15-perm-candidate-editing-7` (`voter-journey`: after Skip on Opt-A, the
  deselected Opt-B category's intro appeared)
- **Issue:** the wrapper starts the dev server after `yarn dev:clean`, so SvelteKit's start-up sync writes every
  `.svelte-kit/generated` file afresh. On the loaded macOS host the watcher received those writes' notices seconds
  late and in repeated batches. Vite answered each notice for a served module with a full reload, though the bytes had
  not changed, and the reload re-seeded the voter's in-memory category selection.
- **Fix:** a dev-server-only plugin, `apps/frontend/vite.ignoreUnchangedGenerated.ts`, first in `vite.config.ts`. It
  records each generated module's content in `transform` and drops the file's hot update while the content on disk is
  still the served content. A real regeneration still reloads.
- **Tests:** nine unit tests. A red/green reproduction with an identical-rewrite probe (`207-15-voter-journey` red,
  `-2` and `-3` green). Then `-4` and `-perm-candidate-editing-8` green on the commit, and the full run with no
  reload line.
- **Root-cause note:** `.planning/debug/resolved/voter-journey-optb-dev-reload.md` (resolved, committed with this
  SUMMARY)
- **Files modified:** `apps/frontend/vite.ignoreUnchangedGenerated.ts`, `apps/frontend/vite.ignoreUnchangedGenerated.test.ts`,
  `apps/frontend/vite.config.ts`, `apps/frontend/tsconfig.json`, `apps/frontend/README.md`
- **Commit:** `142a5c410` (fixed at top level by the orchestrator)

**3. [Rule 1 - Bug] The comment-hygiene gate was red on the shape-measuring script**
- **Found during:** the close's re-run of the plan's verifies at `142a5c410`
- **Issue:** WR-03's rewrite of the header of `infra/scripts/load-check/measure-candidate-shape.mjs` (`a1158c257`)
  wrapped its paragraphs, and `yarn assert:comment-hygiene` refused 10 lines under its forced-line-break rule. Task 2's
  hygiene verify had run before Task 5, so nothing caught it.
- **Fix:** each paragraph and the example command are now one line each, with the words unchanged. The gate gives 0
  violations; prettier, eslint, `node --check` and the infra unit tests (66) pass.
- **Files modified:** `infra/scripts/load-check/measure-candidate-shape.mjs`
- **Commit:** `88417947f`. It is comment-only, in an infra script that the frontend does not serve, so the full run at
  `142a5c410` stands for the served tree.

**4. [Plan-shape] Task order**
- Tasks 4 and 5 were committed after Task 6's documentation commits. The tasks are independent.

## Operator decisions

- **207-15-A** (in `207-OPERATOR-DECISIONS.md`, recorded in `fefc0d1e6`). Option A closes the review and the
  verification. The alternatives were (B) fix everything including the info items, and (C) defer all findings to
  phase 210. To reverse it, revert the 207-15 commits and reopen the dispositions.
- No new operator decision was taken in this close.

## LOAD-06

LOAD-06's measured result stands: session 2 (207-12, `PEAK_MET=yes figure=75 peak=50`) is not re-run. Its figures
**predate WR-06's stricter accounting**, so a session that ended silently on a 200 without a readable version, or on a
protected `__data.json` redirect, was not counted as failed then. Under 207-15-A this is accepted rather than re-measured
on staging. Phase 210's pre-launch load check runs the harness with the `journey_failed` threshold.

## Verification

| Check | Result |
|---|---|
| Plan verifies, re-run at the close | infra load-check unit 66 passed; `candidate-load-check.sh --self-test` `cases=36 failed=0`; frontend `src/lib/contestant/utils` + `vite.ignoreUnchangedGenerated.test.ts` exit 0; session self-test `ALL 48 SCENARIOS PASSED (468 checks)`; dev-seed unit 1290/1290 with the stack's environment (the first attempt, without `SUPABASE_URL`, was red only by the integration tier's own did-not-run guard); `assert:comment-hygiene` 10 violations at `142a5c410`, 0 after `88417947f` |
| The 22 `assert:*` scripts of `lint:check`, `eslint tests`, eslint on every touched source file | all exit 0 (at `88417947f`) |
| Frontend typecheck and unit at `142a5c410` | typecheck 0 errors; 420 files, 12026 passed, 33 skipped |
| Targeted E2E after the last code commit | `207-15-perm-candidate-editing-8` 820/820; `207-15-voter-journey-4` 4/4; `207-15-contestant-journey-2` 7/7 (before the two fixes, which do not touch the Contestant App's answer path) |
| Phase-end full E2E | `207-final-full-5` 1018/1018, deltas +0, titles equal; `206-run-check.py <this SUMMARY> 207-final-full-5 --green` exit 0 |

## Threat model

- **T-207-46:** mitigated by Task 1, with a unit test of another domain.
- **T-207-47:** mitigated by Task 3, with a unit test of a store that binds no saver.
- **T-207-48:** mitigated by Task 4, through the `journey_failed` threshold.
- **T-207-49:** transferred to phase 210 by the pending todo.
- **T-207-SC:** no package was installed.
- **The `142a5c410` plugin:** it runs only in the dev server (`apply: 'serve'`) and reads files that the server itself
  generated. It adds no network, auth or data surface.

## Notes for later

- Phase 210 owns two new pending todos: `2026-12-10-207-portrait-cache-lifetime-on-delete.md` and
  `2026-12-10-207-d85-dashboard-values.md`.
- `207-final-full-5` is the last full run on record and the baseline for the next phase's deltas.
- On a loaded host, `E2E_SLOW_HOST=1` and a wait until load1 < 10 and load5 < 12 gave a green run where the same tree
  was red at load 15 to 60.

## Self-Check: PASSED

- FOUND: `infra/scripts/load-check/measure-candidate-shape.mjs`, `apps/frontend/vite.ignoreUnchangedGenerated.ts` (+ test),
  both pending todos, `.planning/debug/resolved/voter-journey-optb-dev-reload.md`, `tests/e2e-runs/207-final-full-5/summary.json`
- FOUND (ancestors of HEAD): `fefc0d1e6`, `33c1a6f67`, `d9aa05790`, `4cdba5b82`, `cf58a764d`, `c6d3a5cf1`, `dcde57354`,
  `a1158c257`, `883848e1e`, `6a5fe9092`, `142a5c410`, `88417947f`
- `206-run-check.py 207-15-SUMMARY.md 207-final-full-5 --green` exit 0
