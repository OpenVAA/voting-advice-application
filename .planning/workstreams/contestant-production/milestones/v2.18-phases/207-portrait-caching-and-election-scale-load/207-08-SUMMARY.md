---
phase: 207-portrait-caching-and-election-scale-load
plan: 08
subsystem: operator-session
tags: [PERF-04, LOAD-05, LOAD-06, session-script, full-e2e]
requires:
  - "207-01..07: the rendition URL and upload lifetime, the portrait-cache test, the load templates, load-accounts, the voter and candidate load wrappers"
  - "phase 206: merged on this tree (its +43 tests are in the full run's reference)"
provides:
  - "evidence/207-session-1.sh: operator session 1, steps 0-11, record file outside the repository, gates exit 3, writes only after y, --from STEP"
  - "evidence/207-session-1-selftest.sh: 14 stubbed scenarios, 114 checks, on the 189.1.2 self-test library"
  - "evidence/207-session-1-guide.md: what to have ready, the run command, step durations, the step-0 choices, what to send back"
  - "evidence/207-08-full-run.md: the phase's full run, 207-full, 1017/1017 green"
  - "207-VALIDATION.md filled: per-task statuses, Wave 0, sign-off, nyquist_compliant: true"
affects: [207-09, 210]
tech-stack:
  added: []
  patterns:
    - "a sitting script whose secrets reach curl as headers on standard input and every other tool through its environment, never a command line"
    - "a session directory beside the record file (mode 700, outside the repository) for what a resume needs, removed by the teardown step"
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-08-full-run.md
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
decisions:
  - "207-08: the full run is judged against 1017 (209-full-2 973 + phase 206 +43 + 207-02 +1), not the plan text's 974"
  - "207-08: the session-1 override sets PUBLIC_PROJECT_ID and ANALYTICS_PROVIDER=log; step 8 restores both (operator decision 207-08-A)"
  - "207-08: the synthetic accounts' password lives in a mode-600 file of the session directory so --from 7 works; step 9 removes it (207-08-B)"
  - "207-08: step 0 refuses a deploy commit other than the checked-out HEAD; step 1 never force-pushes (207-08-C)"
metrics:
  duration: "about 1 h 50 min (the full run 58 min)"
  completed: 2026-12-06
  tasks: 2
  files: 6
---

# Phase 207 Plan 08: Session-1 script and the phase's full run Summary

Operator session 1 is one script, `evidence/207-session-1.sh`, with a stubbed self-test that passes (14 scenarios, 114
checks) and a one-page guide; the phase's one full-suite run, `tests/e2e-runs/207-full`, is green at 1017/1017 on the
tree the operator will deploy.

## Tasks

| Task | Commit | What |
|---|---|---|
| 1 | `9f9bfc2dd` | `207-session-1.sh`, `207-session-1-selftest.sh`, `207-session-1-guide.md`, operator decisions 207-08-A to E |
| 2 | `3ac6a44c0` | The gates, the full run `207-full`, `evidence/207-08-full-run.md`, `207-VALIDATION.md` filled |

## The session script (Task 1)

Steps 0-11 in the order of RESEARCH § The operator session 1 script, each marked in the header as "Reads only" or
"WRITES (after y)", with what it needs and records. It uses the commands plans 05-07 built: every `load-accounts` call
with `--allow-remote --confirm-ref <project_ref read from infra/envs/staging/supabase/terraform.tfvars>`, the seed and
its teardown with `--allow-remote --project-id`, `load-check.sh --no-relay --steps 2 --step-seconds 120 --max-rate 40`
for the voter egress, and the README's staging command of `candidate-load-check.sh --steps 5,10,25,50,75 --max-rate 75`
(flags `--steps`, `--max-rate`, `--step-seconds`, `--first-sign-in` checked against the wrapper's parser).

- **Choices:** `--copy override|served` (override primary: the staging frontend serves the load project through
  `environment_overrides={PUBLIC_PROJECT_ID=…}` between steps 6 and 8; served: the `load-served` template into
  `…0001`, steps 6 and 8 skipped, a settings checksum before and after); `--candidates 5000 --first-hour-share 0.20
  --peak-factor 3` → `PEAK_PER_MINUTE=50`, confirmed by the operator at step 0; `--first-sign-in` off by default.
- **Gates (exit 3, `GATE_FAIL step=N reason=…`):** the AWS account, no active deploy run, the deploy commit equal to
  HEAD, the served build equal to the commit, rollout `COMPLETED`; step 3's probe upload and its removal (404/400 read
  back); step 4's journey holding render URLs and no `/object/public/`; step 5's `SUPABASE_URL` equal to
  `https://<project_ref>.supabase.co` before any write; step 6's and step 8's plans admitting exactly
  `delete-create module.frontend.aws_ecs_task_definition.app` and `update module.frontend.aws_ecs_service.app`; step 8's
  `No changes` plan and `SMOKE_EXIT=0`; step 9's `verify-clean` and the psql read-backs `LOAD_USERS_LEFT=0`,
  `LOAD_CANDIDATES_LEFT=0`, `LOAD_PROJECT_LEFT=0` (override), `ACCOUNTS_BALANCE_OK=yes`, `SERVED_SETTINGS_UNCHANGED=yes`
  (served), `CHECK_SEED_EXIT=0`; step 10's start and end `default_locale=en` and the election deleted (a failed walk
  restores `en` and deletes the election before it stops).
