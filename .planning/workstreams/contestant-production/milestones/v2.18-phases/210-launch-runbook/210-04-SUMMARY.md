---
phase: 210-launch-runbook
plan: 04
subsystem: infra
tags: [operator-session, sitting-script, staging, rollback, maintenance-page, client-errors, self-test]
status: complete

requires:
  - phase: 210-01
    provides: "infra/scripts/contestant-access.sql, the settings command steps 0 and 1 and the trap call"
  - phase: 210-02
    provides: "posthog-read.sh --mode exception-count, the PostHog read of step 3"
  - phase: 207
    provides: "207-session-1.sh, whose helper block is copied (210-P2), and the 189.1.2 self-test library"
provides:
  - "evidence/210-session.sh: the sitting's core (part dispatch, appended record, --from within a part, secrets file, gates, exit trap) and the rehearsal part, steps 0 to 3 on staging"
  - "evidence/210-session-selftest.sh: 22 named cases against stubs, all passing (203 checks)"
  - "evidence/210-04-local-checks.md: check 2 (local 401, rests on its unit test), check 3 (superseded, unit test), A4 (title not in the server-rendered HTML; the embedded settings are)"
affects: [210-05, 210-06, 210-07]

actuals:
  tokens: 22400
  tasks: 3
  commits: 3
plan_head_before: ff5d007095c6cc2ade47598a1854a33aceeefbbb
plan_head_after: 4aa0d8261f4ae76cc1a6ea35784fb72baeb20521
requirements-addressed: [OPS-04]
requirements-completed: []

tech-stack:
  added: []
  patterns:
    - "one sitting script with parts: part_steps() is the one case naming each part's steps, the run loop calls <part>_step<N>, and the exit trap is exit_trap_<part>"
    - "the trap reads its state from the record's line order (last MAINTENANCE_ON after last MAINTENANCE_OFF=yes; ROLLBACK_APPLY_STARTED after the last RESTORE_DONE=yes), so a resumed run sees what an earlier run left"
    - "a served setting read over HTTPS from the page's embedded data-sveltekit-fetched settings, not from the server-rendered title"

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-04-local-checks.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh
  modified:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-OPERATOR-DECISIONS.md

key-decisions:
  - "210-P2: the sitting copies 207-session-1.sh's helpers, with a header line naming their origin; nothing under phase 207 was changed"
  - "210-P3: the exit trap switches maintenance off and restores the running digest through the step's own two-change plan gate; after a failed apply or a differing restore plan it applies nothing and records RESTORE_PENDING=yes (exit 3)"
  - "210-Q6: the rollback target is --rollback-to's image or the newest registry image whose digest differs from the running one; both tags and digests recorded, digest form and P != R gated"
  - "Step 1 reads underMaintenance from the served page's embedded settings: the server-rendered title carries no maintenance suffix (A4_TITLE_IN_SSR=no)"
  - "210-04-A: check 2 rests on serverCredential.test.ts; the local edge runtime carries the secret and answered 401 refused"

patterns-established:
  - "A later part adds an arm to part_steps, <part>_step<N> functions, an exit_trap_<part> and its recall, its secret names to required_secrets, and its cases to CASES in the self-test"

duration: 17min
completed: 2026-12-08
---

# Phase 210 Plan 04: the sitting's core and staging rehearsal Summary

**`evidence/210-session.sh --part rehearsal` rehearses the runbook's incident steps on staging in four numbered steps (preconditions; the maintenance page on and off, read from the served page's embedded settings; a rollback by digest and its restore under the two-change plan gate with a request loop beside each apply; one client error followed into CloudWatch and PostHog), with an exit trap that puts staging back or records `RESTORE_PENDING=yes`, an unattended mode from a parsed secrets file, and a stubbed self-test of 22 cases that passes; the local checks settle check 3 and A4 and leave check 2 on its unit test.**

## Performance

- **Started:** 2026-12-08T22:39:42Z
- **Completed:** 2026-12-08T22:57Z (host clock)
- **Tasks:** 3 of 3
- **Files:** 3 created, 1 modified

## Accomplishments

