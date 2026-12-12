# 207-12 — Operator session 2 on staging (2026-12-09)

Staging: `https://staging.openvaa.org`. Cluster `openvaa-staging`, service `openvaa-staging-frontend`, region
`eu-north-1`. Hosted Supabase project `cofbsatfrdysyphajsky`. The sitting ran unattended from the standing secrets
file, with `AWS_PROFILE=openvaa-admin` and an arm64 terraform 1.17.2 (`~/.local/tf-1.17.2`) first on `PATH`, from
2026-12-09T13:53:29Z to 20:24:42Z. The orchestrator ran it at top level and approved the deploy run's `staging`
environment under the standing authorisation of 2026-11-29: twice, once for the plan job and once for the deploy job,
each of which waited on the environment.

Every `key=value` line below is copied from the operator's record file (`~/207-session-2-record.txt`). That file lives
outside the repository, holds no secret by construction, and a secret-pattern grep over it counted 0. One line is left
out: the generator log's path, a home-directory path whose directory was removed at step 9
(`SESSION_DIR_REMOVED=yes`). The prose around the lines is the reading of this plan's executor.

## The command

```
evidence/207-session-1.sh \
  --secrets-file ~/.config/openvaa/staging-sitting.env \
  --record ~/207-session-2-record.txt \
  --copy override --deploy-commit aa3e9942ba0a3a97a432a196a92748cf0c4b46c1 \
  --candidates 5000 --first-hour-share 0.20 --peak-factor 3 \
  --apply-auth-limits --session 2 --skip-steps 3,4,10
```

Resumes added `--from <N>` on the same record. The secrets file is read by the script only.

## Attempts and resumes

The attempt was bound as `207-12-2` (`answer_attempt=20261209T135314Z.aa3e9942b`, `answer_session_complete=yes`,
`answer_peak_met=yes`).

| # | Stopped at | Cause | Fix | Resumed with |
|---|---|---|---|---|
| 1 | step 1, `GATE_FAIL reason=describe-services` (`describe_services_exit=255`), after the deploy had rolled out | AWS SSO token expired during the approval wait | operator ran `aws sso login` | `--from 1` at 16:41:35Z; the snapshot tip was reused (`DEPLOY_SNAPSHOT_REUSED=yes`) |
| 2 | step 5, `GATE_FAIL reason=seed` | `Cannot reach Supabase` (a network error of supabase-js); a host lid-close sleep at 16:46Z coincided | none; staging answered again afterwards | `--from 5` at 17:39:01Z |
| 3 | step 5, `GATE_FAIL reason=accounts-create` (`ACCOUNTS_CREATE_EXIT=1`) | the error was not recorded; about 2,066 accounts had been created | `0be5d3180`: step 5 records the error line and pre-cleans the load accounts before creating them | `--from 5` at 18:05:33Z |
| 4 | step 5, `GATE_FAIL reason=accounts-preclean` | `Cannot reach Supabase`: the host's network dropped | operator fixed power and connection | `--from 5` at 18:33:43Z |
| 5 | step 5, `GATE_FAIL reason=accounts-preclean` | `Service Unavailable` (503) from staging Auth's admin API after 703 of 2,067 deletions | none; operator chose resume | `--from 5` at 19:13:52Z; the pre-clean removed the other 1,364 and 5,000 accounts were created |
| 6 | step 9, `GATE_FAIL reason=accounts-teardown` (`ACCOUNTS_TEARDOWN_EXIT=1`) | the error was not recorded at step 9; the same admin delete path that answered 503 at step 5 | none | `--from 9` at 20:10:58Z |
| 7 | step 9, `GATE_FAIL reason=accounts-removed-below-created` (`created=5000 removed=4989`) | the first teardown attempt removed 11 accounts before it stopped, uncounted; the read-back found 0 left | `37e6e5e18`: step 9 balances its removals across resumes, on the read-back, and records its errors | `--from 9` at 20:24:35Z |

