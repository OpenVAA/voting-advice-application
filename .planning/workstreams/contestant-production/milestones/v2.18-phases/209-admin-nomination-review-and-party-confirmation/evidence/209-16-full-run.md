# 209-16 — closing full-suite run

- **HEAD of the run:** `2274c97d6a5b7ed68b4df4262e8abfd176a62746` (`tests/e2e-runs/209-full/head`). `worktree-status.txt` holds only ` M .planning/config.json`, the orchestrator's uncommitted `_auto_chain_active` flag; no file under `apps/`, `packages/` or `tests/` was modified.
- **Date (UTC):** 2026-12-05, wrapper started 07:13:35Z, ended 08:13:20Z (tests 58.9 min, `results.json` `duration` 3,535,308 ms).
- **Baseline:** `208.1-full`, 926/926 across 136 projects at `a596177f5` (`208.1-09-full-run.md`). The per-project comparison below is made programmatically from both `results.json` files (project, file and full title of every test).
- **Phases merged since the baseline:** none. `git log --oneline a4569c417..HEAD` holds only phase 209 commits (and the phase's planning commits), with no merge commit.
- **Code since the last code commit:** the plan's commits before the run (`5e0c06427`, `2274c97d6`) change docs, skills, `tests/README.md` and planning files only.

## Expected counts

| Plan | Project | Delta | Source |
|---|---|---|---|
| 209-14 | `admin-nomination-review` (new) | +25 | 209-14-SUMMARY (the project's 25 tests: `dataset:`, eight `queue:` tests and eight scan pairs) |
| 209-15 | `admin-nomination-review` | +22 | 209-15-SUMMARY § E2E (ten `panel:` / `conflict:` / `name:` tests and six scan pairs) |
| 209-01..13, 16 | every project | +0 | their SUMMARYs; their targeted and covering runs reported delta 0 |

Every other project: +0. Expected total = 926 + 25 + 22 = **973**, `admin-nomination-review` 47. `yarn assert:e2e-coverage-tags` on the run's tree counts 973 tests in the default run.

## Database

Under the lock, before the run:

```bash
flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; yarn db:reset; bash tests/e2e-runs/209-db-check.sh; yarn workspace @openvaa/supabase test:db'
```

- `yarn db:reset` exit 0, so `00021_contestant_requests`, `00022_admin_nomination_actions` and `00023_admin_pending_tasks` apply from scratch. `supabase_migrations.schema_migrations`: `00001` … `00023`, equal to `apps/supabase/supabase/migrations/`; the same list after the run.
- `pg_policies`: 96 in `public`, 15 in `storage` (111).
- `test:db`: **Files=81, Tests=3774, Result: PASS** (`71-contestant-requests`, `72-admin-nomination-actions`, `73-admin-pending-tasks` ok).

## The run

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-full --no-db-reset --no-watch'
```

- **Run dir:** `tests/e2e-runs/209-full`
- **Wrapper exit:** 0 (`wrapper-exit`, `exit`). No `VOID-host-suspend.txt`. Preflight 1 success and 0 failures. Restore ok.
- **Totals (`results.json` stats):** expected **973**, unexpected 0, flaky 0, skipped 0. Every test's status is `expected` and no test has a second result, so no test failed, retried or did not run. `node tests/scripts/e2e-evidence.mjs tests/e2e-runs/209-full`: total 973, passed 973, failed 0, flaky 0, skipped 0, didNotRun 0.
- **`admin-account-flows.spec.ts:161`** (open in `deferred-items.md` § 209-01) passed; `admin-account-flows` ran 25 of 25.

## Reconciliation (per project, from both `results.json`)

| Project | Baseline (`208.1-full`) | Delta (source) | Expected | Actual |
|---|---|---|---|---|
| `admin-nomination-review` | 0 (absent) | +47 (209-14-SUMMARY +25, 209-15-SUMMARY +22) | 47 | 47 |
| the other 136 projects | 926 | +0 | 926 | 926, each equal to its baseline |
| **Total** | **926** | **+47** | **973** | **973** |

There are 136 projects in the baseline and 137 in the run; the one added is `admin-nomination-review`. The title diff shows exactly 47 added titles, all in `admin-nomination-review`, no title removed and no title renamed. The 47 titles are the 47 of `tests/e2e-runs/209-15-admin-nomination-review` (none of that run's titles is missing here).

Actual per-project counts: a11y-smoke 20, admin-access 17, admin-account-flows 25, admin-contestants 46, admin-nomination-review 47, auth-service-contract 2, auth-setup 2, bank-auth 14, candidate-mail 3, client-error-reporting 5, cold-entry-dataroot 3, cold-entry-dataroot-contestant 1, contestant-a11y-scan 41, contestant-code-registration 6, contestant-email-registration 17, contestant-entity-selection 48, contestant-entry-phone 28, contestant-entry-scan 45, contestant-identity-provider 44, contestant-journey 3, contestant-password-recovery 6, contestant-terms-gate-phone 2, eperm07-term-trigger 1, invitation-contract 16, invitation-landing 8, performance 1, perm-1e1cg1co 1, perm-2e-asymmetric 1, perm-2e-shared 2, perm-access-disable 3, perm-answers-locked 6, perm-candidate-editing 36, perm-closed-project 22, perm-contestant-nominations 164, perm-disable-allow-open 3, perm-disable-election-1co 1, perm-disable-election-2co 1, perm-disjoint-1co 2, perm-header-show-help 1, perm-hide-all-nominations 1, perm-hide-category-tags 1, perm-hide-election-tags 1, perm-hide-hero 1, perm-hide-if-missing-answers 1, perm-interactive-info 4, perm-localisation-positive 2, perm-missing-nominations 1, perm-not-located-2e2cg 5, perm-org-matching 3, perm-organization-editing 47, perm-per-app-notifications 2, perm-question-video 4, perm-show-feedback-survey 6, perm-startfromcg 6, perm-unnominated-entities 76, storage-cleanup 3, voter-alliance 1, voter-dark-mode 1, voter-journey 2, voter-journey-mobile 1, voter-locale-prefix 3, voter-nominations 1, voter-pageview-only 1, voter-prefs-tracking 26, voter-results-redraw 5. Each `data-setup-*` / `data-teardown-*` project ran as in the baseline.

## Unit suite and gates (same code tree)

- `yarn build` exit 0.
- `yarn test:unit` exit 0, 27 of 27 turbo tasks, before and after the run (frontend 11530 passed / 33 skipped, supabase 1622, dev-seed 1174, app-shared 274, docs 48, repo-gates 323 / 1 skipped, data 304, the rest green).
- `TURBO_ENV_MODE=loose yarn lint:check` exit 0, 25 of 25 tasks (the Edge Functions' `deno check` included). `yarn format:check` exit 0.
- Asserts, each exit 0: `assert:comment-hygiene`, `assert:project-scoped-queries`, `assert:rpc-nullability`, `assert:i18n-catalog-namespaces` (1137 keys), `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags` (973), `assert:migrations-frozen` (23 migrations), `assert:no-session-in-loads`, `assert:adapter-casts`.
- `yarn check:schema-equivalence`: EQUAL (CREATE POLICY 111, CREATE FUNCTION 217). `yarn db:lint:sql`: 0 errors, the 3 existing FK-index warnings.

PHASE_E2E=green
