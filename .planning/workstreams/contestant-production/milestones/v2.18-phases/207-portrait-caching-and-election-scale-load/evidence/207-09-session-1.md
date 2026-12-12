# 207-09 — Operator session 1 on staging (2026-12-09)

Staging: `https://staging.openvaa.org`. Cluster `openvaa-staging`, service `openvaa-staging-frontend`, region
`eu-north-1`. Hosted Supabase project `cofbsatfrdysyphajsky`. The sitting ran unattended from the standing secrets
file, with `AWS_PROFILE=openvaa-admin`, from 2026-12-09T06:08:26Z to 08:24:03Z. The orchestrator approved the
`staging` environment gate of the deploy run, as the operator had authorised (207-09 Task 1).

Every `key=value` line below is copied from the operator's record file. That file lives outside the repository, and a
grep found no secret in it. Two kinds of line are left out:

- the 50 per-URL lines of each header pass, which are summarised by their counters;
- the generator log's path, which is a home-directory path. Its directory was removed at step 9.

The prose around the lines is the reading of this plan's executor.

## Attempts and resumes

| Attempt | Stopped at | Cause | Fix | Resumed with |
|---|---|---|---|---|
| record 1 | step 0, `GATE_FAIL reason=aws-account-not-staging` | AWS SSO token expired | operator signed in again | new record (`207-session-1-record-2.txt`) |
| record 2 | step 1, `GATE_FAIL reason=push` (`DEPLOY_PUSH_EXIT=1`) | `deploy/staging` cannot fast-forward to HEAD: the deployment workstream deploys snapshot commits | snapshot `a04debaf8` (below) | `--from 1` |
| | step 3, `GATE_FAIL reason=probe-not-removed` | the read-back of the deleted probe reached the CDN's copy | `f23a6366c` (the read-back bypasses the CDN cache) | `--from 3` |
| | step 5, `GATE_FAIL reason=seed` (twice) | the seed's single `bulk_import` exceeded the hosted 8 s statement timeout | `506bc15e6` (records the error line), `31c97cfd9` and `c3ec90eb3` (bounded dev-seed calls) | `--from 5` |
| | step 6, `GATE_FAIL reason=plan` | the x86_64 terraform's AWS provider crashed under Rosetta (`assertion arm_interval`); nothing was applied | arm64 terraform 1.17.2, SHA-256 checked against HashiCorp's `SHA256SUMS` | `--from 6` |
| | step 7, `k6_exit=137` (twice) | k6 OOMKilled: every VU parsed the 5,000-account file | `ef448796e` (`SharedArray`); before it the run was killed, after it about 535 MiB with the same inputs | `--from 7` |
| | step 11, `BOUND=unnamed` | the unattended mode defers the bound (207-09-B) | bound named `auth` | `--from 11 --bound auth` |

```
NOTE deploy_snapshot=a04debaf82fad82fc99735f670deaa42061f2dc5 source_head=1ab5cfb2759f46960031897613ba2bb64c64d7ae tree=HEAD-minus-.planning parent=2f43993efb0f23770ac16ad188ef521115c43925 reason=deploy/staging-not-fast-forward
NOTE first_probe=public-assets/207-probe/2e4cab92-6fe1-4541-88f5-fae7e24b7b51.jpg origin_readback=400 cf-cache-status=BYPASS plain_url_cf-cache-status=HIT reason=cdn-serves-deleted-immutable-object script_fix=f23a6366c
SEED_ERROR=Error: bulkImport failed: canceling statement due to statement timeout
NOTE seed_fix=31c97cfd9 (dev-seed bounded calls, 1000 rows) runs from the workstation; served build unchanged a04debaf8
NOTE terraform=arm64 1.17.2 (scratch, sha256 verified) reason=x86_64 aws provider crashed under Rosetta (assertion arm_interval) at step 6 plan; no apply happened
NOTE step7_first_try k6_exit=137 (oom in docker vm, 3 local supabase stacks); stopped the shared openvaa-local stack, used_MiB=2623 before retry
NOTE step7 k6 oom cause=per-VU parse of the accounts file; fix=ef448796e SharedArray (old OOMKilled, new ~535MiB with the same inputs)
```

