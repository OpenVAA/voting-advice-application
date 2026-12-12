---
phase: 207-portrait-caching-and-election-scale-load
plan: 11
subsystem: operator-sitting-script
tags: [load-06, gap-closure, operator-sitting, terraform, supabase-auth, k6, deploy-snapshot]
status: complete
requires: ["207-10"]
provides:
  - "evidence/207-session-1.sh --apply-auth-limits: step 2 plans the staging Supabase root, gates on the one change (rate_limit_token_refresh of module.supabase.supabase_settings.this to the tracked 600), applies the saved plan, re-plans to No changes and reads the served value back"
  - "step 2's budget from rate_limit_token_refresh / 5 (AUTH_BUDGET_KEY, AUTH_BUDGET_BURST=30, PEAK_WITHIN_AUTH_BUDGET); with the flag, a budget below the peak stops before any write"
  - "--session N, --skip-steps (3, 4, 10 only)"
  - "step 7: signin_refused_step<i> from k6 (count of record), generator_k6_samples and a k6 CPU of none when no openvaa-k6- container was sampled, a 120 s log-ingestion wait, signin_log_lines_step<i> over every `Contestant sign-in` line (lower bound)"
  - "step 0: TERRAFORM_PLATFORM, HOST_ARCH and the terraform-not-native gate"
  - "step 1: the deploy snapshot (tree without .planning/ from a temporary index, on the fetched deploy/staging tip, pushed without force, or the tip reused), the served build gated on it; step 8's smoke follows the served build"
  - "the self-test at 37 scenarios (369 checks); the guide's Session 2 section; operator decisions 207-11-A and 207-11-B"
affects: ["207-12 (session 2 runs the guide's Session 2 command)"]
key-files:
  created: []
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-selftest.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
tech-stack:
  added: []
  patterns:
    - "a hosted Terraform write in a sitting: saved plan, a facts-only jq read of show -json through a pipe, a one-change gate, apply of the saved file, re-plan to No changes, Management API read-back"
    - "a root's secrets in local shell variables and one command's environment only (sb_tf), never exported, never argv"
    - "a deploy snapshot built in a GIT_INDEX_FILE temporary index, verified equal outside .planning/ and empty under it"
decisions:
  - "Session 2 passes --skip-steps 3,4,10: PERF-04 and the column walk are not repeated (207-11-A)"
  - "The sitting script builds the deploy snapshot itself, not the orchestrator by hand (207-11-B)"
  - "The auth-budget-below-peak gate also runs in step 0 on the tracked value, so a sitting that cannot serve the peak stops before the deploy"
metrics:
  started: 2026-12-09T12:32Z
  completed: 2026-12-09T12:50Z
  duration: about 20 min
actuals:
  tokens: 18800
  tasks: 3
  commits: 3
plan_head_before: 5ce53967b6c3f961d11f623da463774fdae994d3
plan_head_after: 6cc0db0c7ce6bed1e0a3c01cddd4f176c9f224ba
---

# Phase 207 Plan 11: Session 2 in one script: the auth limit through Terraform, k6 refusals, native terraform, a snapshot deploy Summary

**`evidence/207-session-1.sh` can now run session 2 unattended with no hand step.** The command is
`--apply-auth-limits --session 2 --skip-steps 3,4,10`. In order, the sitting:

- stops at step 0 on an amd64 terraform on an arm64 host;
- deploys a snapshot commit without `.planning/`;
- raises staging's `rate_limit_token_refresh` to the tracked 600 through the staging Supabase root;
- derives the sign-in budget from that key;
- counts refused sign-ins from k6.

Every new write has a gate before it, and each gate is proven against stubs. The self-test grew from 25 to 37 scenarios.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 (tracer) | `--apply-auth-limits` end to end: plan, one-change gate, apply, re-plan, read-back, and the token budget | `a4e027d25` | `evidence/207-session-1.sh`, `evidence/207-session-1-selftest.sh` |
| 2 | Step 7's refusals from k6 and the monitor's match, step 0's native-terraform gate, `--skip-steps` | `dfea26fcb` | the same two, `207-OPERATOR-DECISIONS.md` (207-11-A) |
| 3 | Step 1's snapshot deploy, step 8's smoke following the served build, the guide's Session 2 section | `6cc0db0c7` | the same two, `evidence/207-session-1-guide.md`, `207-OPERATOR-DECISIONS.md` (207-11-B) |

