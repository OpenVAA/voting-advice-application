---
phase: 207
slug: portrait-caching-and-election-scale-load
status: approved
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-05
---

# Phase 207 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (frontend, app-shared, dev-seed, `infra/scripts` via `infra/vitest.config.ts`); bash self-tests (`load-check.sh`, `candidate-load-check.sh`, the session-1 script); Playwright 1.63 through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vite.config.*`, `packages/dev-seed/vitest` defaults, `infra/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | the touched file: `cd apps/frontend && npx vitest run <file>`; `yarn workspace @openvaa/dev-seed vitest run <file>`; `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts`; `infra/scripts/load-check.sh --self-test` |
| **Full suite command** | `yarn test:unit` (includes `test:unit:infra`); the phase's full E2E run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-full --no-db-reset --no-watch` (plan 08) |
| **Estimated runtime** | quick: under 60 s; `yarn test:unit` about 5 min; full E2E about 45-60 min |

---

## Sampling Rate

- **After every task commit:** the touched test file(s); for infra tasks also the wrapper self-test(s).
- **After every plan:** `yarn test:unit` and the plan's E2E budget (`207-01-PLAN.md` § Execution conventions): 02 makes the red/green `voter-portrait-cache` runs and the covering `--project perm-closed-project` run for plans 01, 03, 04 and 05; 06 and 07 have no served change. Package-wide unit gates follow the extended tree-state rule (no sibling red window in the package).
- **Before `/gsd:verify-work`:** plan 08's full run green against `209-full-2` (973) + the summed deltas: phase 206 +43 (`contestant-entry-phone` +39, `contestant-identity-provider` +4) and 207-02 +1 (`voter-portrait-cache`) = 1017 (the plan text's 974 predates phase 206's merge onto this tree).
- **Max feedback latency:** 60 s for the per-task commands.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 207-01-01 | 01 | 1 | PERF-04 | T-207-01 | fixed rendition query, never user input | unit (red first) | `cd apps/frontend && npx vitest run src/lib/api/adapters/supabase/utils/storageUrl.test.ts …/parseJsonbColumn.test.ts …/dataProvider/supabaseDataProvider.test.ts …/dataWriter/supabaseDataWriter.test.ts` | ✅ extend | ✅ green |
| 207-01-02 | 01 | 1 | PERF-04 | T-207-03 | fresh UUID path per upload; immutable lifetime | unit (red first) | `cd apps/frontend && npx vitest run …/entityImageUpload.test.ts …/supabaseDataWriter.test.ts && yarn workspace @openvaa/dev-seed vitest run tests/supabaseAdminClient.test.ts` | ✅ extend | ✅ green |
| 207-01-03 | 01 | 1 | PERF-04 | T-207-04 | portrait kept when transformations are off; fallback reset on a new image | component (red first) | `cd apps/frontend && npx vitest run src/lib/components/avatar/` | ❌ W0 (Avatar.svelte.test.ts) | ✅ green |
| 207-06-01 | 06 | 1 | LOAD-05 | T-207-12..T-207-14b | target allow-list and key check unchanged; local Supabase only for a local base; only the pinned staging ref for staging | self-test + unit | `infra/scripts/load-check.sh --self-test && yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` | ✅ extend | ✅ green |
| 207-06-02 | 06 | 1 | PERF-04, LOAD-05 | T-207-15 | headers read into a counter only | unit (red first) | same as 207-06-01 | ✅ extend | ✅ green |
| 207-06-03 | 06 | 1 | LOAD-05 | — | — | local smoke | `grep -E "k6_exit=(0|99)" evidence/207-06-local-voter-smoke.md` | ❌ (written by the task) | ✅ green |
| 207-03-01 | 03 | 2 | LOAD-05 | T-207-05 | follow-up write bound to the staged entity | unit red | `cd apps/frontend && npx vitest run src/lib/contestant/utils/answerAutosave.svelte.test.ts src/lib/contexts/contestant/entityUserDataState.svelte.test.ts` | ✅ extend | ✅ green |
| 207-03-02 | 03 | 2 | LOAD-05 | T-207-05, T-207-06 | RLS and OV007 unchanged; no text logged | unit green | same as 207-03-01 | ✅ | ✅ green |
| 207-04-01 | 04 | 2 | LOAD-05 | T-207-07b | no portrait upload when the template turns it off | unit (red first) | `yarn workspace @openvaa/dev-seed vitest run tests/writer.test.ts tests/template` | ✅ extend | ✅ green |
| 207-04-02 | 04 | 2 | LOAD-05 | T-207-07a | `load-served` writes no settings | unit (red first) | `yarn workspace @openvaa/dev-seed vitest run tests/templates/load.test.ts tests/assertKnownRowProps.builtins.test.ts` | ❌ W0 (templates/load.test.ts) | ✅ green |
| 207-05-01 | 05 | 3 | LOAD-05 | T-207-07c | project-scoped teardown never reopens a project | unit (red first) | `yarn workspace @openvaa/dev-seed vitest run tests/cli/teardown.test.ts tests/cli/localityGuard.test.ts` | ✅ extend | ✅ green |
| 207-05-02 | 05 | 3 | LOAD-05 | T-207-07..T-207-10 | remote only for the staging ref with `--confirm-ref`; paged teardown; verify-clean; refusals; no secret in output | unit (red first) | `yarn workspace @openvaa/dev-seed vitest run tests/loadAccounts.test.ts tests/cli/load-accounts.test.ts tests/serviceRoleClientCallSites.test.ts tests/projectScopingGate.test.ts` | ❌ W0 (both test files) | ✅ green |
| 207-05-03 | 05 | 3 | LOAD-05 | T-207-08 | read-back 0/0/0 | local integration | `grep -E "clean_users=0" evidence/207-05-local-integration.md` | ❌ (written by the task) | ✅ green |
| 207-02-01 | 02 | 4 | PERF-04 | T-207-16 | non-vacuous cache assertion | E2E red | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/207-02-red.sh` | ❌ W0 (voter-portrait-cache.spec.ts) | ✅ green |
| 207-02-02 | 02 | 4 | PERF-04 | T-207-17 | read-only spec in the anchor | E2E green + covering | `tests/scripts/e2e-run.sh … --project voter-portrait-cache`; `… --project perm-closed-project` | ✅ after 02-01 | ✅ green |
| 207-07-01 | 07 | 4 | LOAD-05 | — | shape file holds templates, no ids | local measurement | `node -e '…candidate-journey-shape.json…'` (plan 07 Task 1 verify) | ❌ (written by the task) | ✅ green |
| 207-07-02 | 07 | 4 | LOAD-05 | T-207-18..T-207-21 | no secret, no `/auth/v1/`, POST allow-list, accounts outside repo, pinned staging ref | static unit + self-test (red first) | `infra/scripts/load-check/candidate-load-check.sh --self-test && yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` | ❌ W0 (candidate-journey.js cases, README SC5 case) | ✅ green |
| 207-07-03 | 07 | 4 | LOAD-05 | T-207-20 | evidence redacts keys | local dry run | `grep -E "figure_sessions_per_minute=" evidence/207-07-local-dry-run.md` | ❌ (written by the task) | ✅ green |
| 207-08-01 | 08 | 5 | PERF-04, LOAD-05, LOAD-06 | T-207-23..T-207-27 | override-plan and restore gates; staging-host gate; zero read-back gates; no secret in the record | stubbed self-test | `bash evidence/207-session-1-selftest.sh` | ❌ W0 (session script and self-test) | ✅ green |
| 207-08-02 | 08 | 5 | PERF-04, LOAD-05 | — | — | full E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-full --no-db-reset --no-watch` | ✅ | ✅ green (1017/1017, `evidence/207-08-full-run.md`) |
| 207-09-01 | 09 | 6 | LOAD-05, LOAD-06 | — | — | operator decision | — | — | ✅ answered (override, D-83 peak, password only) |
| 207-09-02 | 09 | 6 | PERF-04, LOAD-05, LOAD-06 | T-207-28, T-207-29 | hosted settings only through Terraform | operator session | session 1 script (operator) | — | ✅ ran 2026-12-09 (steps 0–11, `SESSION_COMPLETE=yes`) |
| 207-09-03 | 09 | 6 | PERF-04, LOAD-05, LOAD-06 | T-207-28, T-207-30 | no secret in evidence; clean-up lines all zero | record check | `grep -E "LOAD06_NEEDED=(yes|no)" evidence/207-09-session-1.md` | ✅ | ✅ green (`LOAD06_NEEDED=yes`, secret grep 0) |
| 207-10-01 | 10 | 7 | LOAD-06 | T-207-31 | the token limit raised only in the staging root's tracked tfvars, sized to the peak; module default unchanged | module test + record check | `terraform -chdir=infra/modules/supabase test -no-color` (`auth_rate_limit_override_is_sent`, 17 passed); `grep GOVERNING_KEY=rate_limit_token_refresh evidence/207-10-auth-key.md` | ✅ extend | ✅ green |
| 207-10-02 | 10 | 7 | LOAD-06 | T-207-33 | k6's refusals are the count of record; log lines a lower bound | unit + self-test (red first) | `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts && bash infra/scripts/load-check/candidate-load-check.sh --self-test` (`cases=35 failed=0`) | ✅ extend | ✅ green |
| 207-11-01 | 11 | 8 | LOAD-06 | T-207-34, T-207-35 | one-change gate on the saved plan; secrets never written or printed; re-plan and read-back | stubbed self-test | `bash evidence/207-session-1-selftest.sh` | ✅ extend | ✅ green |
| 207-11-02 | 11 | 8 | LOAD-06 | T-207-37 | k6 refusals recorded per step; native terraform gated before any write | stubbed self-test | same as 207-11-01 | ✅ extend | ✅ green |
| 207-11-03 | 11 | 8 | LOAD-06 | T-207-36 | deploy snapshot equal outside `.planning/`, empty under it, pushed without force | stubbed self-test | same as 207-11-01 (37 scenarios) | ✅ extend | ✅ green |
| 207-14-01 | 14 | 8 | LOAD-06 | T-207-44 | sizing rule beside the defaults table; defaults unchanged | docs + unit | `yarn vitest run --config infra/vitest.config.ts hosted-settings-reference` (22 passed) + plan 14 Task 1 verify | ✅ extend | ✅ green |
| 207-14-02 | 14 | 8 | LOAD-06 | T-207-45 | the verify budget's residual routed to phase 210 | docs grep | plan 14 Task 2 verify (`TASK2_VERIFY_OK`) | ✅ extend | ✅ green |
| 207-12-01 | 12 | 9 | PERF-04, LOAD-05, LOAD-06 | — | — | phase-end gates + full E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-final-full-3 --no-db-reset --no-watch` + `206-run-check.py --green` | ✅ | ✅ green (1018/1018 at `c07971dfe`, `evidence/207-12-full-run.md`) |
| 207-12-02 | 12 | 9 | LOAD-06 | T-207-38..T-207-41 | hosted settings only through Terraform; only the named deploy run approved; teardown read back at zero | operator session | session script, session 2 (orchestrator, unattended) | — | ✅ ran 2026-12-09 (`SESSION_COMPLETE=yes`, attempt `207-12-2` bound) |
| 207-12-03 | 12 | 9 | LOAD-06 | T-207-38 | no secret in evidence; clean-up lines all zero | record check | `grep -E '^PEAK_MET=(yes\|no) figure=' evidence/207-12-session-2.md` | ✅ | ✅ green (`PEAK_MET=yes figure=75 peak=50`, secret grep 0) |
| 207-13-01 | 13 | 10 | LOAD-06 | T-207-42, T-207-43 | no `.planning/` path in the published commit; tree equal to HEAD outside it; local trufflehog scan with the job's version and arguments; a non-`.md` path so `paths-ignore` cannot drop the run | record check | plan 13 Task 1 verify (readiness lines + `refs/evidence/207/ci`) | ✅ | ✅ green (attempt 2: `PUSH_COMMIT` `984cf30cc`, `PUSH_PLANNING_PATHS=0`, `SCAN_EXIT=0`, `TREE_CHANGE_SINCE_FULL_RUN=none`) |
| 207-13-02 | 13 | 10 | LOAD-06 | T-207-42 | the push is the orchestrator's alone, bound to the operator's reply | operator checkpoint | `attempt.sh bound 207-13-2b OPERATOR_REPLY plan=207-13 task=2` + `git ls-remote origin refs/heads/ci-evidence/207-final-2` | — | ✅ pushed 2026-12-10 (attempt `207-13-2b` bound; remote names `984cf30cc`). Attempt 1, `ci-evidence/207-final` (`ae0c5fff6`), bound as `207-13-2` |
| 207-13-03 | 13 | 10 | LOAD-06 | T-207-43 | the run matched by `headSha` and read job by job | CI run read | plan 13 Task 3 verify (`gh run view 48484705573 --json jobs,conclusion,headSha,url`) | ✅ | ✅ green (run 48484705573, 13 of 13 jobs `success`, head `984cf30cc`; attempt 1's run 48402901655 failed in `supabase-types-drift` and `dependency-audit`, fixed by `0886c8984` and `216988577`) |
| 207-15-01 | 15 | 9 | LOAD-05 | T-207-46 | teardown and verify-clean only on `<prefix>NNNN@<domain>`, the domain required | unit | `yarn workspace @openvaa/dev-seed test:unit` (1290 passed, with the stack's environment) + session self-test | ✅ extend | ✅ green (`33c1a6f67`) |
| 207-15-02 | 15 | 9 | — | — | no decision id in a comment the phase added | assert | `yarn assert:comment-hygiene` | ✅ | ✅ green (0 violations after `88417947f`; `d9aa05790` for the teardown) |
| 207-15-03 | 15 | 9 | LOAD-05 | T-207-47 | an autosave write with no bound target fails and writes nowhere | unit (red first) | `cd apps/frontend && npx vitest run src/lib/contestant/utils` | ✅ extend | ✅ green (`4cdba5b82`) |
| 207-15-04 | 15 | 9 | LOAD-06 | T-207-48 | a silent session end counts in `journey_failed`, thresholded per step | unit + self-test | `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` (66 passed) + `candidate-load-check.sh --self-test` (`cases=36 failed=0`) | ✅ extend | ✅ green (`dcde57354`) |
| 207-15-05 | 15 | 9 | LOAD-05 | — | the shape's measuring script in the repository, no `.planning` path | file + grep | plan 15 Task 5 verify | ✅ | ✅ green (`a1158c257`, `88417947f`) |
| 207-15-06 | 15 | 9 | PERF-04 | T-207-49 | the CDN lifetime on delete documented and routed to phase 210 | docs + todo | plan 15 Task 6 verify | ✅ | ✅ green (`cf58a764d`, `c6d3a5cf1`, `883848e1e`) |
| 207-15-07 | 15 | 9 | PERF-04, LOAD-05, LOAD-06 | — | — | targeted + full E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/207-final-full-5 --no-db-reset --no-watch` (`FRONTEND_PORT=5273 E2E_SLOW_HOST=1`) + `206-run-check.py --green` | ✅ | ✅ green (1018/1018 at `142a5c410`, deltas +0 against `207-final-full-4`, titles equal; targeted `207-15-perm-candidate-editing-8` 820/820; `207-15-SUMMARY.md`) |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Each is created red-first by the task that owns it (no separate wave-0 plan):