**The served tree.** The snapshot `a04debaf8` holds the tree of `1ab5cfb27` without `.planning/`. Its parent is the
`deploy/staging` tip `2f43993ef`. This executor checked both of these:

- `git diff 1ab5cfb27 a04debaf8 -- . ':!.planning'` is empty.
- `git diff d8666e2dd 1ab5cfb27 -- apps/frontend packages` is empty.

`d8666e2dd` is the HEAD of the green full run `206-full`. Between it and `1ab5cfb27`, only these changed outside
`.planning/`: docs, `infra/scripts`, `scripts/tests` and `.prettierignore`. So the served application is the one that
went green. The dev-seed fix of step 5 ran from the workstation and is not in the served build.

## Operator choices (Task 1)

```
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
UNATTENDED=yes secrets_from_file=4 secrets_derived=SUPABASE_URL,PGPASSWORD,PGHOST,PGUSER,PGPORT,PGDATABASE,PGSSLMODE,SMOKE_CONTESTANT_PASSWORD,SMOKE_CONTESTANT_EMAIL
```

The D-83 peak was confirmed through the operator's Task 1 answer, "Override, D-83 peak (Recommended)". It stands as
an assumption beside the figure below.

## Step 0–1: tools, deploy and rollout

```
TOOLS_OK=yes
ACCOUNT_OK=yes
pg_preflight_exit=0
TERRAFORM_VERSION=1.17.2
K6_DIGEST_OK=yes
NO_RUN_ACTIVE=yes
DEPLOY_COMMIT=1ab5cfb2759f46960031897613ba2bb64c64d7ae
HEAD=1ab5cfb2759f46960031897613ba2bb64c64d7ae
LOAD_PROJECT_ID=ee51ef55-446a-45ac-ad14-54882db2aab1
DEPLOY_PUSH_EXIT=0
DEPLOY_RUN_ID=48241575306
AWAITING_STAGING_APPROVAL run=48241575306 environment_id=27389773577
STAGING_APPROVAL_PASSED=yes polls=6
DEPLOY_RUN_EXIT=0
SERVED_BUILD=a04debaf82fad82fc99735f670deaa42061f2dc5
ROLLOUT=COMPLETED
```

## Step 2: the stack's configuration (D-85), read 2026-12-09T06:24:18Z

```
BUILD_SHA=a04debaf82fad82fc99735f670deaa42061f2dc5
ECS_DESIRED_COUNT=1
ECS_RUNNING_COUNT=1
TASK_DEFINITION=arn:aws:ecs:eu-north-1:471112560111:task-definition/openvaa-staging-frontend:40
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
AUTH_RATE_LIMIT_ANONYMOUS_USERS=30 source=api
AUTH_RATE_LIMIT_EMAIL_SENT=100 source=api
AUTH_RATE_LIMIT_SMS_SENT=30 source=api
AUTH_RATE_LIMIT_TOKEN_REFRESH=150 source=api
AUTH_RATE_LIMIT_VERIFY=30 source=api
AUTH_RATE_LIMIT_OTP=30 source=api
AUTH_RATE_LIMIT_WEB3=30 source=api
AUTH_BUDGET_PER_MINUTE=6
VERIFY_BUDGET_PER_MINUTE=6
STEPS_BESIDE_BUDGET=5,10,25,50,75 budget=6
AUTH_BUDGET_WARNING=every-step-after-the-first-is-above-the-budget
```

The Management API did not return the plan, the compute size or the pool sizes. They are `unknown` by 207-09-A. The
service ran one task through the whole load (`ecs_counts_after_run=1 1`), so the autoscaling ceiling of 2 was never
reached.

## PERF-04 (SC2): portrait headers and egress

```
render_urls=50
object_urls=0
RENDER_STATUS=200:50
RENDER_STATUS_P2=200:50
CDN_STATUS_P1=MISS:50
CDN_STATUS_P2=HIT:50
PROBE_OBJECT=public-assets/207-probe/5fd5f509-9bd8-4ca2-9746-88226641292b.jpg
PROBE_UPLOAD_STATUS=200
CACHE_CONTROL_NEW_UPLOAD=public, max-age=31536000, immutable
RENDER_STATUS_NEW_UPLOAD=200
RENDER_CACHE_CONTROL_NEW_UPLOAD=public, max-age=31536000, immutable
PROBE_DELETE_STATUS=200
PROBE_READBACK_STATUS=400
PROBE_REMOVED=1
```