## What the script does now

**Step 2 with `--apply-auth-limits`.** The function `apply_auth_limits` runs before the `rate_limit_` lines are
emitted, in this order:

1. **Confirm.** It runs `confirm 2`.
2. **Read the five secrets into local variables.** The database password comes from `SUPABASE_DB_PASSWORD` or
   `PGPASSWORD`. The SMTP user and password come from the dns-mail root's `output -raw`. The JWKS and the callback secret
   come from SSM under the AWS root's `parameter_path`. The step records `tf_secrets_read=` with the five names, or stops
   at `tf-secret-unreadable` naming the missing one.
3. **Plan.** `sb_tf` runs the plan with those secrets in that command's environment only. The plan uses
   `-detailed-exitcode -out=$SCRATCH/sbplan`.
4. **Read the facts.** `SB_FACTS_JQ` reads `sb_tf show -json` straight through a pipe. Both statuses come from
   `PIPESTATUS`, and the JSON is never written or printed. The facts are:
   - the non-no-op, non-read resources, with their addresses and actions;
   - the settings resource's changed top-level attributes;
   - the auth keys whose decoded values differ, over the union of both sides (an unknown `after.auth` counts as every
     key changed);
   - the after value of `rate_limit_token_refresh`.
5. **Gate on the one change.** The gate admits exactly this: one resource, `module.supabase.supabase_settings.this`,
   action `update`, attribute `auth`, key `rate_limit_token_refresh`, after value 600. Anything else removes the plan
   file and stops at `auth-limits-plan-not-the-one-change`.
6. **Apply and re-plan.** It applies the saved file. The re-plan must exit 0.
7. **Read back.** It reads `GET /v1/projects/{ref}/config/auth` (`AUTH_LIMIT_READBACK_OK=yes`).
8. **Clear.** The secret variables are cleared.

**The budget.** The budget no longer depends on `--apply-auth-limits`. It is `rate_limit_token_refresh / 5`, and the
step records `AUTH_BUDGET_KEY`, `AUTH_BUDGET_BURST=30` and `PEAK_WITHIN_AUTH_BUDGET=yes|no peak= budget=`. When the key
is missing, the step asks attended and stops unattended with `no-rate-limit-token-refresh`. Nothing in the script still
names `no-rate-limit-otp`.

## Verification

| Check | Result |
|---|---|
| `bash -n` on the script and the self-test | clean after every task |
| self-test after Task 1 (background, log and status files) | exit 0, `ALL 31 SCENARIOS PASSED (300 checks)` |
| self-test after Task 2 | exit 0, `ALL 34 SCENARIOS PASSED (338 checks)` |
| self-test after Task 3 (final, after the regex fix) | exit 0, `ALL 37 SCENARIOS PASSED (369 checks)` |
| every scenario the three tasks name | present and passing, including `unattended-session-2-applies-the-auth-limit-and-meets-the-peak`, `declined-write-stops-before-the-push` |
| Task 1 greps | `auth-limits-plan-not-the-one-change` 1, `AUTH_BUDGET_KEY=rate_limit_token_refresh` 1, `PEAK_WITHIN_AUTH_BUDGET` 3, `--apply-auth-limits` 7, `no-rate-limit-otp` 0 |
| `grep -n 'show -json'` | 2 lines. Line 549 is the AWS root's `plan_changes`, unchanged. The Supabase root's line redirects only stderr and pipes into jq. |
| Task 2 greps | `signin_refused_step` 3, `openvaa-k6-` 4, `terraform-not-native` 2, `--skip-steps` 5, `signin_log_lines_step` 2 |
| Task 3 greps | `DEPLOY_SNAPSHOT=` 7, `commit-tree` 1, `GIT_INDEX_FILE` 3; guide `^## Session 2` 1 |
| `## 207-11-A`, `## 207-11-B` | present, each with Decided, Alternatives, Why, To reverse |
| guide code block of Session 2 | every line 60 characters or fewer |
| `git status --porcelain -- apps packages tests infra` | no change from this plan. The `apps/docs` residue is unstaged and unchanged. |