Both script fixes touch `.planning/` only (the session script and its self-test), so the served tree is unchanged and
no full run is repeated (plan Task 3 (d)).

## The served tree

```
DEPLOY_COMMIT=aa3e9942ba0a3a97a432a196a92748cf0c4b46c1
HEAD=aa3e9942ba0a3a97a432a196a92748cf0c4b46c1
DEPLOY_SNAPSHOT=953763b5564548cb7e1803c4e9a0cbac28d72faa source=aa3e9942ba0a3a97a432a196a92748cf0c4b46c1 parent=a04debaf82fad82fc99735f670deaa42061f2dc5
DEPLOY_SNAPSHOT_REUSED=no
snapshot_diff_outside_planning_exit=0
SNAPSHOT_PLANNING_FILES=0
SERVED_BUILD=953763b5564548cb7e1803c4e9a0cbac28d72faa
```

Re-run by this executor (2026-12-09, after `git fetch origin deploy/staging`, fetch only):

```
git diff --quiet aa3e9942b 953763b55 -- . ':!.planning'   exit 0   (DEPLOY_COMMIT against the snapshot)
git diff --quiet c07971dfe aa3e9942b -- . ':!.planning'   exit 0   (E2E_FULL_HEAD against DEPLOY_COMMIT)
git diff --quiet c07971dfe 953763b55 -- . ':!.planning'   exit 0   (E2E_FULL_HEAD against the snapshot)
git diff --quiet c07971dfe 37e6e5e18 -- . ':!.planning'   exit 0   (E2E_FULL_HEAD against this plan's HEAD before Task 3)
git ls-tree -r --name-only 953763b55 -- .planning          0 files
```

`E2E_FULL_HEAD=c07971dfe` is the HEAD of `tests/e2e-runs/207-final-full-3`, 1018/1018 (`207-12-full-run.md`). So the
build session 2 served is the tree that went green, and no commit since has changed anything outside `.planning/`.

## Step 0–1: tools, deploy and rollout

```
SESSION=2
UNATTENDED=yes secrets_from_file=4 secrets_derived=SUPABASE_URL,PGPASSWORD,PGHOST,PGUSER,PGPORT,PGDATABASE,PGSSLMODE,SMOKE_CONTESTANT_PASSWORD,SMOKE_CONTESTANT_EMAIL
APPLY_AUTH_LIMITS=yes
SKIP_STEPS=3,4,10
COPY=override
FIRST_SIGN_IN=off
CANDIDATES=5000
FIRST_HOUR_SHARE=0.20
PEAK_FACTOR=3
PEAK_PER_MINUTE=50
STEPS=5,10,25,50,75
MAX_RATE=75
STEP_SECONDS=300
PEAK_CONFIRMED=yes
TOOLS_OK=yes
aws_sts_exit=0
ACCOUNT_OK=yes
pg_preflight_exit=0
TERRAFORM_VERSION=1.17.2
TERRAFORM_PLATFORM=darwin_arm64
HOST_ARCH=arm64
K6_DIGEST_OK=yes
NO_RUN_ACTIVE=yes
CLUSTER=openvaa-staging
SERVICE=openvaa-staging-frontend
LOG_GROUP=/openvaa/staging/frontend
DISTRIBUTION_ID=E3V7BYRXOVAFII
STAGING_REF=cofbsatfrdysyphajsky
AUTH_LIMITS_WANTED=rate_limit_token_refresh=600
supabase_root_init_exit=0
dns_mail_init_exit=0
LOAD_PROJECT_ID=cf97156b-a4c8-4b4b-89f2-8e806baa8a3b
DEPLOY_PUSH_EXIT=0
DEPLOY_RUN_ID=48317498431
AWAITING_STAGING_APPROVAL run=48317498431 environment_id=27389773577
STAGING_APPROVAL_PASSED=yes polls=37
DEPLOY_RUN_EXIT=0
health_build_1=953763b5564548cb7e1803c4e9a0cbac28d72faa
health_build_2=953763b5564548cb7e1803c4e9a0cbac28d72faa
describe_services_exit=255
GATE_FAIL step=1 reason=describe-services
```

