---
phase: 251-ci-speed-and-tooling
plan: 08
subsystem: phase close
tags: [gates, e2e, full-run, todos]
requires: [251-07]
provides:
  - "every repository gate green at tip 9e6d4e383"
  - "one green full E2E run at that tip (tests/e2e-runs/251-final), judged against 250-rebased-ref"
  - "the phase's todo ledger"
affects: [infra/scripts/terraform-checks.test.ts, apps/docs (workflows page), .planning/todos]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/251-ci-speed-and-tooling/251-08-SUMMARY.md
  modified:
    - infra/scripts/terraform-checks.test.ts
    - apps/docs/src/routes/(content)/developers-guide/contributing/workflows/+page.md
    - .planning/todos/completed/2026-12-02-183-in-23-validation-glob-depth.md
    - .planning/todos/pending/2026-12-02-e2e-visual-timeout-line-not-yet-in-ci-or-staging.md
decisions:
  - "The full run is judged at tip 9e6d4e383 (after the two gate fixes). Only planning files changed after it"
metrics:
  duration: ~80 min (of which the full run took 49 min)
  completed: 2026-12-13
  tasks: 3
  commits: 3 + this SUMMARY
requirements-completed: [SC-2, SC-4, SC-5, SC-6]
---

# Phase 251 Plan 08: Phase close Summary

All eleven gates are green at the tip, after two fixes: a comment-hygiene break left by plan 05, and a docs table that plan 06 left unformatted. The phase's one full E2E run, `tests/e2e-runs/251-final`, is green: wrapper exit 0, not void, and 1029/1029 tests expected, each with a single result. Its titles match 250-rebased-ref exactly (symmetric difference 0), and so do its project counts. Of the 20 todos in scope, 17 are closed with `resolves_phase: 251` and 3 stay pending with dated notes.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | e611c7329 | `fix`: the Tree doc comment in terraform-checks.test.ts no longer has a forced line break (follows up 251-05) |
| 1 | 9e6d4e383 | `docs`: the workflows page table is prettier-formatted (follows up 251-06), and its trigger sentence says main.yaml ignores only Markdown under `.planning/` (follows up 251-05) |
| 3 | c3c4a457e | live-check lines added to the 183-in-23 todo and to the e2e-visual note (`--no-restore`) |

## Task 1: Gates at the tip

The first pass was at 9761560d9. `yarn format:check` and `yarn lint:check` were red there, and both are now fixed. The final pass was at 9e6d4e383, with `git status --short` empty.

| Command | Exit | Duration |
| ------- | ---- | -------- |
| `yarn install --immutable` | 0 | 2 s |
| `yarn dedupe --check` | 0 | 0 s |
| `yarn build` | 0 | 1 s (turbo cache) |
| `yarn format:check` | 0 (1 on the first pass) | 40 s |
| `yarn typecheck` | 0 | 41 s (25/25) |
| `yarn lint:check` | 0 (1 on the first pass) | 30 s |
| `yarn test:unit` | 0 | 160 s (27/27 turbo tasks, frontend 12199 passed / 33 skipped, tests 581, infra 1046) |
| `yarn workspace @openvaa/frontend check` | 0 | 27 s |
| `yarn workspace @openvaa/docs validate:links --check` | 0 | 3 s |
| `yarn audit:deps` | 0 (2 on the first try) | 10 s, `0 new advisory(ies) at high+, 0 accepted` |
| `yarn lint:workflows` | 0 | 1 s, actionlint found nothing in 4 workflows |

The two reds on the first pass:
- **format:check:** `apps/docs/.../contributing/workflows/+page.md` was unformatted. Plan 06 widened the table's `sql-lint` cell and did not realign the other rows.
- **lint:check:** `assert-comment-hygiene` rule 2 failed at `infra/scripts/terraform-checks.test.ts:35`, a comment line broken mid-sentence; the line came from plan 05. The guard counts only `.`, `!` and `?` as terminal punctuation, so I rewrote the comment as two sentences.