- **Secrets:** never in the record, the output or a command line. The access token and the secret key reach curl as
  headers on standard input (`-H @-`); dev-seed, k6 and psql read theirs from the environment; both smoke runs run under
  `env -u` of every variable the deployed gate refuses.
- **Record:** `key=value` lines in a file refused inside the repository; every exit status read on the next line; `--from
  N` appends and reads earlier values back. The last lines are `PEAK_MET=…`, `LOAD06_NEEDED=no|yes BOUND=<…>`,
  `LOAD06_ROUTE=none|gaps-round-and-session-2|rerun-with-more-generators-or-a-lower-rate-per-generator`.

Self-test scenarios: the full override path to `LOAD06_NEEDED=no`; the served path skipping 6 and 8; a figure below
the peak giving `LOAD06_NEEDED=yes BOUND=auth`; `BOUND=generator` routing to a re-run; `--from 7`; a record inside the
repository refused (exit 2, no call); a plan with a third change stopping step 6 (no apply); step 5 refusing a
non-staging `SUPABASE_URL` (no yarn call); step 9 stopping on a left-over user, candidate or project row, on
`ACCOUNTS_REMOVED < ACCOUNTS_CREATED`, and on a changed settings checksum; a declined write stopping before the push.
The full path also asserts the probe object's `DELETE`, the keys reaching curl on standard input only, and no fixture
secret in the record, the output or the call log.

## The full run (Task 2)

`tests/e2e-runs/207-full` on `be0fb64ab`: wrapper exit 0, no void marker, preflight 1/0, restore ok;
**1017 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run**. Against `209-full-2` (973): `contestant-entry-phone`
28 → 67 (+39), `contestant-identity-provider` 44 → 48 (+4), `voter-portrait-cache` 0 → 1 (+1), the other 135
projects +0 (the eleven named in the execution conventions listed by name in the record). Titles: **0 removed, 44
added**, all in those three projects. `admin-account-flows.spec.ts:161` passed (no recurrence). The opt-in visual
project was not run; no baseline was re-captured.

## Checks

| Check | Result |
|---|---|
| `bash evidence/207-session-1-selftest.sh` | exit 0, 14 scenarios, 114 checks, every one PASS |
| `bash -n evidence/207-session-1.sh` | exit 0 |
| Acceptance greps on the script | step header lines 12; `LOAD06_NEEDED` 3, `PEAK_PER_MINUTE` 9, `environment_overrides` 2, `candidate-load-check.sh` 2, `--no-relay` 2, `check-seed.sql` 2, `LOAD_USERS_LEFT` 2, `LOAD_CANDIDATES_LEFT` 2, `LOAD_PROJECT_LEFT` 2, `SERVED_SETTINGS_MD5` 4, `AUTH_BUDGET_PER_MINUTE` 2, `confirm-ref` 2, `207-probe/` 2, `default_locale` 6; exit status through a pipe 0 |
| `yarn build` | exit 0, 14/14 |
| `yarn test:unit` | exit 0, 27/27 (frontend 11723 passed / 33 skipped) |
| `TURBO_ENV_MODE=loose yarn lint:check`, `yarn format:check` | exit 0, exit 0 |
| `yarn assert:comment-hygiene`, `assert:e2e-coverage-tags`, `assert:a11y-scan-wiring` | exit 0 each (1017 tests in the default run) |
| `infra/scripts/load-check.sh --self-test`, `candidate-load-check.sh --self-test` | exit 0, 34 cases each, 0 failed |
| Full E2E `207-full` | 1017/1017, see above |