The resume of step 1 (16:41:35Z):

```
DEPLOY_SNAPSHOT=953763b5564548cb7e1803c4e9a0cbac28d72faa source=aa3e9942ba0a3a97a432a196a92748cf0c4b46c1 parent=953763b5564548cb7e1803c4e9a0cbac28d72faa
DEPLOY_SNAPSHOT_REUSED=yes
snapshot_diff_outside_planning_exit=0
SNAPSHOT_PLANNING_FILES=0
DEPLOY_PUSH=skipped reused-tip
DEPLOY_RUN_ID=48317498431
STAGING_APPROVAL_PASSED=no run-completed-before-the-environment
DEPLOY_RUN_EXIT=0
SERVED_BUILD=953763b5564548cb7e1803c4e9a0cbac28d72faa
describe_services_exit=0
ROLLOUT=COMPLETED
```

On the resume the snapshot was already the `deploy/staging` tip, so nothing was pushed, and the run of the first
attempt had completed. `STAGING_APPROVAL_PASSED=no` on that line means only that the resumed attempt found no gate
still waiting; the first attempt's approval is the `polls=37` line above.

## Step 2: the stack's configuration and the auth limit, read 2026-12-09T16:42:16Z

```
BUILD_SHA=953763b5564548cb7e1803c4e9a0cbac28d72faa
ECS_DESIRED_COUNT=1
ECS_RUNNING_COUNT=1
TASK_DEFINITION=arn:aws:ecs:eu-north-1:471112560111:task-definition/openvaa-staging-frontend:43
TASK_CPU=512
TASK_MEMORY=1024
TASK_PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001
AUTOSCALING_FLOOR=1 source=tfvars
AUTOSCALING_CEILING=2 source=tfvars
AUTOSCALING_CPU_TARGET=60 source=module-default
SUPABASE_PLAN=unknown source=api-unset
SUPABASE_COMPUTE=unknown source=api-unset
POSTGREST_DB_POOL=unknown source=api-unset
POSTGREST_MAX_ROWS=50000 source=api
POOLER_POOL_MODE=transaction source=api
POOLER_DEFAULT_POOL_SIZE=unknown source=api-unset
POOLER_MAX_CLIENT_CONN=unknown source=api-unset
```

### The auth limit, applied through the staging Supabase root

```
tf_secrets_read=database_password,smtp_user,smtp_password,identity_provider_decryption_jwks,identity_callback_server_secret
AUTH_LIMITS_PLAN_EXIT=2
AUTH_LIMITS_PLAN=changes
auth_limits_show_exit=0
auth_limits_facts_exit=0
auth_limits_changed_resources=1
auth_limits_changed_address=module.supabase.supabase_settings.this
auth_limits_actions=update
auth_limits_changed_attributes=auth
auth_limits_changed_auth_keys=rate_limit_token_refresh
auth_limits_after=600
AUTH_LIMITS_PLAN_OK=yes
AUTH_LIMITS_APPLY_EXIT=0
AUTH_LIMITS_REPLAN_EXIT=0
auth_limit_readback_status=200
AUTH_LIMIT_READBACK=rate_limit_token_refresh=600
AUTH_LIMIT_READBACK_OK=yes
AUTH_RATE_LIMIT_ANONYMOUS_USERS=30 source=api
AUTH_RATE_LIMIT_EMAIL_SENT=100 source=api
AUTH_RATE_LIMIT_SMS_SENT=30 source=api
AUTH_RATE_LIMIT_TOKEN_REFRESH=600 source=api
AUTH_RATE_LIMIT_VERIFY=30 source=api
AUTH_RATE_LIMIT_OTP=30 source=api
AUTH_RATE_LIMIT_WEB3=30 source=api
AUTH_BUDGET_KEY=rate_limit_token_refresh
AUTH_BUDGET_PER_MINUTE=120
AUTH_BUDGET_BURST=30
VERIFY_BUDGET_PER_MINUTE=6
STEPS_BESIDE_BUDGET=5,10,25,50,75 budget=120
PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120
```