The first `yarn audit:deps` try exited 2 because the proxy dropped the TLS connection (`YN0001: Error: write ECANCELED Canceled because of SSL destruction`). This is a transport fault, not an advisory finding. The immediate rerun exited 0.

## Task 2: The full E2E run

Command: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/251-final --no-db-reset --no-watch --vite-debug`, with E2E_SLOW_HOST=1 (3 workers).

| Check | 251-final | 250-rebased-ref |
| ----- | --------- | --------------- |
| wrapper-exit / exit | 0 / 0 | 0 / 0 |
| VOID-host-suspend.txt | absent | absent |
| head | 9e6d4e383 (= the Task 1 tip) | — |
| worktree-status.txt | empty | — |
| tests | 1029, all `expected`, each with exactly 1 result | 1029 |
| unexpected / flaky / skipped / did not run | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| title multiset symmetric difference (project › file › describes › title) | 0 | — |
| projects with a count delta (139 projects) | none | — |
| Playwright duration | 48.2 min | 49.9 min |
| wrapper wall (`started` to `ended`) | 48.8 min | 50.6 min |
| closing restore | ok (stop 6 s, start 11 s) | ok |

**Deltas:** plans 01-07 record no test-count delta, and none is observed. `e2e-evidence.mjs` exited 0 on both run directories.

**Queue effect of admin-access in LONG_SERIAL_FIRST:** from `e2e-timing.mjs --schedule --graph` (the graph from `e2e-project-graph.mjs`) against both runs. admin-access shares phase 63 with contestant-identity-provider.

| | 250-rebased-ref | 251-final |
| - | --------------- | --------- |
| phase 63 makespan | 188.2 s | 170.1 s |
| phase 63 slack over its lower bound | 32.5 s | 4.1 s |
| straggler @ offset | admin-access @ 118 s | contestant-identity-provider @ 0 s |
| admin-access window | starts 118 s into the phase, 70 s wall | starts at the phase start, 107 s wall |

admin-access now starts with the phase and runs beside contestant-identity-provider. The phase is 18 s shorter, and almost all of the 32.5 s slack is gone. The project's own wall grew because it shares the slots from its start, but that is not on the critical path.

**Cold compile (plan 01's dev-toolchain dedupe):**

| | 250-rebased-ref | 251-final |
| - | --------------- | --------- |
| median duration ratio against the reference, by run phase (0-150 s / 150-300 s / rest) | 1 / 1 / 1 | 0.93 / 0.92 / 0.99 |
| first-request sum over 266 route documents | 50.6 s | 46.1 s |
| first-request sum over client nodes | 4.3 s | 3.7 s |
| slowest first request, `/` | 3.90 s | 3.93 s |
| static-imports crawl ended (offset from log start) | 0.07 s | 1.06 s |

No cold-compile regression shows. The crawl offset moved by 1 s, but it is measured from the log's first line, and first-route latency is unchanged. These times are reported only; they are not pass criteria.

## Task 3: Todo ledger

| Todo | Outcome | Plan | Proof or reason |
| ---- | ------- | ---- | --------------- |
| 2026-09-03-bg-shell-tracked | completed, resolves_phase 251 | 01 | `.bg-shell/` ignored, manifest untracked (030b620ea) |
| 2026-10-03-root-glob-devdependency-has-no-importer | completed | 01 | root `glob` removed (52a359127) |
| 2026-10-03-remove-docs-vitest-browser-config | completed | 01 | docs `client` project removed; 48 server tests kept (52a359127) |
| 2026-08-28-153-tsbuildinfo-prevention-via-tsbuildinfofile | completed | 01 | `tsBuildInfoFile` set in 3 workspaces (60417cecc) |
| 2026-10-03-ci-yarn-dedupe-check-decision | completed | 01 | lockfile deduped, CI step held by a test (48905d4b1, 0133bdda1); first-CI live check written |
| 2026-12-06-cross-spawn-waiver-recheck | completed | 01 | four checks re-run, audit 0 (fe014db21) |
| 2026-08-22-frontend-lint-script-covers-only-src | completed | 02 | `eslint .` across 11 workspaces, red/green plant |
| 2026-08-22-cjs-require-form-not-covered-by-store-guard | completed | 02 | 36-case `require()` matrix, red first |
| 2026-08-23-package-tests-outside-tsconfig-include | completed | 03 | `tsconfig.test.json` in 8 packages, 22 errors fixed |
| 2026-10-03-docs-scripts-tsconfig-does-not-typecheck | completed | 04 | docs scripts typecheck under the shared base (6fd9f856e) |
| 2026-09-07-typecheck-lint-and-format-the-project-scoped-query-fixtures | completed | 04 | fixtures typechecked, linted and formatted; self-test output identical (26d5b4061) |
| 2026-09-03-163-sql-in-lintstaged-prettier-glob | completed | 04 | `*.{css,json,md,sql}` red/green (d7de1cd2c) |
| 2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs | pending, dated note 2026-12-13 | 04 | the apps/docs abort is gone; `.mjs` scope still red (1033 + 71 + 295 errors), `needs_decision: yes` |
| 2026-09-02-chain-d-n1-planning-reference-scan | pending, dated note 2026-12-13 | 04 | the reference gate fails by 780 occurrences in 170 files; waits for a sweep phase |
| 2026-09-14-markdown-only-changes-can-break-tests-but-never-trigger-ci | completed | 05 | paths-ignore is `.planning/**/*.md` only, held by a test (06e2d33c1); first-CI live check written |
| 2026-10-01-docs-link-check-on-pull-requests | completed | 05 | `validate:links --check` step in the lint job, red/green; first-CI live check written |
| 2026-12-02-183-in-23-validation-glob-depth | completed | 05 | `find_roots` discovery, 27/27 (dd2191acb); first-CI live check added here (c3c4a457e) |
| 2026-12-02-yarn-cache-of-main-yaml-neither-restores-nor-saves | completed | 06 | every installing job held to `yarn-install` (3d5384af3); a second consecutive CI run's cache hit is owed |
| 2026-09-03-consolidate-supabase-hosting-ci-jobs | completed (CONSOLIDATE) | 06 | supabase-tests and supabase-types-drift folded into sql-lint (a2211d6fb); a green sql-lint CI run is owed |
| 2026-12-02-e2e-visual-timeout-line-not-yet-in-ci-or-staging | pending, dated note 2026-12-13 | 06 | closes when a CI run and a deploy/staging push carry the line; the note now also names the `--no-restore` live check |

`grep -l 'resolves_phase: 251' .planning/todos/completed/*.md | wc -l` gives 17, which meets the bar of 17 when plan 06 consolidates. Every closed todo keeps its `triage:` block and has a Resolution section.

The plan-07 carry-overs (`--no-restore` and the admin-access queue) were not todos. Their outcomes are in 251-07-SUMMARY and the timing table above.

## Deviations from Plan

**1. [Rule 1 - Gate] Two red gates at the first tip, each fixed in its own commit.** e611c7329 (comment hygiene, follows up 251-05) and 9e6d4e383 (prettier, follows up 251-06).

**2. [Rule 2 - Docs correctness] Stale trigger sentence.** The workflows page still said main.yaml skips "Markdown" changes. Since plan 05 it skips only Markdown under `.planning/`. This is fixed in the same docs commit as the formatting.

**3. `yarn audit:deps` exited 2 once.** The proxy dropped the TLS connection; the rerun exited 0. The audit itself found nothing.

**4. One timed wait.** While the run was in flight I used one foreground `until [ -f wrapper-exit ]` wait (≤ 590 s) before switching to the completion notification. It did not affect the run.

## Notes

- STATE.md and ROADMAP.md were not touched, per the orchestrator.
- deferred-items.md (plan 07's edge-runtime-log step) is unchanged and still deferred.
- The stack ended in its normal state: the restore came back ok and the edge-runtime container is running.

## Self-Check: PASSED

The commits e611c7329, 9e6d4e383 and c3c4a457e are in `git log`. `tests/e2e-runs/251-final/{wrapper-exit,results.json,summary.json}` exist, and `wrapper-exit` is 0.