## Deviations from Plan

1. **Expected total 1017, not 974.** The plan text predates phase 206's merge onto this tree. The reference is
   `209-full-2` 973 + phase 206 (`contestant-entry-phone` +39, `contestant-identity-provider` +4) + 207-02
   (`voter-portrait-cache` +1). The record and 207-VALIDATION.md state it; the plan's acceptance criterion allows "the
   stated total with merged deltas".
2. **Step 3's render passes are recorded, not gated**; only the probe is (operator decision 207-08-D).
3. **Step 5 creates a one-account probe first, as account 0** (`--count 1 --offset 0`, its own file), then the other
   `N − 1` from `--offset 1` (207-08-E); `ACCOUNTS_CREATED` is the sum.
4. **The session directory** (`<record>.d`, mode 700) beside the record keeps the accounts file, the generated
   password (mode 600), the k6 output and the generator log between steps, so `--from 7` works (207-08-B). Step 9
   removes it.
5. **Extra self-test scenarios** beyond the plan's list: the generator-bound route and the declined write.
6. **The override also sets `ANALYTICS_PROVIDER="log"`** (207-08-A), per the load-check README's "the provider is
   `log` for the run".
7. **Test hooks:** `SITTING_TTY`, `SITTING_ROOT`, `SITTING_SCRIPTS` (a stub tree for `infra/scripts`) and
   `SITTING_NO_WAIT`, as the 190.1 sitting does; an operator sets none.

## Operator decisions

Five, in `207-OPERATOR-DECISIONS.md`: 207-08-A (the provider in the override), 207-08-B (the password file of the
session directory), 207-08-C (deploy commit = HEAD, no force-push), 207-08-D (render passes recorded, not gated),
207-08-E (the probe is account 0). Each is reversible in one line of the script.

## Notes for 207-09 (the operator session)

- Deploy the HEAD of `feat/v2.18-contestant-production` after this plan's last commit; its `apps/`, `packages/`,
  `tests/` and `infra/` equal `be0fb64ab`, the tree that went green. Step 0 refuses any other.
- The operator must confirm at step 0: the peak (50/min from 5,000 × 0.20 / 60 × 3) and the steps (5,10,25,50,75),
  the copy (`override` recommended), and whether to load the invitation-link path (`--first-sign-in`).
- Have exported: AWS SSO; `gh` with push and `staging` reviewer rights; `SUPABASE_ACCESS_TOKEN`; `SUPABASE_URL`
  (staging) and `SUPABASE_SECRET_KEY`; `SUPABASE_PUBLISHABLE_KEY`; `PG*` with `PGPASSWORD`; the smoke contestant's two
  inputs; Docker running. The guide lists them per step.
- At step 2 any Management API value the API does not return (the plan, compute, `db_pool`, pooler) is asked and
  recorded `source=operator`. At step 7 the operator names the bound after reading the per-step lines.
- Return the record file; 207-09 Task 3 writes `evidence/207-09-session-1.md` from it. `LOAD06_NEEDED=yes` routes to
  `/gsd-plan-phase 207 --gaps` and session 2; PERF-04, LOAD-05 and LOAD-06 stay unchecked until then.
- Not exercised by the self-test, only on staging: the real Management API field names (`subscription_tier`,
  `selected_addons`, `db_pool`; RESEARCH A6), hosted Storage's formatting of the cache value (A3), and the hosted
  admin `createUser` pace for 5,000 accounts (A4).

## Known Stubs

None. The script's stubs live only in its self-test.

## Threat Flags

None beyond the plan's register: T-207-23 (the step-6 and step-8 plan gates), T-207-24 (no secret in the record or on
a command line, record refused inside the repository; asserted by the self-test), T-207-25 (staging-only target, the
step-5 host gate, the step-9 read-back gates), T-207-26 (the D-85 lines with `source=`) and T-207-27 (the walk's
restore) are mitigated in the script.

## Self-Check: PASSED

- Files present: `evidence/207-session-1.sh`, `evidence/207-session-1-selftest.sh`, `evidence/207-session-1-guide.md`,
  `evidence/207-08-full-run.md`, `207-VALIDATION.md`, `207-OPERATOR-DECISIONS.md`.
- Commits in `git log`: `9f9bfc2dd`, `3ac6a44c0`.
- Run dir `tests/e2e-runs/207-full`: `wrapper-exit` 0, no `VOID-host-suspend.txt`, e2e-evidence total 1017, failed 0.
