---
phase: 207-portrait-caching-and-election-scale-load
plan: 10
subsystem: load-test-and-hosted-auth-settings
tags: [load-06, gap-closure, supabase-auth, rate-limits, terraform, k6]
status: complete
requires: ["207-09"]
provides:
  - "evidence/207-10-auth-key.md: the password sign-in is limited by rate_limit_token_refresh (source v2.199.0, docs, session-1 match)"
  - "staging tfvars: auth_rate_limits = { rate_limit_token_refresh = 600 }, for session 2 to apply"
  - "module test auth_rate_limit_override_is_sent (17 passed)"
  - "figure.mjs: signin_attempts= and signin_refused= on every candidate step line, from k6"
  - "candidate-load-check.sh: k6 container named openvaa-k6-candidate-<pid>; self-test green under a symlinked TMPDIR"
  - "operator decisions 207-10-A to 207-10-C"
affects: ["207-11 (step 2's budget from rate_limit_token_refresh; the monitor's container match)", "207-12 (session 2 applies the tfvars value)", "207-14 (docs, example root, pre-launch todo)"]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-10-auth-key.md
  modified:
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
    - infra/envs/staging/supabase/terraform.tfvars
    - infra/modules/supabase/tests/settings.tftest.hcl
    - infra/scripts/load-check/figure.mjs
    - infra/scripts/load-check/candidate-load-check.sh
    - infra/scripts/load-check.test.ts
    - infra/scripts/load-check/README.md
tech-stack:
  added: []
  patterns:
    - "hosted Auth limits change only through a root's tracked tfvars, never the module default"
    - "k6's own Rate passes/fails are the count of record; log lines are a lower bound"
decisions:
  - "The hosted key limiting POST /auth/v1/token?grant_type=password is rate_limit_token_refresh (150/5 min, burst 30), not rate_limit_otp: auth v2.199.0 source, the platform docs and session 1 agree"
  - "Staging sets rate_limit_token_refresh = 600 per 5 min from 5x(50x2+17)=585 rounded up (207-10-A)"
  - "The module default stays 150; only the staging root overrides it (207-10-B)"
  - "rate_limit_verify is not raised in this round (207-10-C)"
metrics:
  started: 2026-12-09T12:05Z
  completed: 2026-12-09T12:35Z
  duration: about 30 min
actuals:
  tokens: 7500
  tasks: 2
  commits: 3
plan_head_before: 500f8c26b19a512e7b8c65f344291fbd8030639c
plan_head_after: 574be3934e5212e4b663c6e3dcc6ce7043eaf026
---

# Phase 207 Plan 10: The governing Auth key, staging's value, and k6 as the refusal count of record Summary

**The password sign-in is limited by Supabase Auth's token limiter, `rate_limit_token_refresh`.** The limit is 150 per
5 minutes per IP address, with bursts of 30. The research's assumption A1, `rate_limit_otp`, was wrong. Three sources
agree on this:

- the auth service's source at `v2.199.0` (commit `0725a1d90cd9fbbb2a26f3baf18afd400a436f66`);
- the platform's rate-limit table;
- session 1's measurement.

**What this plan sets and changes:**

- **Staging's value.** The tracked tfvars now set the limit to 600, from a written formula. A new module test proves the
  value reaches the auth payload as a bare number.
- **Refusal counts.** Every candidate step line now carries k6's own sign-in attempts and refusals.
- **The k6 container.** It has a name a monitor can match.
- **The self-test.** The wrapper's self-test passes under macOS's symlinked `TMPDIR`.

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Tracer: the governing key from source to the staging tfvars to the module's payload | `b5a706e9e` | `evidence/207-10-auth-key.md`, `infra/envs/staging/supabase/terraform.tfvars`, `infra/modules/supabase/tests/settings.tftest.hcl`, `207-OPERATOR-DECISIONS.md` |
| 2 (RED) | k6 refusals, the named container, the self-test under TMPDIR: failing tests | `21d44f9c7` | `infra/scripts/load-check.test.ts` |
| 2 (GREEN) | The same, implemented, with the README | `574be3934` | `infra/scripts/load-check/figure.mjs`, `infra/scripts/load-check/candidate-load-check.sh`, `infra/scripts/load-check/README.md` |

## Task 1: the key, the value, the module test

**The key.** These excerpts from `github.com/supabase/auth` at `v2.199.0` are quoted in `evidence/207-10-auth-key.md`:

- **`token.go`.** `limiter := a.limiterOpts.Token` is kept for `password`, `refresh_token`, `id_token` and `pkce`. Only
  `web3` switches to `limiterOpts.Web3`. Then `a.performRateLimiting(limiter, r)` runs.
