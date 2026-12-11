---
phase: 210-launch-runbook
reviewed: 2026-12-11T11:48:59Z
depth: standard
files_reviewed: 23
files_reviewed_list:
  - .claude/skills/database/rls-policy-map.md
  - .github/workflows/main.yaml
  - .prettierignore
  - apps/docs/src/lib/navigation.config.ts
  - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
  - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
  - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
  - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
  - apps/docs/src/routes/(content)/publishers-guide/after-publishing-the-vaa/user-support/+page.md
  - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
  - apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.svelte
  - apps/frontend/src/lib/contestant/components/termsOfUse/TrackingOptOut.svelte
  - apps/frontend/src/routes/contestant/login/+page.svelte
  - infra/README.md
  - infra/scripts/check-contestant-access.sh
  - infra/scripts/contestant-access.sql
  - infra/scripts/posthog-read.sh
  - infra/scripts/posthog-read.test.ts
  - scripts/tests/ciStackPortsGate.test.ts
  - scripts/tests/deploymentChecksWiring.test.ts
  - tests/tests/fixtures/contestant/authConfirmPage.fixture.ts
  - tests/tests/utils/mailedLink.test.ts
  - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh
findings:
  critical: 0
  warning: 6
  info: 10
  total: 16
  necessity: 0
status: issues_found
---

# Phase 210: Code Review Report

**Reviewed:** 2026-12-11T11:48:59Z
**Depth:** standard
**Files Reviewed:** 23 (22 source files, plus the operator tooling `evidence/210-session.sh`, production part in focus)
**Status:** issues_found

## Summary

The review covered every non-planning file that a `(210` commit touches. That is 33 commits in `c6e1ddf6c..HEAD`; the interleaved phase 207 commits were left out. The working tree holds uncommitted edits to `navigation.config.ts`, and those were ignored: only the committed 210 hunk was read.

The areas were:

- the settings command `contestant-access.sql` and its isolated-instance check;
- the CI wiring and the two gate tests;
- `posthog-read.sh exception-count`;
- the launch runbook and the six pages that link to it;
- the two terms-of-use label changes and the Bank ID button variant;
- the confirm-page hydration wait;
- the production part of the sitting script.

Each command in the runbook was checked against the script it names. These all match the code:

- the `probe-hosted.mjs --root` flag;
- the `x-identity-callback-secret` header and the `refused` and `configuration` results;
- `access_caller_max=`;
- the `running-image-digest.sh` flags and its output line;
- the `cluster_name`, `service_name` and `log_group_name` outputs and the `image_digest` variable;
- the `customization` column;
- the frontend's reading of `access.contestantApp`, which shows the maintenance page.

Every cross-page anchor exists.

**`contestant-access.sql`** is sound SQL:

- Every value travels as a bound parameter. psql's `:var` interpolation in `\bind` keeps each value as one argument, and an empty value as an empty argument.
- The vocabulary is a closed allow-list.
- The write runs under `FOR UPDATE`.
- The read-back compares every level of the path against the old row.
- A refusal raises inside the transaction, so nothing is committed.

Nothing in it can be injected. Its one behavioural gap is WR-01.

**The production part of `210-session.sh`** cannot write through the scripts it runs:

- Every psql call goes through `ro_psql`, or through the `PROBE_PSQL` wrapper for the probe.
- Each session's first command is `set default_transaction_read_only = on`, and the global `PGOPTIONS` covers direct connections.
- `CONTESTANT_ACCESS_SET` is removed with `env -u`, so `contestant-access.sql` takes its read form (`BEGIN READ ONLY`). Even a set form would hit a read-only `BEGIN`.
- `check-deployment-settings.sql`, `check-seed.sql` and the inline `carry.sql` hold no write and no `READ WRITE`.

The record confirms the gate worked: the 08:22 run stopped at `PG_READ_ONLY=off` after a bare `select 1`. No secret value reaches the record, the terminal or an argument list:

- The access token reaches curl as a header on standard input.
- The password, the token and the publishable key go to child processes through the environment only.
- `ask_secret` turns echo off.
- `emit` redacts the ref and the project id.
- A grep of `210-session-record.txt` for token, key, JWT, password and pooler-user shapes found nothing.

The script's weak points:

- The production connection is not TLS-verified (WR-02).
- The read-only setting is a session default, not a boundary (IN-02).

**The two UI changes meet WCAG 2.1 AA.**

- `self-stretch` only widens the `<label>`. The input stays inside it, so the accessible name and the keyboard behaviour are unchanged. `app.css` already removes daisyUI's 60 % label mute and its `nowrap`.
- The Bank ID button is now a ghost button with primary-coloured text on the drawer's `base-300`. That measures 6.7:1 in the light theme and 4.65:1 in the dark theme, both above 4.5:1. The disabled state is exempt.