The lines above are those of the first attempt at step 3 (06:24–06:26Z), and of the probe of the resumed attempt.
On the first attempt, all 50 render URLs of the journey answered 200: MISS on the first pass, HIT on the second. On
the resume, both passes were `HIT:50`.

- **Existing portraits.** Each of the 50 rendition reads is about 3 KB (2,841–3,564 B). They still carry
  `public, max-age=3600`: no backfill was made, by design (207-CONTEXT). The CDN hit is the header proof for these
  objects.
- **New uploads.** A new upload and its rendition carry `public, max-age=31536000, immutable`.
- **The probe.** It was written and removed (`PROBE_REMOVED=1`). No staging entity was changed by the check.

```
RECORD_SMOKE_EXIT=0
JOURNEY_RENDER_URLS=50
JOURNEY_OBJECT_URLS=0
EGRESS_EXIT=0
bytes_received_per_journey=1816349
storage_bytes_per_journey=158900
BASELINE_188_18=30277970
EGRESS_SHARE_OF_BASELINE=0,0600
```

**Egress against 188-18.**

- A voter journey now receives 1,816,349 B in total. That is 6.0 % of 188-18's 30,277,970 B.
- Its storage part is 158,900 B, 0.52 % of that figure. The journey requests only render URLs, and no original
  object.

**Image-transformation cost.** This uses the line and prices of the 190.1.1-14 todo, read 2026-12-02. It is derived,
not measured.

- The storage bytes are 0.159 GB per 1,000 journeys. At 0.03 USD/GB of cached egress, that is about 0.005 USD per
  1,000 journeys, as the todo estimated.
- Transformations cost 5 USD a month per started 1,000 distinct portraits over 100. At this load's scale of 5,000
  portraits, that is about 25 USD a month.

**A deleted object and its old URL.** On the first attempt, the read-back of the probe came seconds after its delete.
The plain URL was still served from the CDN (`HIT`), while the origin answered 400 with the cache bypassed.

- Supabase documents that a delete invalidates the Smart CDN within up to 60 seconds, and that a purge does not clear
  browser caches. This was read 2026-12-02 and is cited in `190.1.1-14-storage-cache.md`. The sitting measured only
  the first seconds after the delete.
- A browser that has fetched an immutable portrait may keep it for a year under its old URL.
- The 207 design already gives a replaced portrait a new path. `uploadEntityImage`
  (`apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts`) writes
  `<project>/<table>/<id>/<crypto.randomUUID()>.<ext>`. The dev-seed writer passes `${crypto.randomUUID()}.jpg` to
  `uploadPortrait`. So no object changes under its URL, and a replacement is never served the old bytes.
- What lingers is only the deleted object at its own, unguessable URL, for whoever already holds that URL.

## LOAD-05 (SC3): the candidate load on the staging copy

### Seed, accounts and override (steps 5–6)

```
ENSURE_PROJECT_EXIT=0
SEED_EXIT=0
ACCOUNT_PROBE_EXIT=0
ACCOUNT_PROBE_CREATED=1
ACCOUNTS_CREATE_EXIT=0
ACCOUNTS_CREATED=5000
OVERRIDE_DIGEST=sha256:870d63c85747002c122dfca516baca69194af3032b68c1929a703a33ab9a89cf
OVERRIDE_PLAN_LINE=Plan: 1 to add, 1 to change, 1 to destroy.
override_change=delete-create module.frontend.aws_ecs_task_definition.app
override_change=update module.frontend.aws_ecs_service.app
OVERRIDE_APPLY_EXIT=0
override_stable_exit=0
OVERRIDE_PROJECT_SERVED=yes
```

### The run (step 7), 2026-12-09T07:34:57Z to 08:05:17Z