- **`apilimiter.go`.** The limiter is built as
  `o.Token = tollbooth.NewLimiter(gc.RateLimitTokenRefresh/(60*5), …).SetBurst(30)`. `Token` maps to
  `GOTRUE_RATE_LIMIT_TOKEN_REFRESH`. `GOTRUE_RATE_LIMIT_OTP` covers only `MagicLink`, `Otp`, `Recover`, `Resend`,
  `Signups` and `User`.
- **`api.go`.** `/token` is commented "rate limiting applied in handler". `/verify` sits under
  `api.limitHandler(api.limiterOpts.Verify)`.

The docs row for `/auth/v1/token` reads: "Defaults to 150 requests per 5 minutes, with bursts up to 30 requests. This
covers password, refresh token, ID token, and PKCE grants."

**The session-1 match.**

- Steps 2 and 3 ran at 10 and 25 sign-ins a minute with no refusal. `rate_limit_otp=30` would allow only 6 a minute.
- Steps 4 and 5 held 29.8 and 26.6 a minute, against the token limiter's 30.

**The value.** The formula is `5 × (50 × 2 + 17) = 585` per 5 minutes, rounded up to 600:

- 50 sign-ins a minute at the peak;
- one refresh after each claimed invitation;
- about 17 refreshes a minute from the first hour's 1,000 sessions (`jwt_exp` 3600).

The load test's top step (75 a minute, one password grant each, since load accounts claim nothing) stays under 120 a
minute.

**The staging root.** `auth_rate_limits = { rate_limit_token_refresh = 600 }` sits between `smtp` and
`public_project_id`, with a comment in the file's style. It is the only uncommented `rate_limit_` line. The module's
`variables.tf` and `settings.tf` are untouched.

**The module test.** The new run is `auth_rate_limit_override_is_sent` (plan). It asserts, type-strict:

- `rate_limit_token_refresh == 600`;
- `rate_limit_otp == 30` and `rate_limit_verify == 30`.

`terraform test` printed `Success! 17 passed, 0 failed.` (16 before). `terraform fmt -check -recursive -diff infra`
exits 0. The `/usr/local/bin` terraform is the x86_64 1.17.2. With the mocked Supabase provider it ran cleanly under
Rosetta.

**Tracer gate.** The full `<verify>` chain was re-run after the commit's files were in place, and it printed
`TASK1_VERIFY_OK`. Expansion continued.

## Task 2: k6 refusals, the named container, TMPDIR

- **`figure.mjs`.** `computeCandidateFigure` reads `passes` and `fails` of `signin_success{step:<i>}` through
  `valueOf`, reading an absent value as 0. `candidateFigureLines` writes `signin_attempts=<passes+fails>
  signin_refused=<fails>` right after `signin_success=`. The TSDoc states that these are the count of record and do not
  enter the thresholds. `met=` and the threshold logic are unchanged.
- **`candidate-load-check.sh`.**
  - `docker run --rm -i --name "openvaa-k6-candidate-$$"`.
  - The header documents the new step-line fields and the container name.
  - The self-test sets `ST="$(cd "$ST" && pwd -P)"` right after `mktemp -d`. This was the HEAD failure:
    `accounts-mounted-read-only` compared `/var/folders/...` with the canonical `/private/var/folders/...` the wrapper
    mounts.
  - The new case is `k6-container-named`, an awk check that `--name` is followed by `^openvaa-k6-candidate-[0-9]+$`.
- **README.**
  - The step-line block shows the new fields.
  - The paragraph that began "A refused sign-in answers 400" now makes k6's `signin_refused` the count of record. It
    calls the `Contestant sign-in failed:` lines a lower bound: the awslogs driver is non-blocking, and Logs Insights
    indexes with a delay.
  - The paragraph that began "The first step, 5 a minute" now names `rate_limit_token_refresh`. It says that 150 per 5
    min with bursts of 30 is 30 a minute, points to the deployment guide's hosted-settings page, and says that staging
    sets 600.
  - The staging-run description names the k6 container.

## TDD Gate Compliance

| Gate | Commit | Evidence |
|---|---|---|
| RED | `21d44f9c7` `test(207-10): …` | `load-check.test.ts`: 4 failed, 61 passed. The three candidate figure tests failed on the new fields. The wrapper self-test test failed on `accounts-mounted-read-only` under the default TMPDIR, and the new `k6-container-named` case was not yet present. |
| GREEN | `574be3934` `feat(207-10): …` | `load-check.test.ts`: 65/65. `yarn test:unit:infra`: 28 files, 967/967 (966 + the new figure test). |
| REFACTOR | none | Not needed. |

## Checks