- [x] `apps/frontend/src/lib/components/avatar/Avatar.svelte.test.ts` — Avatar fallback (207-01-03)
- [x] `tests/tests/specs/voter/voter-portrait-cache.spec.ts` + project block — browser-cache proof (207-02-01)
- [x] `packages/dev-seed/tests/templates/load.test.ts` — load templates (207-04-02)
- [x] `packages/dev-seed/tests/loadAccounts.test.ts`, `packages/dev-seed/tests/cli/load-accounts.test.ts` — accounts CLI (207-05-02)
- [x] `candidate-journey.js` static cases, candidate figure cases and the README SC5 case in `infra/scripts/load-check.test.ts` (207-07-02)
- [x] `evidence/207-session-1-selftest.sh` — session script self-test (207-08-01)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions | Result (session 1, 2026-12-09) |
|----------|-------------|------------|-------------------|--------------------------------|
| Second fetch of a staging portrait served from browser cache or CDN; egress per voter journey against 30.3 MB | PERF-04 (SC2) | needs the operator's deploy approval and staging | session 1 steps 1, 3, 4 (`207-session-1.sh`) | ✅ `CDN_STATUS_P2=HIT:50`, `CACHE_CONTROL_NEW_UPLOAD=public, max-age=31536000, immutable`, `bytes_received_per_journey=1816349` (6.0 % of 30,277,970) |
| Candidate load run against the staging copy, limits recorded with configuration and date | LOAD-05 (SC3) | staging AWS/Supabase sessions are the operator's | session 1 steps 2, 5-9 | ✅ figure 25 sessions a minute, D-85 block recorded, staging restored (`RESTORE_PLAN=No changes`, `SMOKE_EXIT=0`) and torn down (0/0/0, `CHECK_SEED_EXIT=0`) |
| Peak served, or the limit raised and re-run | LOAD-06 (SC4) | hosted limit and re-run; session 2 only if needed (`--gaps`) | session 1 step 11; session 2 re-runs the same command | ✅ session 2 2026-12-09: PEAK_MET=yes figure=75 peak=50 (`rate_limit_token_refresh` 600 applied through Terraform and read back; 0 refused sign-ins at every step; `evidence/207-12-session-2.md`). Session 1: `PEAK_MET=no figure=25 peak=50`, bound `auth` |
| Phase 202's served column walk | carried | staging database writes | session 1 step 10 | ✅ made and restored; locale followed the column, name fallback unshown and sv served on 1 of 2 fetches (todo `2026-12-09-c20-…`) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for per-task commands
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-06 (plan 08): full run `207-full` green, 1017/1017 against `209-full-2` + 44; the manual-only rows and 207-09 stay pending for the operator session.

