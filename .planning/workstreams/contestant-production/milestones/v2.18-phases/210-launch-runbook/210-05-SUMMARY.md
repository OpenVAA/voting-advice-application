---
phase: 210-launch-runbook
plan: 05
subsystem: infra
tags: [operator-session, sitting-script, staging-auth, production-read-only, sign-in-budget, self-test, guide]
status: complete

requires:
  - phase: 210-04
    provides: "evidence/210-session.sh core (part dispatch, record, gates, ask/confirm, --from) and its self-test with the stubs"
  - phase: 210-01
    provides: "infra/scripts/contestant-access.sql, whose read form the production part's step 11 runs"
provides:
  - "evidence/210-session.sh: the staging-auth part (steps 4 and 5) and the production part (steps 6 to 11), both attended only; the production part writes nothing by construction"
  - "evidence/210-session-selftest.sh: 36 named cases, all passing (387 checks), production_no_write among them"
  - "evidence/210-session-guide.md: the one-page operator guide to the whole sitting"
affects: [210-06, 210-07]

actuals:
  tokens: 15500
  tasks: 3
  commits: 3
plan_head_before: 45aeb6ee29a23570e0959dfadfc5581337a54bb8
plan_head_after: e80adbe1f62c98a003d0019cfcb09768374f0485
requirements-addressed: [OPS-04]
requirements-completed: []

tech-stack:
  added: []
  patterns:
    - "an attended part is refused from the arguments alone (--secrets-file or --secrets-check, exit 2) before the secrets file is opened, and every step of it calls attended_only as a second guard"
    - "read-only by construction: the part exports PGOPTIONS='-c default_transaction_read_only=on' whole (overriding the shell's) and unsets CONTESTANT_ACCESS_SET, and every psql call goes through ro_psql (env -u CONTESTANT_ACCESS_SET, PGOPTIONS given again); the session's default_transaction_read_only is read back and gated on"
    - "a value that must never be printed is redacted in emit() by a fixed-string awk replace, and given to curl in a config on standard input (-K -) so it is in no argument list"
    - "the safety checks of a part's first step run again before the first step of a resumed run"

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-guide.md
  modified:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-OPERATOR-DECISIONS.md

key-decisions:
  - "210-Q3: the budget halves are a flag (--budget email|code|both|none) that the operator plan sets from 207-09's record"
  - "210-Q4: no production write in the sitting; closing the production Contestant App before launch is the runbook's hand step, named in words in the script's header and the guide"
  - "D-97 is kept by a read-only transaction for every production database call, the probe's own psql included"
  - "210-05-A: the budget verdict also takes the operator's optional auth-log answer as proof the limit was reached, because both sign-in paths answer a rate-limit refusal as a wrong password"
  - "210-05-B: the production part takes only an sb_publishable_ key; the email half needs SMOKE_CONTESTANT_EMAIL from the shell and records not-run without it"

patterns-established:
  - "Each part's functions use the prefix PFX (the part's name with - as _): <pfx>_step<N>, exit_trap_<pfx>"

duration: 15min
completed: 2026-12-08
---

# Phase 210 Plan 05: the sitting's attended parts and the operator's guide Summary

**`evidence/210-session.sh` gains `--part staging-auth` (step 4, the bank sign-in on staging; step 5, the shared
sign-in budget per half with the verdict `shared|per-client|inconclusive` and `BUDGET_WINDOW_END`) and
`--part production` (steps 6 to 11: safety checks, the conformance probe, check 1, the deployment settings check, the
carried reads and the launch state, ending `PRODUCTION_WRITES=none`), both refused with a secrets file before it is
opened; the production part cannot write, because every psql call runs in a read-only transaction with no settings
value, and the `production_no_write` self-test case shows it; `210-session-guide.md` is the operator's one page.**

## Performance

- **Started:** 2026-12-08T23:04:23Z
- **Completed:** 2026-12-08T23:19Z (host clock)
- **Tasks:** 3 of 3
- **Files:** 1 created, 3 modified

## Accomplishments