| Check | Result |
|---|---|
| `terraform -chdir=infra/modules/supabase test` | `Success! 17 passed, 0 failed.` |
| `terraform fmt -check -recursive -diff infra` | exit 0 |
| Task 1 `<verify>` chain | `TASK1_VERIFY_OK` |
| `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` | 65 passed |
| `candidate-load-check.sh --self-test`, default `TMPDIR=/var/folders/…/T/` | exit 0, `self_test summary cases=35 failed=0`, `k6-container-named PASS`, `accounts-mounted-read-only PASS` |
| the same with `env -u TMPDIR` | exit 0, `cases=35 failed=0` |
| `yarn test:unit:infra` | 28 files, 967 passed, 0 failed (HEAD had 1 failed) |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| `yarn prettier --check` on the README, `figure.mjs` and the test | clean |
| acceptance greps | `signin_refused=` in `figure.mjs` 2, in the test 5; `openvaa-k6-candidate-` in the wrapper 3; README: `rate_limit_token_refresh` 1, `signin_refused` 3, `likely hosted sign-in budget` 0; `settings.tftest.hcl` runs 15 |
| `git status --porcelain -- apps/frontend apps/supabase packages tests infra` after the last commit | empty. The `apps/docs` residue is unstaged and unchanged. |

**E2E.** No run, by the plan. No Playwright project imports or drives `infra/scripts/load-check/`, `infra/modules/`,
`infra/envs/` or the docs site. Project deltas are +0 against `206-full` (1018) and against `209-full-2` (973). Titles
are unchanged, and no served change was made.

## Deviations from Plan

None that changed scope. Two small points:

- **An extra figure test.** Beside the updated exact lines, the RED commit adds one figure test whose `passes`/`fails`
  (149/102) are not derived from the rate. It proves that the fields come from k6's counts and not from the rate. The
  infra suite therefore has 967 tests, not 966.
- **The docs reference.** "As `deployment/hosted-settings` describes" is written as the page's repository path
  (`apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md`). Plan 207-14 updates that
  page's content.

## Operator decisions added

- **207-10-A.** Staging's token limit is 600 per 5 minutes. The alternatives were 250, 450 and 750.
- **207-10-B.** The module default stays 150, and only the staging root overrides it.
- **207-10-C.** `rate_limit_verify` is not raised in this round. That leaves threat T-207-32 transferred to 207-14 /
  phase 210.

Each entry has Decided, Alternatives, Why and To reverse.

## Threat model

- **T-207-31 (mitigate).** The value is sized to the peak with the headroom stated, the burst stays 30, and only
  staging is overridden.
- **T-207-32 (transfer).** Recorded in 207-10-C, for 207-14 to route.
- **T-207-33 (mitigate).** k6's `signin_refused` is the count of record, and the README calls the log count a lower
  bound.
- **T-207-SC.** No package was installed.
- **No new surface.** No new network endpoint, auth path or schema change was introduced. The only new hosted surface
  is the one already in the register (T-207-31).

## Known Stubs

None.

## Notes for later plans

- **207-11.**
  - Step 2's `AUTH_BUDGET_PER_MINUTE` should come from `AUTH_RATE_LIMIT_TOKEN_REFRESH / 5`, not the OTP limit.
  - The step-7 monitor in `evidence/207-session-1.sh` can now match `openvaa-k6-candidate-` in `docker stats`.
  - The `^step` lines it copies now carry `signin_attempts=` and `signin_refused=` between `signin_success=` and
    `error_rate=`. Any parser that splits positionally must follow.
- **207-12 (session 2).** Apply `infra/envs/staging/supabase` with plan, gate, apply and read back
  `GET /v1/projects/{ref}/config/auth` for `rate_limit_token_refresh=600`. Use the native arm64 terraform for the AWS
  root. The Supabase module's mocked test ran fine on the x86_64 binary.
- **207-14.** The docs and the example root still name the wrong key. A1's text in the hosted-settings page, the example
  root and phase 210's pre-launch todo follow there, along with the verify-limit residual (207-10-C).
- **Evidence.** The evidence file quotes source fetched into the scratchpad only. Nothing of the auth repository is in
  the tree.

## Self-Check: PASSED

- **Files.** These exist:
  - `evidence/207-10-auth-key.md`, with all eleven record lines as whole lines;
  - `infra/envs/staging/supabase/terraform.tfvars`, with `rate_limit_token_refresh = 600`;
  - `infra/modules/supabase/tests/settings.tftest.hcl`, with `auth_rate_limit_override_is_sent`;
  - `figure.mjs`, the wrapper, the test and the README, carrying their markers.
- **Commits.** `b5a706e9e`, `21d44f9c7` and `574be3934` are ancestors of HEAD. RED precedes GREEN.
- **Counts.** `commits: 3` is measured as `git rev-list --count 500f8c26b..574be3934`.