```
CANDIDATE_EXIT=0
k6_exit=99
step=1 rate_per_min=5 signed_in_sessions=26 signin_p95_ms=358.3 save_p95_ms=87.5 page_p95_ms=357.5 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=2 rate_per_min=10 signed_in_sessions=51 signin_p95_ms=300.4 save_p95_ms=81.0 page_p95_ms=319.1 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=3 rate_per_min=25 signed_in_sessions=126 signin_p95_ms=315.3 save_p95_ms=95.8 page_p95_ms=430.2 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=4 rate_per_min=50 signed_in_sessions=149 signin_p95_ms=373.1 save_p95_ms=111.5 page_p95_ms=494.3 signin_success=0.5936 error_rate=0.0526 save_changed=0 dropped=0 met=no
step=5 rate_per_min=75 signed_in_sessions=133 signin_p95_ms=307.4 save_p95_ms=86.6 page_p95_ms=361.8 signin_success=0.3547 error_rate=0.1994 save_changed=0 dropped=0 met=no
figure_sessions_per_minute=25
figure_step=3
figure_meets_assumed_peak=no
FIGURE_SESSIONS_PER_MINUTE=25
session_questions=20
session_think_seconds=15
session_autosaves=3
session_first_sign_in=no
generator_samples=30
generator_k6_cpu_max_pct=0
ecs_step1_CPUUtilization=max=9.570655822753906 avg=6.24
ecs_step1_MemoryUtilization=max=15.0390625 avg=11.99
signin_failed_step1_count=0 rate_per_min=5
ecs_step2_CPUUtilization=max=15.778348922729494 avg=11.7
ecs_step2_MemoryUtilization=max=17.48046875 avg=16.74
signin_failed_step2_count=0 rate_per_min=10
ecs_step3_CPUUtilization=max=28.891372680664062 avg=21.35
ecs_step3_MemoryUtilization=max=18.896484375 avg=18.16
signin_failed_step3_count=0 rate_per_min=25
ecs_step4_CPUUtilization=max=44.21925735473633 avg=37.21
ecs_step4_MemoryUtilization=max=20.068359375 avg=19.47
signin_failed_step4_count=37 rate_per_min=50
signin_failed_step4_by_message=37|  msg: 'Contestant sign-in failed: Request rate limit reached',
ecs_step5_CPUUtilization=max=33.4073371887207 avg=27.46
ecs_step5_MemoryUtilization=max=20.3125 avg=20.05
signin_failed_step5_count=0 rate_per_min=75
ecs_counts_after_run=1 1
ASSUMPTIONS=candidates:5000 first_hour_share:0.20 peak_factor:3 peak_per_minute:50
```

**The figure: 25 signed-in sessions a minute** (step 3), against the assumed peak of 50. The assumptions it stands
beside are those of D-83: 5,000 candidates, 20 % of them in the first hour, a peak minute three times the mean, and
password sign-in only. `k6_exit=99` is the threshold failure of steps 4 and 5, not an abort. The run lasted its full
length (30 min 20 s: five 300 s steps plus the last sessions), and `dropped=0` at every step.

**What held.**

- No save was refused as changed (`save_changed=0`).
- The p95 figures were well under their thresholds at every step:
  - save at most 111.5 ms;
  - page at most 494.3 ms;
  - sign-in at most 373.1 ms, against a threshold of 2,000 ms.
- The task's CPU peaked at 44 % (step 4), under the autoscaling target of 60, and memory at 20 %.

Steps 4 and 5 failed on the refused sign-ins alone. That shows in two places:

- `signin_success` was below 0.99;
- the step's `error_rate` (`http_req_failed{step}`) was above its threshold. A refused sign-in post is a failed
  request, and a refused session sends nothing after it.

**Sign-in refusals by step.**

| Step | Rate a minute | Sessions started (signed in ÷ success) | Signed in | Refused (k6) | `Contestant sign-in failed:` lines in the step's log window |
|---|---|---|---|---|---|
| 1 | 5 | 26 | 26 | 0 | 0 |
| 2 | 10 | 51 | 51 | 0 | 0 |
| 3 | 25 | 126 | 126 | 0 | 0 |
| 4 | 50 | 251 | 149 | 102 | 37, all `Request rate limit reached` |
| 5 | 75 | 375 | 133 | 242 | 0 |

The started column is derived as `signed_in_sessions / signin_success`.

**Why step 5 signed in fewer than step 4.** The record shows that every session started: 375 = 75 × 5,
`dropped=0`. None was aborted. The difference is the sign-in success rate.