**Session 1 (2026-12-09, plan 09):** PERF-04 and LOAD-05 shown on staging; LOAD-06 pending at bound `auth` (figure 25 against peak 50), routed to `/gsd-plan-phase 207 --gaps` and session 2. Evidence: `evidence/207-09-session-1.md`.

**Session 2 (2026-12-09, plan 12):** `rate_limit_token_refresh` raised from 150 to 600 through the staging Supabase root (one-change plan, apply, `No changes`, read back 600); the same load test on the same served application signed in every session at every step: figure 75 sessions a minute against peak 50 (`PEAK_MET=yes`), LOAD-06 complete. Staging restored and torn down (`RESTORE_PLAN=No changes`, `SMOKE_EXIT=0`, 0/0/0, `ACCOUNTS_BALANCE_OK=yes`, `CHECK_SEED_EXIT=0`). Phase full run `207-final-full-3` 1018/1018 at `c07971dfe`, the tree the session deployed. Evidence: `evidence/207-12-session-2.md`, `evidence/207-12-full-run.md`.

**CI evidence (2026-12-10, plan 13):** run 48484705573 success, 13 jobs (`ci-evidence/207-final-2`, source-only commit `984cf30cc` of the closing tree `0886c8984`, the HEAD of full run `207-final-full-4`, 1018/1018). The first run, 48402901655 on `ci-evidence/207-final`, failed in `supabase-types-drift` (pgTAP helpers in the generated types, decision 207-13-A) and `dependency-audit` (new advisory GHSA-hrxw-jjj6-2g2j in `dompurify`); both were fixed, not rerun. Evidence: `evidence/207-13-ci-evidence.md`.

**CI evidence (2026-12-10, after plan 15):** run 48626024304 success, 13 jobs (`ci-evidence/207-final-3`, source-only commit `40eeee6f9` of the tree at `9f657fcee`, equal outside `.planning/` to the HEAD `142a5c410` of full run `207-final-full-5`, 1018/1018, plus the comment-only `88417947f`). It supersedes run 48484705573 as the phase's CI evidence. Evidence: `evidence/207-15-ci-evidence.md`.

**Review gap closure (2026-12-10, plan 15):** decision 207-15-A; WR-01, 03, 04, 05, 06 fixed, WR-02 documented and routed to phase 210, IN-01..IN-10 deferred. Two load-exposed defects fixed (`6a5fe9092`, the admin contestant form's announcement; `142a5c410`, no dev-server reload on a late notice of an unchanged generated file). Phase full run `207-final-full-5` 1018/1018 at `142a5c410`, deltas +0 against `207-final-full-4`. LOAD-06's session-2 figures predate WR-06's stricter accounting and are not re-measured. Record: `207-15-SUMMARY.md`.