- **Task 1, local checks** (`evidence/210-04-local-checks.md`):
  - Check 2: `CHECK2_STATUS=401`, `CHECK2_RESULT=refused`, `CHECK2_LOG_NAMES_VARIABLE=0`. The local edge runtime carries
    a value of `IDENTITY_CALLBACK_SERVER_SECRET`, so the plan's fallback applies: check 2 rests on
    `serverCredential.test.ts` (`CHECK2_UNIT=pass`, 18/18, "throws ERR_ENV_UNCONFIGURED naming the variable when the
    secret is unset|empty") and the function's step 0 and catch arm. Operator decision 210-04-A.
  - Check 3: superseded by the start-up rule (`init` in `hooks.server.ts` throws on a non-empty `missingRequiredEnv`);
    `CHECK3_UNIT=pass` (32/32), pinned by "reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up
    and the secret is %s".
  - A4: `A4_TITLE_IN_SSR=no`, `A4_TITLE_AFTER_OFF=absent`, `A4_SETTINGS_IN_SSR=yes`. With `underMaintenance=true` on the
    local default project, the server-rendered `/en` (redirected to `/`) and `/en/contestant/login` both carry the title
    `Election Compass` without the suffix, but embed the fetched settings with `\"underMaintenance\": true`; after the
    switch off, `false`.
  - The local flag was put back: the trap and the step set `underMaintenance=false`, and the `access` member the set had
    created was removed, so the default project's row is again the seeded one. Final read:
    `under_maintenance=false source=default` (`LOCAL_UNDER_MAINTENANCE_AFTER=false source=default`), quoted in the evidence.
- **Task 2, the script** (`evidence/210-session.sh`, 1104 lines, bash 3.2):
  - Core: `--part` (one `case` in `part_steps`, an unknown name exits 2 before any call), `--record` (required, refused
    inside the working tree, appended to, each run opening with `part=<name> started=<UTC>`), `--from` (a step of the
    part, else exit 2), `--secrets-file`/`--secrets-check` (mode 600/400, outside the tree or ignored, parsed and never
    sourced, allowed names only, `SECRETS_MISSING=<names>` exit 2), `--rollback-to`, `--posthog-project` (347462),
    `--client-error-wait` (600). Every step writes `stepN_date=<UTC>`; gates are `GATE_FAIL step=<n> reason=<…>` with exit 3.
  - Step 0 reads only: tools, the AWS account, terraform version, no `deploy.yml` run active, `terraform init` and the
    three outputs read one by one with `-raw` (so the sensitive `origin_verify_header_value` is never fetched), the
    repository from `registry_url`, staging's ref and project id, the database's ref from `PGUSER`/`PGHOST` equal to
    staging's, `select 1`, the settings command's read under `default_transaction_read_only=on` (`STAGING_*`,
    `OPEN_FOR_VOTERS`; a page already under maintenance stops here), `SERVED_BUILD_START`.
  - Step 1 switches maintenance on, polls `/en` and the sign-in page (redirects followed) for the embedded
    `underMaintenance` value, gates `true` on an open project or not-`true` on the sign-in page of a closed one
    (`MAINTENANCE_ANON_CLOSED_PROJECT=not-shown`), switches off, and gates neither page still carrying `true`;
    `/api/health` 200 before, during and after.
  - Step 2: the running digest R and its tag, P per 210-Q6, the two-change plan gate, apply with `request-loop.sh`
    beside it (`LOOP_ROLLBACK`), stable, P's tag served twice (`ROLLBACK_APPLIED=yes`, `ROLLBACK_BUILD_SERVED`,
    `ROLLBACK_SECONDS`); then `restore_digest`: no run active, the same gate, apply with the loop (`LOOP_RESTORE`),
    `RESTORE_BUILD_SERVED`, a clean `-detailed-exitcode` plan (`RESTORE_PLAN=No changes`), `RESTORE_DONE=yes`.
  - Step 3: `PROBE=probe-210-<12 letters>`, the research body posted with `Origin` and no `Sec-GPC` (403 retried once
    with `Sec-Fetch-Site: same-origin`, the passing header recorded), the Logs Insights count grouped by
    `attributes.app` polled every 30 s for 5 minutes (gated on at least 1), then `posthog-read.sh --mode exception-count`
    polled every 60 s up to `--client-error-wait`, recorded and not gated, `not-read reason=no-key` without a key.
  - The trap follows 210-P3 exactly, and step 2 refuses to read R again while the record shows an unrestored rollback.