**What the session-2 scenario proves.** It is the unattended run from step 0 with the secrets file, `--session 2`,
`--apply-auth-limits` and `--skip-steps 3,4,10`. It exits 0, and its record holds:

- `SESSION=2`;
- `AUTH_LIMITS_WANTED=rate_limit_token_refresh=600` and `tf_secrets_read=` with the five names;
- `AUTH_LIMITS_PLAN_OK=yes`, `AUTH_LIMITS_APPLY_EXIT=0`, `AUTH_LIMITS_REPLAN_EXIT=0` and `AUTH_LIMIT_READBACK_OK=yes`;
- `AUTH_BUDGET_PER_MINUTE=120` and `PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120`;
- `step3_skipped=yes reason=flag` and `step10_skipped=yes reason=flag`;
- `signin_refused_step1=0 attempts=26 source=k6`, `generator_k6_cpu_max_pct=85` and `log_ingestion_wait_s=120`;
- `PEAK_MET=yes figure=75 peak=50` and `LOAD06_NEEDED=no BOUND=unnamed`.

The stubs' own logs show:

- **The plan's environment.** The Supabase root's plan saw exactly the five `TF_VAR_` names, each value the fixture.
  No other root saw a `TF_VAR_`.
- **The apply.** It named the saved `sbplan`.
- **No storage upload.** None was made.
- **No leaked secret.** The stub's plan JSON carries a fixture secret in a no-op resource. No fixture secret, the four
  new ones included, reached the record, the output or the call log.

**E2E.** No run, by the plan. The files are under `.planning/`, and no Playwright project drives them. Project deltas
are +0 against `209-full-2` (973), as are those of phase 206 and 207's earlier plans for this plan's share. Titles are
unchanged, and no served change was made.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Critical] The budget gate also runs at step 0, before the deploy**
- **Found during:** Task 1
- **Issue:** The plan gates `auth-budget-below-peak` in step 2. By then step 1 has already pushed a deploy that the
  sitting would then abandon.
- **Fix:** With `--apply-auth-limits`, step 0 reads the tracked value and runs the same gate, `auth_budget_gate 0`. It
  records `PEAK_WITHIN_AUTH_BUDGET=no peak=… budget=… source=tfvars`. Step 2 keeps the gate for resumes, both before the
  apply and on the served value. The scenario `auth-budget-below-the-peak-stops-before-the-apply` accepts step 0 or 2,
  and it proves there was no push and no Supabase plan or apply.
- **Commit:** `a4e027d25`

**2. [Rule 1 - Bug] The temporary index's `git rm` carries `-f`**
- **Found during:** Task 3
- **Issue:** A `--from 1` resume after HEAD moved (for example, the orchestrator committing evidence) leaves the
  temporary index's `.planning` entries matching neither HEAD nor the work tree. A plain `git rm --cached` refuses
  those.
- **Fix:** `rm -r -q -f --cached --ignore-unmatch .planning` under `GIT_INDEX_FILE`. It touches only the temporary
  index, and the snapshot is still checked equal outside `.planning/` and empty under it.
- **Commit:** `6cc0db0c7`

**3. [Rule 2 - Coverage] The reworked OTP scenario is split, so the unattended-question path stays covered**
- **Found during:** Task 1
- **Issue:** With the token key, a missing key unattended stops at `no-rate-limit-token-refresh` before any question
  is asked. The scenario `unattended-question-stops-without-reading-an-answer` would then no longer reach `ask`.
- **Fix:** That scenario now drops `rate_limit_verify` with `FIRST_SIGN_IN=on`, using a new curl-stub switch,
  `STUB_NO_VERIFY`. The token key's attended question and unattended stop move to a new scenario,
  `missing-token-refresh-limit-is-asked-attended-and-stops-unattended`.