The saved plan of the staging Supabase root held one resource, `module.supabase.supabase_settings.this`, updated in
place, whose only changed attribute was `auth` and, within it, only `rate_limit_token_refresh`, going to 600 (from
150, as session 1 read it: `AUTH_RATE_LIMIT_TOKEN_REFRESH=150 source=api`). That plan was applied, the second plan
read no change (`AUTH_LIMITS_REPLAN_EXIT=0`), and the Management API's auth config served 600. Every other Auth limit
reads as in session 1. The budget the script derives is 600 per 5 minutes, 120 a minute, with a burst of 30, so every
step up to 75 a minute lies inside it.

## Step 5–6: seed, accounts and override

The stopped attempts of step 5:

```
ENSURE_PROJECT_EXIT=0
SEED_EXIT=1
SEED_ERROR=Error: Cannot reach Supabase at https://cofbsatfrdysyphajsky.supabase.co. Is 'supabase start' running? 
GATE_FAIL step=5 reason=seed
ENSURE_PROJECT_EXIT=0
SEED_EXIT=0
ACCOUNT_PROBE_EXIT=0
ACCOUNT_PROBE_CREATED=1
ACCOUNTS_CREATE_EXIT=1
ACCOUNTS_CREATED=1
GATE_FAIL step=5 reason=accounts-create
ENSURE_PROJECT_EXIT=0
SEED_EXIT=0
ACCOUNTS_PRECLEAN_EXIT=1
ACCOUNTS_PRECLEAN_REMOVED=
ACCOUNTS_PRECLEAN_ERROR=Error: Cannot reach Supabase at https://cofbsatfrdysyphajsky.supabase.co. Is 'supabase start' running? 
GATE_FAIL step=5 reason=accounts-preclean
ENSURE_PROJECT_EXIT=0
SEED_EXIT=0
ACCOUNTS_PRECLEAN_EXIT=1
ACCOUNTS_PRECLEAN_REMOVED=
ACCOUNTS_PRECLEAN_ERROR=Error: removing the accounts failed after 703 of 2067: deleting the user failed: Service Unavailable 
GATE_FAIL step=5 reason=accounts-preclean
```

`ACCOUNTS_CREATED=1` on the third attempt is the probe account the script had counted when the batch stopped; the
pre-clean found 2,067 load accounts left by it (703 + 1,364). The completed step 5 and step 6:

```
ENSURE_PROJECT_EXIT=0
SEED_EXIT=0
ACCOUNTS_PRECLEAN_EXIT=0
ACCOUNTS_PRECLEAN_REMOVED=1364
ACCOUNT_PROBE_EXIT=0
ACCOUNT_PROBE_CREATED=1
ACCOUNTS_CREATE_EXIT=0
ACCOUNTS_CREATED=5000
OVERRIDE_DIGEST=sha256:57124ce3cea8122838dcd1d3cbc2752ec3b0ddb81c99149df3d679257b7c53e5
override_plan_exit=0
OVERRIDE_PLAN_LINE=Plan: 1 to add, 1 to change, 1 to destroy.
override_change=delete-create module.frontend.aws_ecs_task_definition.app
override_change=update module.frontend.aws_ecs_service.app
OVERRIDE_APPLY_EXIT=0
override_stable_exit=0
OVERRIDE_PROJECT_SERVED=yes
```

## Step 7: the run, 2026-12-09T19:34:21Z to 20:04:42Z