- **Task 3, the self-test** (`evidence/210-session-selftest.sh`): 22 cases as named functions in `CASES`, all PASS,
  203 checks, `selftest_exit=0`. Covered: the unattended rehearsal end to end; the closed project; a third plan change
  (exit 3, no apply); the trap's maintenance switch after a gate between the writes; the trap's gated digest restore
  after a gate after the rollback apply; `RESTORE_PENDING=yes` after a differing restore plan, a failed rollback apply
  and a failed restore apply (no further apply in each); an open rollback in the record; 403 then 204; the client
  error missing from the log; PostHog without a key; `--from 2`; a step outside the part; an unknown part; a record
  inside the repository; an attended declined write; a secrets file of mode 644, one inside the tree not ignored, and
  command substitutions not executed (marker absent); `--secrets-check` naming the missing names; a deploy run active;
  no fixture secret in any stream or record.

## Task Commits

1. **Task 1: local checks** - `69a0810f9` (docs)
2. **Task 2: the script's core and rehearsal part** - `b2072d880` (docs)
3. **Task 3: the stubbed self-test** - `4aa0d8261` (test)

## Checks and their results

| Check | Command (as run) | Result |
|---|---|---|
| Task 1 lines | `grep -E "^CHECK2_STATUS=\|^CHECK2_UNIT=\|^CHECK3_UNIT=\|^A4_TITLE_IN_SSR=" <evidence>` | all present, `lines_exit=0` |
| Task 1 secrets | `grep -cE "sb_secret_\|sb_publishable_[A-Za-z0-9]{6}\|PGPASSWORD=.+" <evidence>` | `0` |
| Task 1 flag back | `PUBLIC_PROJECT_ID=0…01 psql -X -f infra/scripts/contestant-access.sql` | `under_maintenance=false source=default`, exit 0 |
| Task 2 syntax | `bash -n 210-session.sh` | `syntax_exit=0` |
| Task 2 record inside | `bash 210-session.sh --part rehearsal --record "$PWD/210-inside.rec"` | `inside_exit=2 inside_record=0` |
| Task 2 unknown part | `bash 210-session.sh --part nosuch --record "$(mktemp -d)/rec"` | `unknown_part_exit=2` |
| Task 2 names | the six names of the plan's loop | `RESTORE_PENDING=5`, others `2` each |
| Task 2 header | `grep -cE "^#   ?([0-9]\|1[0-2]) "` | `4` |
| Task 2 piped status | `grep -cE '\| *(tee\|grep\|awk\|sed).*\$\?'` | `0` |
| Task 3 | `bash 210-session-selftest.sh` | `ALL 22 SCENARIOS PASSED (203 checks)`, `selftest_exit=0` |
| Task 3 greps | `RESTORE_PENDING` / `st_assert_no_secret` counts | `9` / `3` |
| Comment hygiene | `yarn assert:comment-hygiene` | 0 violations, `hygiene_exit=0` |

The unit tests of Task 1: `yarn workspace @openvaa/supabase vitest run supabase/functions/identity-callback/serverCredential.test.ts`
(`c2unit_exit=0`, 18 passed) and, from `apps/frontend`, `npx vitest run src/lib/server/startup/requiredEnv.test.ts`
(`c3unit_exit=0`, 32 passed). No E2E run: no served change (the files are under `.planning/`). No hosted system was
called: the script was run only against stubs and by its two refusal checks.

## Decisions Made

- 210-P2, 210-P3, 210-Q6 as recorded in the frontmatter, implemented as planned.
- Step 1's method follows Task 1's A4 finding, as the plan directs: the served page's embedded settings, not its title.
  The record keys are `MAINTENANCE_SERVED_EN`, `MAINTENANCE_SERVED_SIGNIN` and their `_AFTER` forms (values `true`,
  `false`, `absent`, `unreadable`, `mixed`), with `MAINTENANCE_ANON_CLOSED_PROJECT=not-shown` as planned.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The local dev server had no Supabase URL or publishable key**
- **Found during:** Task 1 (b)
- **Issue:** `yarn workspace @openvaa/frontend dev` answered `/api/health` with 500, naming `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then the Supabase URL, as unset.
- **Fix:** the observation gave the dev server the local stack's own public values (`PUBLISHABLE_KEY`, `API_URL` of `yarn supabase status -o env`, captured without printing) in its environment. No `.env` was read.
- **Files modified:** none committed (the observation script lives in the scratch directory)

**2. [Rule 1 - Bug] `/en` redirects; the plan's `curl -sS http://localhost:5173/en` reads a 307**
- **Found during:** Task 1 (b)
- **Fix:** the observation and the script's page reads follow redirects (`-L --max-redirs 5`); the self-test asserts it.
- **Commit:** `69a0810f9`, `b2072d880`