**The confirm-page fixture change is correct.** `waitForNavigationFocusReset` polls through `page.evaluate`, and the unit test's fake page answers that call.

An operational observation, outside the code: the production record shows `LAUNCH_CONTESTANT_APP=true source=stored`. The runbook's first pre-launch step, closing the app, had not yet been made on production.

The `.agents/code-review-checklist.md` items that fail are in WR-06 (tests on comment wording and an exact count) and IN-08 (a phase number in a comment).

## Warnings

### WR-01: `candidateRegistrationModes` silently makes `candidate` a served entity type when the row does not serve it

**File:** `infra/scripts/contestant-access.sql:7`, `:85`, `:147-160`
**Issue:** The candidate path is written by building each missing member on the way: `contestantApp`, then `servedEntityTypes`, then `candidate`. The type is served exactly when `servedEntityTypes` holds the key (`106-app-settings.sql:25`). So on a project that serves only organizations (`{"organization": {...}}`, which the read prints as `candidate_registration_modes=unserved`), any set of this key adds a `candidate` entry. That includes `candidateRegistrationModes=`, which an operator would type to mean "no registration". The Contestant App then serves a new entity type.

Nothing stops this:

- The read-back compares only the members beside each key, so it passes.
- The readers accept the new row, so they pass too.
- The header says only that "the other served entity types are kept".

**Fix:** Refuse the set when the row stores a `servedEntityTypes` object without a `candidate` key. The absent or null case is the shipped default, which serves `candidate`, so it may still be built.

```sql
-- in the vocabulary / pre-write checks, for the candidate path only
EXISTS (SELECT 1 FROM public.app_settings
        WHERE project_id = $1::uuid
          AND jsonb_typeof(settings #> '{contestantApp,servedEntityTypes}') = 'object'
          AND settings #> '{contestantApp,servedEntityTypes,candidate}' IS NULL) AS candidate_unserved
-- \if :candidate_unserved  RAISE 'contestant-access: the project does not serve candidates; ...'
```

At the least, state the behaviour in the header and in the runbook's key table.

### WR-02: The production part connects as `postgres` without verifying the server's certificate

**File:** `.planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh:1549-1596` (compare `:540-545`)
**Issue:** `derive_secrets` (the unattended staging path) exports `PGSSLMODE=verify-full PGSSLROOTCERT=$PG_ROOT_CA` whenever it builds a connection. `production_prompt_env` builds the production connection in other ways: it takes the pooler host from the Management API, sets `PGUSER=postgres.<ref>`, `PGPORT` and `PGDATABASE`, and asks for the password at the terminal. It never sets `PGSSLMODE`. libpq then uses `sslmode=prefer`, so:

- the server is not authenticated;
- an attacker on the path can refuse SSL and get a plaintext session;
- the attacker can relay SCRAM (there is no channel binding) and act as the production `postgres` owner role.

This is the one connection in the sitting that holds the most privilege. The runbook's commands rely on the same default too.

**Fix:** In `production_prompt_env`, after the `PG*` names are settled:

```bash
if [ -z "${PGSSLMODE:-}" ] && [ -f "$PG_ROOT_CA" ]; then
  export PGSSLMODE=verify-full PGSSLROOTCERT="$PG_ROOT_CA"; got="$got,PGSSLMODE"
fi
[ "${PGSSLMODE:-}" = verify-full ] || gate 6 pg-tls-not-verified
```

Add the same requirement to the runbook's connection paragraph (`contestant-app-launch/+page.md:11`).

### WR-03: The rollback reads `running-image-digest.sh` through a pipe, against the script's own caller contract

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:249-250`
**Issue:** The rollback step reads the script through a pipe:

```bash
R=$(infra/scripts/running-image-digest.sh --cluster "$CLUSTER" --service "$SERVICE" \
  | sed -n 's/^running_image_digest=//p')
```

The script's header (`infra/scripts/running-image-digest.sh:25`) says: "For a caller: read the status directly, never through a pipe." On a failure the script prints `failed=`, and its status 1 is lost behind `sed`'s 0. `R` is then empty, or a partial value, with no error. `R` is the only record of the release to restore, and it lives in a shell variable of an incident shell. The text after the block ("`R` and `P` are both `sha256:` digests") is the only guard, and it sits after the apply's prerequisites.

**Fix:** Capture the output and the status first, and stop on a non-zero status:

```bash
infra/scripts/running-image-digest.sh --cluster "$CLUSTER" --service "$SERVICE" > running.txt
echo "status=$?"   # must be 0
R=$(sed -n 's/^running_image_digest=//p' running.txt)
case $R in sha256:*) ;; *) echo "no running digest: stop"; esac
```

Keep `running.txt` as the written record of `R`.

### WR-04: Checks 4 and 5 read `$PUBLIC_PROJECT_ID`, which nothing on the page has exported at that point

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:112`, `:120`
**Issue:** Every command before these checks passes the id inline (`PUBLIC_PROJECT_ID=<project id> psql ...`), which sets it for that one command only. The only `export PUBLIC_PROJECT_ID` is later, in § Opening the Contestant App (`:158`). An operator who follows the page in order therefore runs `... where id = ''`:

- Check 4 errors with `invalid input syntax for type uuid`.
- Check 5 errors the same way. The operator reads that failure as the check, while the expected answer is `t`.

The two commands also splice the value into the SQL text in the shell. The page's own command avoids exactly that, by binding parameters and forbidding `-v`.

**Fix:** Add `export PUBLIC_PROJECT_ID=<project id>` at the head of § Checks on the production project, and bind the value as the sitting's `carry.sql` does:

```bash
psql -X -At <<'SQL'
\getenv project_id PUBLIC_PROJECT_ID
SELECT default_locale FROM public.projects WHERE id = $1::uuid \bind :project_id \g
SQL
```

### WR-05: The runbook presents the shared sign-in budget check as measured; the authentication page says it was not run

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:149`; `apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md:188`
**Issue:** The two pages disagree:

- The runbook's bullet says "**The shared per-address sign-in budget.** Measured on staging ... The result is recorded under Known residuals".
- Commit `1d0c1ecec` added to that residual: "On staging, on 2026-12-11, neither half of that check was run ... the item stays a pre-launch risk".

The same commit added a dated observation to the bank sign-in bullet next to it, but left the budget bullet claiming a result. The open risk, which can refuse every claimant's code sign-in until the window ends, is therefore invisible to someone reading the launch procedure.

**Fix:** Rewrite the bullet: "Not yet measured (2026-12-11): until it is, treat the budget as shared and size `rate_limit_token_refresh` accordingly; see Known residuals." List it under § What this procedure does not cover until it is measured.

### WR-06: New tests assert on comment wording and on an exact count that grows with the codebase

**File:** `infra/scripts/posthog-read.test.ts:121-128`; `scripts/tests/ciStackPortsGate.test.ts:92`
**Issue:** `.agents/code-review-checklist.md` requires that tests "assert behaviour, not incidentals: no exact counts that grow with the codebase ... and no assertions on the wording of docstrings or comments". Two of this phase's test changes break that rule:

- `describes five fixed questions in its help` asserts `stdout` contains `'one of five fixed questions'` and two header-line regexes. `--help` prints the header comment, so any rewording of the comment breaks the test.
- The port gate now pins `isolatedInstancePorts()` to `toHaveLength(40)`, raised from 30 in this phase. It goes red again on the next isolated-instance check.

**Fix:**

- Drop the help-wording test. The mode list is already proven by the behavioural refusal test (`:112-119`) and the self-test case `exception-count-prints-count`.
- For the ports, derive the expected length from `ISOLATED_INSTANCE_SCRIPTS`, for example `bases.length * 10`, or assert only `arrayContaining` on the bases.

## Info

### IN-01: "White space" is trimmed as spaces only

**File:** `infra/scripts/contestant-access.sql:20`, `:57-59`, `:100`
**Issue:** The header says a value "is used with the white space around it removed; one that ... holds only whitespace counts as not set". `btrim($1)` with no second argument removes only spaces. A tab, or a trailing newline from `$(cat file)`, is kept:

- `PUBLIC_PROJECT_ID` is then refused as "not a uuid".
- A whitespace-only `CONTESTANT_ACCESS_SET` is refused as "not of the form `<key>=<value>`" instead of being read as unset.

Both fail safe, but the messages mislead.

**Fix:** Use `btrim($1, E' \t\r\n')` everywhere, or say "spaces" in the header.

### IN-02: The production part's read-only guard is a session default, not a boundary; the header overstates it

**File:** `.planning/.../evidence/210-session.sh:14-20`, `:1530-1533`, `:397-404`
**Issue:** "So the database refuses any write" holds only while the session's SQL does not lift the setting. Any statement can, as the `postgres` owner role, run `SET default_transaction_read_only = off`, `BEGIN READ WRITE` or `SET SESSION CHARACTERISTICS AS TRANSACTION READ WRITE`. Today's scripts contain none of these, so the guard holds for them.

Two weaker points remain:

- The first `-c "$RO_SET"` runs before any `ON_ERROR_STOP`, so a failed `SET` would not stop the following `-c` or `-f`.
- The `SITTING_ROOT` and `SITTING_SCRIPTS` test seams are honoured in the production part too, so a stray variable in the operator's shell would change which SQL runs against production.

**Fix:**

- Put `-v ON_ERROR_STOP=1` before `-c "$RO_SET"` in `ro_psql` and in the `ro-psql` wrapper.
- Refuse `SITTING_ROOT`, `SITTING_SCRIPTS` and `SITTING_TTY` when `--part production` runs outside the self-test.
- Reword the header to "protects against an accidental write by the scripts it runs".

### IN-03: An interrupt during a hidden prompt leaves the terminal with echo off

**File:** `.planning/.../evidence/210-session.sh:670`, `:675-678`, `:456`
**Issue:** `ask_secret` restores `stty echo` only after `read` returns. A Ctrl-C at the token or password prompt goes through `trap 'exit 130'` and then `on_exit`, and neither restores echo.

**Fix:** Run `stty echo < "${TTY:-/dev/tty}" 2>/dev/null` in `cleanup`, guarded by `[ "$UNATTENDED" = no ]`.

### IN-04: The password prompt is skipped whenever any `~/.pgpass` exists

**File:** `.planning/.../evidence/210-session.sh:1574`
**Issue:** A `~/.pgpass` file with no entry for the production pooler suppresses the prompt. `psql -w` then fails, and the run stops at `pg-connection` with no hint why.

**Fix:** Ask whenever `PGPASSWORD` is empty, and let the operator press Enter to use the file. Alternatively, check the file for a line that matches `$PGHOST:$PGPORT:*:$PGUSER`.

### IN-05: The production AWS session is not checked against the deployment's account; a resumed run skips the check

**File:** `.planning/.../evidence/210-session.sh:1648-1666` (compare the rehearsal's account check at `:997`)
**Issue:** Step 6 accepts any working AWS session. Step 10 then queries `$PROD_LOG_GROUP` in whatever account and region that session holds. In the sitting this ended as `LOG_READ=failed`, and the cause cannot be told apart from a wrong account. A run resumed with `--from 7` or later never repeats the AWS check, because `production_safety` covers only PG and Supabase.

**Fix:** Record the account id, or compare it with a `--production-account` flag. Move the AWS check into `production_safety` so that a resumed run makes it too.

### IN-06: The `exception-count` HogQL has never run against PostHog, though the runbook relies on it

**File:** `infra/scripts/posthog-read.sh:28`, `:112-113`; `contestant-app-launch/+page.md:276-283`
**Issue:** The header says each event mode's HogQL is "checked against the project's SQL editor before first use". The sitting did not read `exception-count` (no personal key), so `event = '$exception' AND properties.clientBuild = ...` is checked only against the loopback stand-in. A pending todo covers it, but neither the runbook nor the script says that the mode is unverified.

**Fix:** Mark the support step "unverified until first read", or run the query once in staging's SQL editor before launch.

### IN-07: The authentication page's new remedy contradicts the same paragraph

**File:** `apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md:188`
**Issue:** The two statements conflict:

- The added sentence offers "a trusted forwarded-address header sent by the deployment's own servers" as a remedy.
- The same paragraph says the auth service reads a client address from a header "only when `GOTRUE_RATE_LIMIT_HEADER` is set, which neither `config.toml` nor a hosted project's settings can set".

**Fix:** Drop that remedy, or name the platform setting that makes it available.

### IN-08: Comment Hygiene: the usage example carries the phase number

**File:** `infra/scripts/posthog-read.sh:38`
**Issue:** `--probe probe-210-abcdefghijkl` puts a phase number into a source comment. This is the same pattern as 207's IN-05.

**Fix:** Use a neutral example, such as `--probe probe-abcdefghijkl`.

### IN-09: The runbook's production read checks do not show how to make the session read-only

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:77-142`
**Issue:** § Checks on the production project says "each check below reads and writes nothing". It runs them with the same writable `postgres` connection the closing step uses. The dated note at `:142` explains that the sitting opened each session with `set default_transaction_read_only = on` because the pooler drops `PGOPTIONS`, but none of the commands show it.

**Fix:** Write the psql checks as `psql -X -c 'set default_transaction_read_only = on' -f ...`, or state once at the head of the section how to open the session read-only.

### IN-10: Staging's identity provider accepts real bank identities; the runbook records this without a follow-up

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:148`
**Issue:** The dated observation states that a real person's bank identity completed sign-in on staging. Real identity attributes therefore land in the staging project's accounts. No note says whether that is intended, or how such accounts are removed.

**Fix:** Either restrict staging to the provider's test environment, or add a line on removing real-identity accounts from staging after a check.

---

_Reviewed: 2026-12-11T11:48:59Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