```
CANDIDATE_EXIT=0
k6_exit=0
step=1 rate_per_min=5 signed_in_sessions=26 signin_p95_ms=308.1 save_p95_ms=80.6 page_p95_ms=321.6 signin_success=1.0000 signin_attempts=26 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=2 rate_per_min=10 signed_in_sessions=51 signin_p95_ms=291.0 save_p95_ms=67.3 page_p95_ms=318.6 signin_success=1.0000 signin_attempts=51 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=3 rate_per_min=25 signed_in_sessions=125 signin_p95_ms=281.1 save_p95_ms=74.8 page_p95_ms=330.5 signin_success=1.0000 signin_attempts=125 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=4 rate_per_min=50 signed_in_sessions=251 signin_p95_ms=357.9 save_p95_ms=89.5 page_p95_ms=453.5 signin_success=1.0000 signin_attempts=251 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=5 rate_per_min=75 signed_in_sessions=376 signin_p95_ms=560.8 save_p95_ms=94.2 page_p95_ms=487.9 signin_success=1.0000 signin_attempts=376 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
figure_sessions_per_minute=75
figure_step=5
figure_meets_assumed_peak=yes
assumed_candidates=5000
assumed_first_hour_share=0.2
assumed_peak_factor=3
assumed_peak_per_minute=50
session_questions=20
session_think_seconds=15
session_autosaves=3
session_first_sign_in=no
FIGURE_SESSIONS_PER_MINUTE=75
signin_refused_step1=0 attempts=26 source=k6
signin_refused_step2=0 attempts=51 source=k6
signin_refused_step3=0 attempts=125 source=k6
signin_refused_step4=0 attempts=251 source=k6
signin_refused_step5=0 attempts=376 source=k6
generator_samples=30
generator_k6_samples=30
generator_k6_cpu_max_pct=45
log_ingestion_wait_s=120
signin_log_reading=lower-bound count_of_record=k6
ecs_step1_CPUUtilization=max=12.788087844848633 avg=7.33
ecs_step1_MemoryUtilization=max=16.357421875 avg=14.57
signin_log_lines_step1=0 rate_per_min=5
ecs_step2_CPUUtilization=max=14.278943061828613 avg=11.8
ecs_step2_MemoryUtilization=max=18.45703125 avg=17.82
signin_log_lines_step2=0 rate_per_min=10
ecs_step3_CPUUtilization=max=27.27371597290039 avg=22.34
ecs_step3_MemoryUtilization=max=19.04296875 avg=18.59
signin_log_lines_step3=0 rate_per_min=25
ecs_step4_CPUUtilization=max=48.916500091552734 avg=40.71
ecs_step4_MemoryUtilization=max=20.166015625 avg=19.4
signin_log_lines_step4=0 rate_per_min=50
ecs_step5_CPUUtilization=max=70.7433090209961 avg=61.14
ecs_step5_MemoryUtilization=max=21.19140625 avg=20.72
signin_log_lines_step5=0 rate_per_min=75
ecs_counts_after_run=2 2
BOUND=unnamed
bound_unattended=deferred
ASSUMPTIONS=candidates:5000 first_hour_share:0.20 peak_factor:3 peak_per_minute:50
```

**The figure: 75 signed-in sessions a minute** (step 5, the highest step), against the assumed peak of 50. The
assumptions it stands beside are those of D-83: 5,000 candidates, 20 % of them in the first hour, a peak minute three
times the mean, and password sign-in only. `k6_exit=0`: every threshold held at every step, and the run lasted its
full length (30 min 21 s) with `dropped=0` throughout.