**3. [Rule 1 - Bug] The maintenance title is not in the server-rendered HTML**
- **Found during:** Task 1 (b)
- **Issue:** A4 is false: the title the server renders carries no suffix. A title gate would have stopped the rehearsal at step 1 on staging.
- **Fix:** per the plan's own branch, step 1 reads the embedded settings' `underMaintenance` instead, and its header says so.
- **Commit:** `b2072d880`

**4. [Rule 1 - Bug] A race between the request loop's start and its stop file**
- **Found during:** Task 3 (the first self-test run)
- **Issue:** `request-loop.sh` refuses a stop file that exists at its start; with a fast apply the stop file could be made before the loop started, so `LOOP_ROLLBACK` was empty.
- **Fix:** `loop_stop` waits (at most 10 s) until the loop has emptied its output file before making the stop file; `loop_start` stops a loop still running. The stub empties its output file as the real script does.
- **Commit:** `b2072d880`, `4aa0d8261`

**5. [Rule 2 - Missing critical] Terraform outputs read one by one**
- **Found during:** Task 2
- **Issue:** 207's `terraform output -json` puts every output, the sensitive `origin_verify_header_value` included, into a scratch file.
- **Fix:** `terraform output -raw` for the three names the rehearsal needs; the self-test asserts `output -json` is never called.
- **Commit:** `b2072d880`

**6. Scope additions within the plan's intent (no rule needed):** step 0 stops when staging is already under maintenance (the trap would otherwise change the starting state); step 2 refuses to read R again while the record shows an unrestored rollback; a CloudWatch count of 0 after 5 minutes stops step 3; extra self-test cases (failed restore apply, open rollback, client error missing from the log, PostHog without a key, attended declined write, deploy run active).

## Operator decisions

- **210-04-A** (appended to `210-OPERATOR-DECISIONS.md`): check 2 is not observed locally (the local runtime holds the secret and answered `401 refused`) and rests on `serverCredential.test.ts`. To reverse: serve `identity-callback` once without the secret, or make check 2 on the production project before voter launch, and add the observation.

## Deferred Issues

None new. The red gates of `deferred-items.md` are unchanged; no gate they name was run by this plan.

## Known Stubs

None. The script's stubs live in its self-test only.

## Notes for later plans

- **210-05 (staging-auth and production parts):** add an arm to `part_steps` (the rehearsal holds steps 0 to 3; give the new parts their own numbers), `<part>_step<N>` functions, an `exit_trap_<part>` (return 0 when nothing is left), the part's resume values to the recall block at the end of the script (`case $PART`), and its names to `required_secrets`/`SECRET_NAMES`. Under `--secrets-file` the production part must gate on `UNATTENDED` (Pitfall 10). Add the cases to `CASES` in the self-test; the stubs and `rec_prepared` are reusable. The core already prints `part=<name> started=` and `part=<name> done=`.
- **210-05 guide / 210-06 sitting:** a fresh `--from 0` run appends to an existing record (no "record exists" refusal, unlike 207); use one record file for the whole sitting. Step 1's evidence keys are `MAINTENANCE_SERVED_*`, not titles. `OPEN_FOR_VOTERS` decides which expectation step 1 uses; a staging project open to voters exercises the open case only (Pitfall 2).
- **210-06:** step 3's Logs Insights query is `filter msg = "Client error" and attributes.clientBuild = "<probe>" | stats count() as n by attributes.app`; its first live answer is the first check of the grouped field name. If PostHog stays at 0, check the project's SQL editor before concluding (210-02's note).
- **The local stack:** a plain `yarn workspace @openvaa/frontend dev` in this checkout lacks `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the root `.env` was not read). If 210-07's full E2E run fails the same way, that is the cause to look at first.
- OPS-04 is not marked complete here: 210-07 closes it.

## Self-Check: PASSED

- Files: `evidence/210-04-local-checks.md`, `evidence/210-session.sh`, `evidence/210-session-selftest.sh`: all FOUND.
- Commits `69a0810f9`, `b2072d880`, `4aa0d8261`: all FOUND as ancestors of HEAD; none deletes a file.
- `git rev-list --count ff5d00709..4aa0d8261` = 3, the `commits:` above.
- No dev server left on port 5173; no `210-inside.rec` in the working tree; the local default project reads `under_maintenance=false source=default`; nothing under phase 207 changed; the `apps/docs` changes and `state.json` were never staged (`git diff --cached --name-only` checked before each commit).
