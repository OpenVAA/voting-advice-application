# 210-06 — Before the sitting (2026-12-10)

Task 1 of plan 210-06: the runbook's capacity figure, the budget halves of the sitting, and the session self-test.

## Capacity (D-96, 210-P1)

Both 207 operator sessions have evidence:

- `207-09-session-1.md` records `PEAK_MET=no figure=25 peak=50` and `LOAD06_NEEDED=yes BOUND=auth`, routed to a gap
  round and a session 2.
- `207-12-session-2.md` is that session 2: the same command (`--copy override --candidates 5000 --first-hour-share 0.20
  --peak-factor 3`, `--session 2`) after `rate_limit_token_refresh` was raised to 600 through Terraform, and it closes
  LOAD-06 (`LOAD06_NEEDED=no`). Its own closing section names itself as phase 210's source.

So by the plan's rule (the session-2 evidence when it exists) the source is
`.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-12-session-2.md`.
No operator decision was needed: session 2 is a LOAD-06 capacity session of the same load test.

Record lines used (copied from the source):

```
SOURCE=207-12-session-2.md
SERVED_BUILD=953763b5564548cb7e1803c4e9a0cbac28d72faa
STEPS=5,10,25,50,75
STEP_SECONDS=300
FIRST_SIGN_IN=off
AUTH_RATE_LIMIT_TOKEN_REFRESH=600 source=api
step=5 rate_per_min=75 signed_in_sessions=376 signin_p95_ms=560.8 save_p95_ms=94.2 page_p95_ms=487.9 signin_success=1.0000 signin_attempts=376 signin_refused=0 error_rate=0.0000 save_changed=0 dropped=0 met=yes
k6_exit=0
figure_sessions_per_minute=75
figure_step=5
figure_meets_assumed_peak=yes
session_questions=20
session_think_seconds=15
session_autosaves=3
session_first_sign_in=no
ecs_step5_CPUUtilization=max=70.7433090209961 avg=61.14
ecs_counts_after_run=2 2
AUTOSCALING_CPU_TARGET=60 source=module-default
AUTOSCALING_CEILING=2 source=tfvars
BOUND=unnamed
ASSUMPTIONS=candidates:5000 first_hour_share:0.20 peak_factor:3 peak_per_minute:50
PEAK_PER_MINUTE=50
PEAK_MET=yes figure=75 peak=50
LOAD06_NEEDED=no BOUND=unnamed
```

Date: the run of step 7, 2026-12-09T19:34:21Z to 20:04:42Z.

The bound: `BOUND=unnamed` with step 5 the highest step (`MAX_RATE=75`) and every threshold met, so the page states
the figure as a lower bound, not a maximum. The runbook's capacity section now states, in the form of Operations §
Election-day scaling: the date, the steps, build `953763b55`, the token limit (600), the figure (75), the session's
shape, that it is a lower bound and why, step 5's CPU peak and the scale-out to 2 tasks, the peak of 50 with the D-83
assumptions, and that the peak was met. The marker line and the five fill-in items are gone.

```
CAPACITY=filled
PAGE_MARKER_COUNT=0
PAGE_FILL_IN_COUNT=0
VALIDATE_LINKS_EXIT=0
```

## The budget halves (210-Q3)

The rule: a half is settled by 207-09 only if its record shows both a rate-limit refusal on that path and a sign-in
from a second client address answered during the refusal window.

- **Email half** (the password sign-in through the frontend server). Session 1's record shows rate-limit refusals on
  this path (`signin_failed_step4_by_message=37|  msg: 'Contestant sign-in failed: Request rate limit reached'`,
  `signin_success=0.5936` at step 4 and `0.3547` at step 5). It shows no sign-in from a second client address during
  the refusal window: every session came from the one generator through the one task (`ecs_counts_after_run=1 1`).
  Session 2 refused no sign-in (`signin_refused=0` at every step), so it adds neither condition. Not settled.
- **Code half** (the code sign-in through `account-access`). Neither session's record holds a line on that path: the
  load test signs in with a password only (`session_first_sign_in=no`, `FIRST_SIGN_IN=off`). Not settled.

```
BUDGET_EMAIL_SETTLED=no reason=refusal-seen(signin_failed_step4_by_message=37 Request rate limit reached) second-address-sign-in=absent(ecs_counts_after_run=1 1, one generator); session-2 signin_refused=0
BUDGET_CODE_SETTLED=no reason=no-record-line-on-the-account-access-path(session_first_sign_in=no FIRST_SIGN_IN=off) in either session
BUDGET_FLAG=both
```

The staging-auth part of the sitting therefore runs with `--budget both` and needs the codes file.

## Self-test and HEAD

```
SELFTEST=bash .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh
SELFTEST_RESULT=ALL 36 SCENARIOS PASSED (387 checks)
SELFTEST_EXIT=0
HEAD=2073237611b37d58efda82551868af92f650d8e4
```

`HEAD` is the tree the self-test ran on, before this task's commit; the commit changes only the runbook page and this
file, neither of which the self-test reads.