- **Task 1, staging-auth** (`e9476f55b`). `part_steps` gains `staging-auth` (4 5) and `production` (6 to 11). The
  attended refusal sits right after the part is known: `--secrets-file` or `--secrets-check` with either part exits 2
  naming the part as attended only, before the file is opened (a missing file path gives the same message, not "cannot
  read"). `--from` now defaults to the part's first step. New flags `--budget` (required for staging-auth) and
  `--budget-codes` (mode 600/400, outside the tree, four codes; refused otherwise, `not-run` when absent).
  - Step 4 records `STAGING_HEALTH`, prints `https://staging.openvaa.org/en/contestant/login`, and asks
    `CHECK4_BANK_SIGN_IN=completed|failed` (recorded, not gated).
  - Step 5, after `y`: per half 31 attempts with one random 24-character password made here. The email half posts the
    form body from a file (`jq` builds it from the environment) to `/contestant/login/email` with `Origin`, no redirect
    followed; the code half posts `code-sign-in` bodies to staging's `account-access`, codes 8, 8, 8 and 7 times. Each
    answer is classified by status (and, for the code half, the result word) and its body deleted. Recorded:
    `BUDGET_<HALF>_STARTED`, `_FIRST_CLIENT=<n>/31`, `budget_<half>_answers=…`, `_SECONDS`, `_IN_WINDOW`,
    `BUDGET_WINDOW_END`, `_OTHER_NETWORK`, `_AUTH_LOG_429`, `BUDGET_<HALF>`. `--budget none` records
    `BUDGET=not-run reason=settled-by-207-09` and sends nothing.
- **Task 2, production** (`ba1af9fd6`). Flags `--downstream-root` (required), `--probe-checkout` (default this
  checkout), `--production-log-group` (default `/openvaa/nuorten-2027/frontend`). The ref and project id are read from
  the downstream `terraform.tfvars` at argument time so that `emit` redacts both from every line from the first one.
  - Step 6 (`production_safety` plus the AWS read): tools; the ref's and id's forms; ref ≠ staging's;
    `PRODUCTION_REF_SHA8`; no `PGHOSTADDR`/`PGSERVICE`; not port 6543; the ref from `postgres.<ref>` on a
    `*.pooler.supabase.com` host or from `db.<ref>.supabase.co`, not staging's, equal to the downstream root's;
    `SUPABASE_ACCESS_TOKEN` and an `sb_publishable_` key (names only); `select 1`; `PG_READ_ONLY=on` gated;
    `AWS_REACHABLE`. A resumed run (`--from 7` and later) runs `production_safety` first.
  - Steps 7 to 11 record and never stop: `PROBE_EXIT`, `PROBE_UPSTREAM_COMMIT`, `DOWNSTREAM_COMMIT`, `PROBE_PASSED`,
    `PROBE_FAILED` (names only; the probe's lines are shown on the terminal redacted); `CHECK1_STATUS`/`CHECK1_RESULT`
    (url and wrong header given to curl on standard input); `SETTINGS_CHECK_EXIT`, `ACCESS_CALLER_MAX`;
    `DEFAULT_LOCALE`, `APP_NAME_OVERRIDE`, `LOG_READ`, `BASE_LOCALE_LINES_30D` (`filter @message like "but this build's
    base locale is"`, so no field name is assumed); `LAUNCH_*` from the settings command's read; then
    `PRODUCTION_WRITES=none` as the part's last line before `part=production done=`.
- **Task 3, the guide** (`e80adbe1f`). Have ready per part, the three run commands (every continued line at most 60
  characters), the step table with durations, what each part writes in the script's words, and "What to send back".

## Task Commits

1. **Task 1: the staging-auth part and the attended-part refusal** - `e9476f55b` (feat)
2. **Task 2: the production part, read-only by construction** - `ba1af9fd6` (feat)
3. **Task 3: the operator's guide** - `e80adbe1f` (docs)

## Checks and their results

| Check | Command (as run) | Result |
|---|---|---|
| Task 1 RED | `bash 210-session-selftest.sh` with the 7 new cases, before the part | `selftest_exit=1`, `FAILED: 53 of 290 checks`, only the 7 new cases |
| Task 1 | the plan's verify block | `syntax_exit=0`, `auth_refused_exit=2`, `prod_refused_exit=2`, `selftest_exit=0` (`ALL 29 SCENARIOS PASSED (290 checks)`) |
| Task 1 greps | `grep -c BUDGET_WINDOW_END`; `grep -cE "^#   ?[45] "` | `2`; `2` |
| Task 2 RED | the self-test with the 7 production cases, before the part | `selftest_exit=1`, `FAILED: 70 of 387 checks`, only the 7 new cases |
| Task 2 | the plan's verify block | `syntax_exit=0`; `PRODUCTION_REF_SHA8=3 probe-hosted.mjs=3 check-deployment-settings.sql=2 default_transaction_read_only=6 PRODUCTION_WRITES=none=2 BASE_LOCALE_LINES_30D=2`; `write_sets=0`; `selftest_exit=0` (`ALL 36 SCENARIOS PASSED (387 checks)`, `production_no_write` among them) |
| Task 2 header / pipes | `grep -cE "^#   ?([0-9]\|1[01]) "`; `grep -cE '\| *(tee\|grep\|awk\|sed).*\$\?'` | `12`; `0` |
| Task 3 | the plan's verify block | `What to send back`=1, `writes nothing`=2, `long_lines=0` (and no continued line over 60); `step 12\|PROD_CONTESTANT`=0 |
| Comment hygiene | `yarn assert:comment-hygiene` (background) | 0 violations, `hygiene_exit=0` |

`production_no_write` asserts: exit 0; every psql stub call (at least six, the probe's own included) saw
`PGOPTIONS=-c default_transaction_read_only=on` and no `CONTESTANT_ACCESS_SET`, although the case's shell exported
`CONTESTANT_ACCESS_SET=contestantApp=false` and `PGOPTIONS=-c default_transaction_read_only=off`; the settings command
ran once, as a read; `terraform` never called; `aws` saw only `sts get-caller-identity`, `logs start-query` and
`logs get-query-results`; curl made exactly one request, `POST https://<ref>.supabase.co/functions/v1/identity-callback`,
with a wrong `x-identity-callback-secret`; the record's last line before `part=production done=` is
`PRODUCTION_WRITES=none`; neither the fixture ref nor the fixture project id is in the output, the record or the call log.

No hosted system was called: the script ran only against the stubs and in its two refusal checks. No E2E run: no
served change (every file is under `.planning/`).

## Decisions Made

- **210-Q3** (recorded here as planned): the budget halves are the `--budget` flag, set by plan 210-06.
- **210-Q4** (recorded here as planned): the sitting makes no production write; closing the production Contestant App
  before launch is the runbook's hand step, named in words in the script header and the guide (no `CONTESTANT_ACCESS_SET`
  value appears in the script's attended parts).
- **D-97's means:** a read-only transaction for every production database call, read back as `PG_READ_ONLY=on` and gated.
- **210-05-A, 210-05-B:** see Operator decisions.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] The budget verdict could never give `per-client`**
- **Found during:** Task 1
- **Issue:** the email form answers 400 and the code sign-in answers `invalid-credentials` for any sign-in error, the
  rate limit included (`passwordLogin.ts`, `account-access` `codeSignIn`), so `BUDGET_<HALF>_FIRST_CLIENT` reads 0 when
  the limit is reached and the planned rule could only give `shared` or `inconclusive`.
- **Fix:** an optional attended question on staging's auth log (`BUDGET_<HALF>_AUTH_LOG_429`); `per-client` needs the
  other network signed in, the 31 inside 300 s, and the limit seen (first client or auth log). Operator decision 210-05-A.
- **Commit:** `e9476f55b`

**2. [Rule 2 - Missing critical] A resumed production run would skip the safety checks**
- **Found during:** Task 2
- **Issue:** step 6 holds the ref and port checks; `--from 7` would have connected without them.
- **Fix:** `production_safety` runs before the first step of any resumed production run; a self-test case proves a
  `--from 9` run on staging's ref stops at step 6 before any call.
- **Commit:** `ba1af9fd6`

**3. [Rule 2 - Missing critical] Further connection guards in step 6**
- **Found during:** Task 2
- **Fix:** `PGHOSTADDR`/`PGSERVICE` set stops (they could stand in for the checked host, as the probe also refuses);
  a pooler user requires a `*.pooler.supabase.com` host; the session's `default_transaction_read_only` is read back and
  gated on `on`; `PGOPTIONS` is set whole, not appended to, so a shell value cannot reopen a writable transaction.
- **Commit:** `ba1af9fd6`

**4. [Rule 1 - Bug] `--from` defaulted to 0, which is not a step of the new parts**
- **Fix:** `--from` defaults to the part's first step.
- **Commit:** `e9476f55b`

**5. Scope additions within the plan's intent:** `DOWNSTREAM_COMMIT` beside `PROBE_UPSTREAM_COMMIT` (Pitfall 6);
`PROBE_PASSED` and `PROBE_COULD_NOT_RUN`; `SETTINGS_CHECK_FINDING` on a finding; `LOG_READ=yes|failed` besides
`not-found`; `BUDGET_EMAIL=not-run reason=no-smoke-contestant-email`; `PRODUCTION_WRITES=none` is emitted by the run
loop after step 11, so it is always the part's last line before its done line.

## Operator decisions

- **210-05-A** (appended to `210-OPERATOR-DECISIONS.md`): the optional auth-log answer counts as proof the limit was
  reached. To reverse: answer `skip`, or remove the question and its arm of the rule.
- **210-05-B** (appended): only an `sb_publishable_` key passes step 6; the email half needs `SMOKE_CONTESTANT_EMAIL`
  from the shell. To reverse: widen the key `case` in `production_safety`.

## Deferred Issues

None new. The red gates of `deferred-items.md` are unchanged; no gate they name was run by this plan.

## Known Stubs

None. The script's stubs live in its self-test only.

## Notes for plan 06 (the sitting)

Run from the repository root with `S=$(git ls-files '*/210-session.sh')` and one record, `~/210-session-record.txt`
(appended to; each run opens `part=<name> started=`).

- **rehearsal — unattended is allowed** (the orchestrator, from the secrets file):
  `bash "$S" --part rehearsal --secrets-check --secrets-file ~/.config/openvaa/staging-sitting.env` (must print
  `SECRETS_MISSING=none`), then `caffeinate -i bash "$S" --part rehearsal --secrets-file
  ~/.config/openvaa/staging-sitting.env --record ~/210-session-record.txt < /dev/null > ~/210-session-rehearsal.log 2>&1`.
  Needs the workstation's AWS SSO (staging account) and `gh`. Resume with `--from N`.
- **staging-auth — operator only** (refused unattended): `bash "$S" --part staging-auth --budget <email|code|both|none>
  [--budget-codes ~/210-budget-codes.txt] --record ~/210-session-record.txt`. Plan 06 sets `--budget` from
  `207-09-session-1.md` per 210-Q3. Needs an identity-provider test identity (step 4), `SMOKE_CONTESTANT_EMAIL` in the
  shell for the email half, the codes file and the last code's password for the code half, a phone on another network,
  and optionally a look at staging's auth log. Staging sign-ins may be refused until the recorded `BUDGET_WINDOW_END`:
  do not run it beside the rehearsal's step 1 page reads or a deployed smoke run.
- **production — operator only** (refused unattended): `D=<downstream clone>/infra/envs/nuorten-2027/supabase`, then
  `bash "$S" --part production --downstream-root "$D" --probe-checkout ~/openvaa-probe --record
  ~/210-session-record.txt`. Needs the production `PG*` (session pooler, `postgres.<ref>`, port 5432),
  `SUPABASE_ACCESS_TOKEN`, an `sb_publishable_` key, an AWS session reaching the deployment's account, and an upstream
  worktree at the commit the downstream deploy took. It asks no question.
- A probe function or migration finding may be version skew (Pitfall 6); check `PROBE_UPSTREAM_COMMIT` first.
- `CHECK1_STATUS=500` with `CHECK1_RESULT=configuration` means the production function secret is unset: a finding.
- `LAUNCH_CONTESTANT_APP=true source=default` is the bootstrapped state; the runbook's hand step closes it (210-Q4).
- Step 3's Logs Insights field name (`attributes.app`, 210-04's note) is still unconfirmed; step 10 uses
  `@message like`, which assumes no field name.
- OPS-04 is not marked complete here: 210-07 closes it.

## Self-Check: PASSED

- Files: `evidence/210-session.sh`, `evidence/210-session-selftest.sh`, `evidence/210-session-guide.md`: all FOUND.
- Commits `e9476f55b`, `ba1af9fd6`, `e80adbe1f`: all FOUND as ancestors of HEAD; none deletes a file.
- `git rev-list --count 45aeb6ee2..e80adbe1f` = 3, the `commits:` above.
- Nothing under phase 207 or `~/207-session-1-*` changed; the `apps/docs` changes and `state.json` were never staged
  (`git diff --cached --name-only` checked empty before each commit).