| Step | Rate a minute | Attempts (k6) | Refused (k6) | Signed in | `signin_success` | Sign-in p95 ms | Save p95 ms | Page p95 ms | Sign-in log lines | CPU max % (avg) | Memory max % | met |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 5 | 26 | 0 | 26 | 1.0000 | 308.1 | 80.6 | 321.6 | 0 | 12.8 (7.3) | 16.4 | yes |
| 2 | 10 | 51 | 0 | 51 | 1.0000 | 291.0 | 67.3 | 318.6 | 0 | 14.3 (11.8) | 18.5 | yes |
| 3 | 25 | 125 | 0 | 125 | 1.0000 | 281.1 | 74.8 | 330.5 | 0 | 27.3 (22.3) | 19.0 | yes |
| 4 | 50 | 251 | 0 | 251 | 1.0000 | 357.9 | 89.5 | 453.5 | 0 | 48.9 (40.7) | 20.2 | yes |
| 5 | 75 | 376 | 0 | 376 | 1.0000 | 560.8 | 94.2 | 487.9 | 0 | 70.7 (61.1) | 21.2 | yes |

**Against session 1.** At the same 50 and 75 a minute, session 1 signed in 149 and 133 sessions with `signin_success`
0.5936 and 0.3547, refused at Auth's `Request rate limit reached`. Here no sign-in was refused at any step. The only
change between the sessions on the served path is `rate_limit_token_refresh` from 150 to 600: between session 1's
build and this one, `git diff --quiet a04debaf8 953763b55 -- apps/frontend apps/supabase packages ':!packages/dev-seed'`
exits 0 (the 20 changed files are in `apps/docs`, `infra`, `.claude/skills` and `packages/dev-seed`, which the frontend does not
depend on), and step 2 read every other Auth limit unchanged. So the raised limit is what lifted the ceiling.

**The figure is a lower bound.** Step 5 was the highest step the run had (`MAX_RATE=75`), and it met every
threshold. No bound was reached, so `BOUND=unnamed` stands: unattended, the script defers the bound (207-09-B), and
with `PEAK_MET=yes` none is named afterwards (plan Task 2, instruction 6 names a bound only for `PEAK_MET=no`).

**Where the headroom ends first, as far as the record shows.** This is a reading, not a bound:

- **Task CPU.** At 75 a minute the service's CPU averaged 61 % and peaked at 71 %, above the autoscaling target of 60
  (`AUTOSCALING_CPU_TARGET=60`), and the service had scaled out to 2 tasks by the end of the run
  (`ecs_counts_after_run=2 2`, against `1 1` in session 1). The record does not say when within step 5 the second
  task started. The autoscaling ceiling of staging is 2.
- **Auth.** The token budget is 120 a minute; 75 a minute used under two thirds of it, plus the sessions' own
  refreshes. A second task signs in from a second address, which has its own per-address budget.
- **Generator.** `generator_k6_cpu_max_pct=45` over 30 samples of the named k6 container: the generator was not
  saturated.
- **Database.** No refusal, error or latency rise points at it: save p95 stayed under 95 ms.

**Sign-in log lines.** All 0, as expected with no refusal: `Contestant sign-in failed:` lines are written only for a
refused sign-in, and `signin_log_reading=lower-bound` keeps k6 as the count of record.

## Restore and teardown (steps 8–9)

```
restore_plan_exit=2
restore_change=delete-create module.frontend.aws_ecs_task_definition.app
restore_change=update module.frontend.aws_ecs_service.app
RESTORE_APPLY_EXIT=0
restore_stable_exit=0
restore_check_plan_exit=0
RESTORE_PLAN=No changes
SMOKE_EXIT=0
```

The stopped attempts of step 9:

```
ACCOUNTS_TEARDOWN_EXIT=1
ACCOUNTS_REMOVED=
GATE_FAIL step=9 reason=accounts-teardown
ACCOUNTS_TEARDOWN_EXIT=0
ACCOUNTS_REMOVED=4989
TEARDOWN_EXIT=0
DROP_PROJECT_EXIT=0
VERIFY_CLEAN_EXIT=0
clean_users=0
clean_candidates=0
clean_project=0
LOAD_USERS_LEFT=0
LOAD_CANDIDATES_LEFT=0
LOAD_PROJECT_LEFT=0
ACCOUNTS_BALANCE_OK=no created=5000 removed=4989
GATE_FAIL step=9 reason=accounts-removed-below-created
```