- Both throttled steps signed in close to the same ceiling: 149 and 133 in five minutes, or 26–30 a minute.
- Step 4 began with whatever budget step 3 had left. Step 5 began after step 4 had used its budget up.
- So step 5's lower count fits a fixed per-caller budget that refills at about 30 a minute. It does not show fewer
  sessions or an abort.

**The 0 refusal lines at step 5 are not explained by the record.** k6 counted about 242 refused sign-ins at step 5
and about 102 at step 4. The log windows held 0 and 37 lines. Every refusal of the sign-in action logs
`Contestant sign-in failed: <message>` (`apps/frontend/src/lib/auth/passwordLogin.ts`). So the log count undercounts
at both throttled steps. k6's `signin_success` is the count of record.

Two causes are possible. Both are UNCONFIRMED:

- the task's `awslogs` driver runs in `mode = "non-blocking"` (`infra/modules/frontend-service/service.tf`) and drops
  lines when its buffer is full;
- a partial Logs Insights result.

The windows are wall-clock windows from the run's start. The run's length (30 min 20 s) leaves no room for a
step-length offset, so a misaligned window does not explain the gap.

### The bound: `auth`

```
BOUND=auth
bound_source=flag
```

**The per-caller reasoning holds.** This executor checked it against the code:

- The sign-in is the frontend server's form action. `passwordLoginAction` calls `passwordLogin`, which calls
  `locals.supabase.auth.signInWithPassword`.
- That client is the request's server client, `createSupabaseServerClient` in `apps/frontend/src/lib/supabase/server.ts`.
  It uses the default fetch and forwards no client-address header.
- In `@supabase/auth-js` 2.119.2, `signInWithPassword` is `POST <url>/auth/v1/token?grant_type=password`.
- The task runs with `assign_public_ip = true`, and one task served the whole run.

So every candidate's sign-in reached Supabase Auth from the one task's address, and one per-address budget served all
of them. The refusal message is Auth's own: `Request rate limit reached`. CPU, memory, save and page latencies were
all far from a limit, so the bound is `auth` and not `task-cpu` or `database`.

The generator is not the bound either: the refusals are the server's rate-limit answers. `generator_k6_cpu_max_pct=0`
means the monitor found no container named k6, not that the generator was idle.

**Which budget binds: not the one the script computed.** `AUTH_BUDGET_PER_MINUTE=6` comes from
`rate_limit_otp=30` per 5 minutes, the research's assumption A1. The run contradicts it as the binding limit of the
password sign-in. Steps 2 and 3 signed in 51 and 126 sessions in five minutes with no refusal, that is 10 and 25 a
minute, above 6.

The refusals began between 25 and 50 a minute, and the two throttled steps held at about 26–30 a minute. That
matches `rate_limit_token_refresh=150` per 5 minutes, or 30 a minute. The password sign-in is a request to
`/auth/v1/token`, the endpoint whose per-address limit that setting is.