- **Commit:** `a4e027d25`

**4. [Rule 3 - Blocking] The self-test unsets the workstation's `TF_VAR_` names**
- **Found during:** Task 1
- **Issue:** This shell exports `TF_VAR_alert_email`. That variable showed up in every terraform stub call, so "no
  other root saw a `TF_VAR_`" failed for a reason outside the script.
- **Fix:** After `st_init`, the self-test unsets every `TF_VAR_*`.
- **Commit:** `a4e027d25`

**5. Smaller additions**
- **An extra snapshot scenario.** `snapshot-that-differs-outside-planning-stops-before-the-push` proves the
  `snapshot-not-the-tree` gate: no push, no step-1 confirmation. It is the 37th scenario.
- **Step 4 follows the served build.** Step 4's voter smoke uses the same expected-build chain as step 8's
  (`expected_build`: the served build, then the snapshot, then the deploy commit).
- **The stale OTP sentence.** The guide's unattended section named `rate_limit_otp` as the key the budget needs. It now
  names `rate_limit_token_refresh`.
- **`--session` on resume.** When `--session` is not given, a resumed run takes `SESSION` from the record.

The no-force assertion's first regex missed `push -f origin`. It was corrected and tested against six sample lines
before the Task 3 commit.

## Operator decisions added

- **207-11-A.** Session 2 passes `--skip-steps 3,4,10`. The alternatives were to rerun every step or to skip only
  step 10.
- **207-11-B.** The script builds the deploy snapshot itself. The alternative was the orchestrator building it by hand,
  as in session 1.

## Threat model

- **T-207-34 (mitigate).** The one-change gate, the saved-file apply, the re-plan and the read-back are in place. The
  scenarios cover another key, an already-applied limit, a stale read-back and a budget below the peak.
- **T-207-35 (mitigate).** The plan JSON is piped into jq only. The secrets stay in local variables and one command's
  environment. The plan file is removed on every path and the scratch directory on exit. The self-test asserts no
  fixture secret anywhere.
- **T-207-36 (mitigate).** The snapshot is built in a temporary index and checked against the deploy commit. It is
  pushed without force, which the regex assertion covers, and the served build must equal it.
- **T-207-37 (mitigate).** `terraform-not-native` stops step 0 before any write: no push, no plan, no `docker pull`.
- **T-207-SC.** No package was installed.

## Requirements

`LOAD-06` stays Pending. This plan builds the sitting, and session 2 (plan 207-12) is what can satisfy it.
`requirements.mark-complete` was not run, as for 207-10.

## Notes for later plans

- **207-12 (session 2).** Run the guide's § Session 2 command with `SITTING_CLAUDE_SESSION` set. Three preconditions:
  - the arm64 terraform is first on `PATH`;
  - `SUPABASE_DB_PASSWORD` is in the secrets file;
  - the dns-mail and Supabase roots can init with the lock file read-only.

  Step 2's success lines are `AUTH_LIMITS_PLAN_OK=yes` (or `AUTH_LIMITS_PLAN=no-changes`), `AUTH_LIMIT_READBACK_OK=yes`
  and `PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120`. Read refusals from `signin_refused_step<i>`.
- **The record format changed.** The old `signin_failed_step<i>_count` lines are now `signin_log_lines_step<i>`,
  covering every `Contestant sign-in` message. Any reader of session 1's record must keep the old names apart.
- **`--from 1` re-plans the snapshot.** A resume at step 1 builds the snapshot again. When the tip already holds the
  tree it reuses the tip and pushes nothing, but the deploy run found by `headSha` is then the earlier one.

## Self-Check: PASSED

- **Files.** All four modified files exist at HEAD, with non-empty blobs: the script (84678 bytes), the self-test
  (51078), the guide (15438) and the decisions file (15383).
- **Commits.** `a4e027d25`, `dfea26fcb` and `6cc0db0c7` are ancestors of HEAD.
- **Counts.** `commits: 3` is measured as `git rev-list --count 5ce53967b..6cc0db0c7`.