The completed step 9:

```
ACCOUNTS_TEARDOWN_EXIT=0
ACCOUNTS_REMOVED=0
ACCOUNTS_REMOVED_COUNT=read
TEARDOWN_EXIT=0
DROP_PROJECT_EXIT=0
VERIFY_CLEAN_EXIT=0
clean_users=0
clean_candidates=0
clean_project=0
LOAD_USERS_LEFT=0
LOAD_CANDIDATES_LEFT=0
LOAD_PROJECT_LEFT=0
ACCOUNTS_BALANCE_OK=yes basis=readback created=5000 removed=4989 attempts=3 users_left=0
ACCOUNTS_UNACCOUNTED=11 counts_not_exact=1
CHECK_SEED_EXIT=0
SESSION_DIR_REMOVED=yes
```

Staging is restored, and the load data is gone:

- the override is removed, and a fresh plan reads `No changes`;
- the deployed smoke run is green (`SMOKE_EXIT=0`);
- no load user, candidate or project is left (0/0/0, read back by both completed teardowns);
- the balance is read back: 5,000 created, 4,989 counted removed, and the 11 that the first teardown attempt removed
  before it stopped are the `ACCOUNTS_UNACCOUNTED=11`; the read-back found no load user left, so none is missing;
- `check-seed.sql` passed, and the session directory, with the synthetic accounts' password file, is removed.

The auth limit is not restored: `rate_limit_token_refresh = 600` is staging's tracked value
(`infra/envs/staging/supabase/terraform.tfvars`), and staging now serves it.

## Observation: staging Auth's admin API under sustained admin writes

On 2026-12-09, staging Auth's admin API failed intermittently under the sitting's sustained admin writes (account
creation and deletion at concurrency 4): two `Cannot reach Supabase` network errors (one coinciding with a host sleep,
one with a host network drop), one `Service Unavailable` (503) after 703 of 2,067 deletions, and an unrecorded failure
of both a create batch and a teardown batch. Session 1 created and removed the same 5,000 accounts without one. This is
an observation, not a LOAD-06 bound: the candidates' sign-ins in step 7 go to `/auth/v1/token`, not the admin API, and
k6 counted 0 refused sign-ins and an `error_rate` of 0 at every step. It is noted for phase 210 and the operator:
a sitting that bulk-creates or bulk-deletes accounts on a hosted project should expect to resume, and the session script
now pre-cleans and balances across resumes.

## The decision (step 11)

```
PEAK_MET=yes figure=75 peak=50
LOAD06_NEEDED=no BOUND=unnamed
LOAD06_ROUTE=none
SESSION_COMPLETE=yes at=2026-12-09T20:24:42Z
```

LOAD-06 is met: the limit session 1 found below the peak (Auth's token limit, 150 per 5 minutes from the one task's
address) was raised through Terraform to 600, read back, and the same load test re-run on the same build served 75
signed-in sessions a minute against the assumed peak of 50, with no refused sign-in.

**For phase 210 (the launch runbook's capacity figure).** The source is this file:
`figure_sessions_per_minute=75` at `rate_limit_token_refresh` 600, build `SERVED_BUILD=953763b55`, measured
2026-12-09, against `PEAK_PER_MINUTE=50` under the assumptions `ASSUMPTIONS=candidates:5000 first_hour_share:0.20
peak_factor:3 peak_per_minute:50`, `PEAK_MET=yes`. `BOUND=unnamed`: the figure is a lower bound, the highest step
tested. The token limit of a production project is sized by the rule on the hosted-settings page; staging's 600 is one
such sizing, not production's.

```
SECRET_GREP_COUNT=0
```

The count is that of the verify's secret-pattern grep over this file, run before the commit.