This attribution is inferred from the measurement and the endpoint. It is UNCONFIRMED against the Auth server's
source, which is not reachable from this checkout. The gap round should confirm it (see the decision below).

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
ACCOUNTS_TEARDOWN_EXIT=0
ACCOUNTS_REMOVED=5000
TEARDOWN_EXIT=0
DROP_PROJECT_EXIT=0
VERIFY_CLEAN_EXIT=0
clean_users=0
clean_candidates=0
clean_project=0
LOAD_USERS_LEFT=0
LOAD_CANDIDATES_LEFT=0
LOAD_PROJECT_LEFT=0
ACCOUNTS_BALANCE_OK=yes
CHECK_SEED_EXIT=0
SESSION_DIR_REMOVED=yes
```

Staging is restored, and the load data is gone:

- the override is removed, and a fresh plan reads `No changes`;
- the deployed smoke run is green;
- 5,000 accounts were created and 5,000 removed;
- no load user, candidate or project is left;
- the session directory, with the synthetic accounts' password file, is removed.

`SERVED_SETTINGS_UNCHANGED` applies to the served path only; this sitting took the override path.

## Phase 202's served column walk (step 10)

```
WALK_START_DEFAULT_LOCALE=en
WALK_START_BUILD=a04debaf82fad82fc99735f670deaa42061f2dc5
WALK_ELECTION_ID=ae06bef0-149e-4dae-9ddc-da6517e83507
WALK_INSERT_EXIT=0
WALK_SET_fi_EXIT=0
WALK_fi_DEFAULT_LOCALE_SERVED=2
WALK_fi_EN_SHOWS_NAME=0
WALK_fi_DISAGREEMENT_LINES=1
WALK_SET_sv_EXIT=0
WALK_sv_DEFAULT_LOCALE_SERVED=1
WALK_sv_EN_SHOWS_NAME=0
WALK_sv_DISAGREEMENT_LINES=1
WALK_SET_en_EXIT=0
WALK_en_DEFAULT_LOCALE_SERVED=2
WALK_en_DISAGREEMENT_LINES=0
WALK_DELETE_EXIT=0
WALK_ELECTION_LEFT=0
WALK_END_DEFAULT_LOCALE=en
WALK_END_BUILD=a04debaf82fad82fc99735f670deaa42061f2dc5
```

The walk was made, and staging was left as it was found: the locale is back at `en`, the temporary election is
deleted and the build is unchanged. Against the research's expectations (207-RESEARCH § Phase 202's served column
walk):

- **As expected.**
  - The served `defaultLocale` followed the column to `fi` (2 of 2 fetches) and back to `en` (2 of 2).
  - A disagreement line was logged once for `fi` and once for `sv`, and none for `en`.
- **Not as expected.**
  - For `sv`, one of two fetches served `defaultLocale:"sv"` (`WALK_sv_DEFAULT_LOCALE_SERVED=1`), 65 s after the
    change, against a 60 s memo.
  - `/en/` did not show the temporary election's name for `fi` or `sv` (`EN_SHOWS_NAME=0`). The script inserted the
    election without setting it visible to voters. 202-05's checklist said "readable by anon (set `open_for_voters` if
    needed)" and "if not a plain HTML substring, read `/__data.json`". So the 0 may be the script's check rather than
    the product. UNCONFIRMED.

This walk is row C.20 of `206-13-carry.md`. Both points are filed as one pending todo:
`.planning/todos/pending/2026-12-09-c20-served-column-walk-name-fallback-unshown-and-sv-served-once.md`. Neither
blocks PERF-04, LOAD-05 or LOAD-06.

## Phase 206's staging rows C.16–C.19

```
ROW C.16=not walked: environment operator decision 2026-12-09: mark as not walked (unattended sitting; no screen reader or phone)
ROW C.17=not walked: environment operator decision 2026-12-09: mark as not walked (unattended sitting; no screen reader or phone)
ROW C.18=not walked: environment operator decision 2026-12-09: mark as not walked (unattended sitting; no screen reader or phone)
ROW C.19=not walked: environment operator decision 2026-12-09: mark as not walked (unattended sitting; no screen reader or phone)
```

Each row is filed as a pending todo naming A11Y-08 and the row (`.planning/todos/pending/2026-12-09-a11y-08-c16-…`
to `…-c19-…`). By the guide, this does not reopen phase 206.

## The decision (step 11)

```
PEAK_MET=no figure=25 peak=50
LOAD06_NEEDED=yes BOUND=auth
LOAD06_ROUTE=gaps-round-and-session-2
SESSION_COMPLETE=yes at=2026-12-09T08:24:03Z
```

LOAD-06 is not met at session 1. The peak of 50 sign-ins a minute was refused at the Auth per-address budget, which
held at about 30 a minute. The route is `/gsd-plan-phase 207 --gaps` and an operator session 2. Session 2 re-runs the
same command:

```
--copy override --candidates 5000 --first-hour-share 0.20 --peak-factor 3
```

It runs after a hosted Auth limit is raised through Terraform in `infra/envs/staging/supabase/terraform.tfvars`
(`auth_rate_limits`), never in the dashboard.

The mitigation candidates are these:

- **`rate_limit_token_refresh`.** This is the measurement's candidate: the 30-a-minute ceiling matches its 150 per 5
  minutes.
- **`rate_limit_otp` and `rate_limit_verify`.** These are the research's candidates. The run shows that
  `rate_limit_otp=30` did not bind the password sign-in.

The gap round confirms which key governs `/auth/v1/token?grant_type=password` before it chooses the value. At the
peak, that is at least 250 per 5 minutes, plus the sessions' own refreshes.
