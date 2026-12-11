---
phase: 210-launch-runbook
reviewed: 2026-12-11T15:52:46Z
depth: standard
files_reviewed: 1
files_reviewed_list:
  - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
findings:
  critical: 0
  warning: 6
  info: 13
  total: 19
  necessity: 0
status: issues_found
---

# Phase 210: Code Review Report (re-review after gap closure)

**Reviewed:** 2026-12-11T15:52:46Z
**Depth:** standard
**Files Reviewed:** 1 (the launch runbook, diffed against `7fca36652`; the carried findings keep the files of the first review)
**Status:** issues_found

## Summary

This round re-reviewed the four commits that changed the launch runbook since `7fca36652`: `7aed9a4b3`, `e6eb53c61` and `98ff102ae`. Every hunk of `git diff 7fca36652 HEAD` was read against the code and records it relies on: `infra/scripts/running-image-digest.sh`, the authentication page's Known residuals, Hosted Supabase settings § Sizing the sign-in limit, `infra/modules/supabase/variables.tf`, `infra/modules/frontend-service/variables.tf`, `evidence/210-08-command-changes.md`, `evidence/210-09-posthog-read.md` and the pending pre-launch auth todo.

**Checks 4 and 5 are correct as shell and as psql.**

- The quoted here-document (`<<'SQL'`) keeps `$1` away from the shell.
- `\set ON_ERROR_STOP on` comes first. A server error in a non-interactive stdin script therefore exits 3.
- `\getenv` on an unset variable leaves the psql variable unset. psql then passes `:project_id` through literally as the bound value, and the server answers `invalid input syntax for type uuid: ":project_id"`, exit 3. An empty export gives the same error with `""`. The 210-08 local run records both cases, and they match the prose of check 4.
- `$1::uuid` is not taken as a psql variable, because `::` is lexed as a cast.
- `\bind :project_id \g` on one line is the documented form.
- `-At` prints the bare value.

**The new prose is mostly accurate.**

- The PostHog sentence is supported by attempt 3 of 210-09 (`PH_EXCEPTION_EVENTS=1`, `posthog_read_exit=0`).
- The new anchor `#checks-made-off-production` resolves.

**The rollback block does not do what its comment says.** It has no `set -e` and no conditional. `echo "status=$?"` only prints the status. A non-zero status stops nothing, and a block pasted whole goes on to plan and apply a saved plan, which Terraform applies without asking (WR-07). The pipe is gone, and status 0 now guarantees the form of `R`, because the script checks the digest. So WR-03 as written is resolved, and the remaining gap is new.

**The budget rewrite now errs the other way.** It declares the whole question unmeasured, but the email-sign-in half was settled on staging on 2026-12-09 (WR-09). The page also never names the verify budget that the launch's only registration mode spends (WR-08).

Two carried findings are worth re-triaging:

- **IN-06:** its premise ("has never run against PostHog") no longer holds after 210-09. It is carried unchanged because it was not in this round's fixed set, and it is a candidate for `fixed`.
- **IN-09:** the new here-documents are the natural place for its fix (`SET default_transaction_read_only = on;` as their first SQL line), and they do not carry it.

## Resolved in this round

- **WR-03** (fixed in `e6eb53c61`): the rollback no longer reads `running-image-digest.sh` through a pipe. The output goes to `~/running-image.txt`, the status is printed on the next line, and status 0 implies a well-formed `R`, because the script checks the digest's form. What remains, that nothing stops on a bad status, is the new WR-07.
- **WR-04** (fixed in `7aed9a4b3`): `PUBLIC_PROJECT_ID` is exported at the head of § Checks on the production project. Checks 4 and 5 bind it with `\getenv` and `\bind` instead of splicing it into the SQL.
- **WR-05** (fixed in `e6eb53c61`): the budget bullet no longer claims a result, and a matching entry was added to § What this procedure does not cover. The rewrite overcorrects; see WR-09.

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

### WR-06: New tests assert on comment wording and on an exact count that grows with the codebase

**File:** `infra/scripts/posthog-read.test.ts:121-128`; `scripts/tests/ciStackPortsGate.test.ts:92`
**Issue:** `.agents/code-review-checklist.md` requires that tests "assert behaviour, not incidentals: no exact counts that grow with the codebase ... and no assertions on the wording of docstrings or comments". Two of this phase's test changes break that rule:

- `describes five fixed questions in its help` asserts `stdout` contains `'one of five fixed questions'` and two header-line regexes. `--help` prints the header comment, so any rewording of the comment breaks the test.
- The port gate now pins `isolatedInstancePorts()` to `toHaveLength(40)`, raised from 30 in this phase. It goes red again on the next isolated-instance check.

**Fix:**

- Drop the help-wording test. The mode list is already proven by the behavioural refusal test (`:112-119`) and the self-test case `exception-count-prints-count`.
- For the ports, derive the expected length from `ISOLATED_INSTANCE_SCRIPTS`, for example `bases.length * 10`, or assert only `arrayContaining` on the bases.

### WR-07: The rollback's "any status but 0 stops the rollback here" is not enforced, and the block runs on into an unreviewed apply

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:266-281`, `:284`
**Issue:** The comment at `:266-267` and the prose at `:284` ("Any other status stops the rollback") describe a stop that only exists if the operator reads the printed status before running the next line:

- `echo "status=$?"` prints the status and nothing tests it.
- The block has no `set -e`. That would be wrong here anyway, because in an interactive shell it closes the terminal on the first failure.
- The page offers the procedure as one fenced block. Pasted whole (bracketed paste in zsh or bash runs every line on Enter), a `status=1` scrolls past, `R` is empty, and the shell goes on.

What then runs unchecked:

- `P=$(aws ecr ...)`.
- `terraform plan ... -out=tfplan`.
- `terraform apply -input=false tfplan`. Terraform applies a saved plan without asking for confirmation.

So in the same paste:

- The rollback to `P` is applied to production with no restore digest in hand. The restore plan with an empty `R` then fails `image_digest`'s validation (`infra/modules/frontend-service/variables.tf:45-48`), and `~/running-image.txt` holds a `failed=` line instead of the record the prose promises.
- `:284` says "The plan's changes are exactly the replacement of ... and the update of ...; any other plan is not applied", but line 279 applies the plan right after line 278 makes it, with no review point between them.
- Line 260's "none of these may be queued, waiting, pending or in progress" is likewise only printed, not checked.

**Fix:** Split the procedure into blocks with an explicit stop between them, and make the digest read test its own status:

```bash
# 1. Read both digests; nothing is changed
f=~/running-image-$(date -u +%Y%m%dT%H%M%SZ).txt
if infra/scripts/running-image-digest.sh --cluster "$CLUSTER" \
     --service "$SERVICE" > "$f"; then
  R=$(sed -n 's/^running_image_digest=//p' "$f"); echo "R=$R (record: $f)"
else
  echo "status=$? -- STOP: no recorded digest"; cat "$f"
fi
P=$(aws ecr describe-images ... --output text); echo "P=$P"
```

```bash
# 2. Plan only; read the plan before going on
terraform -chdir="$T" plan -input=false -var "image_digest=$P" -out=tfplan
```

```bash
# 3. Apply only after block 1 printed both digests and block 2 showed exactly the two changes
terraform -chdir="$T" apply -input=false tfplan
aws ecs wait services-stable --cluster "$CLUSTER" --services "$SERVICE"
curl -sS https://nuortenvaalikone.openvaa.org/api/health
```

Reword the comment to say that the operator stops, not the block, unless the block itself tests the status.

### WR-08: The launch's only registration mode spends the deployment-wide verify budget, which the runbook never names

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:164-169`, `:177`, `:308-322`, `:324-330`
**Issue:** § Opening the Contestant App launches with `candidateRegistrationModes=identity_provider` (`:177`), so every launch-day registration is a bank sign-in. Two linked pages say that this spends a budget the runbook never mentions:

- The authentication page's Known residuals: "The bank sign-in and the mailed links also verify through the frontend server, and spend the verification limit (`rate_limit_verify` ...) from its address."
- Hosted Supabase settings § Sizing the sign-in limit says the same.

The module default is 30 per 5 minutes (`infra/modules/supabase/variables.tf:50`), about 6 a minute deployment-wide after the burst. The pending pre-launch auth todo lists "the rate_limit_verify sizing for the launch's bank sign-in peak" as open.

Against that, the runbook:

- sizes the opening day only by `rate_limit_token_refresh`: § Capacity states "Staging served at least 75 sign-in sessions a minute" from password sign-ins, against an assumed peak of 50 a minute;
- lists only the token budget under § Checks made off production;
- lists only the token budget in the entry this round added to § What this procedure does not cover.

An operator following the page opens bank registration with a verify budget an order of magnitude below the stated peak. It is also the one budget whose sizing and measurement the page does not show as open.

**Fix:** Add a bullet under § Checks made off production and an entry under § What this procedure does not cover. For example: "The bank sign-in's verify budget. Bank sign-ins and mailed links spend `rate_limit_verify` (30 per 5 minutes by default) from the frontend server's address, one budget for the deployment. Not yet sized for the launch's bank sign-in peak. Set it in the Supabase root's `auth_rate_limits` before opening." State in § Capacity that its figure covers password sign-ins, not the bank sign-in that the launch uses.

### WR-09: "Neither half was measured" contradicts the email-sign-in result the linked residual records

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:167`, `:330`
**Issue:** This round's text says:

- the budget is "Not yet measured";
- the page lacks "A measured answer to whether the auth service counts the Contestant App's sign-ins per client or once for the whole deployment".

The paragraph it links to (authentication page, Known residuals) says the opposite for the email sign-in: "That was measured on the staging project: every candidate's sign-in counted against the address of the one frontend task, and the refusals were the auth service's `Request rate limit reached`."

Two other records agree with that paragraph:

- Hosted Supabase settings § Sizing the sign-in limit states it as fact ("One budget per server address therefore serves every user of the deployment").
- The pre-launch auth todo records "The email-sign-in half is settled for staging: one budget per frontend task address ... The code-sign-in half (from the edge runtime's address) is not measured."

What is open is the code sign-in half and the explicit two-client check, not the whole question. The runbook copies the auth paragraph's own closing sentence ("neither half of that check was run"), which conflicts with that paragraph's earlier sentence. The runbook therefore inherits the contradiction instead of resolving it.

Separately, "`rate_limit_token_refresh` is sized for a shared budget" gives no rule and no link, although Hosted Supabase settings carries one.

**Fix:** State the known half and the open half. For example: "Measured on staging on 2026-12-09 for the email sign-in: one budget per frontend task address. Not measured for the code sign-in, which reaches the auth service from the edge runtime's address. Until it is, size `rate_limit_token_refresh` by the rule of [Hosted Supabase settings § The settings](/developers-guide/deployment/hosted-settings#the-settings), which already assumes one shared budget." Narrow the § What this procedure does not cover entry to the code sign-in. Fix the authentication paragraph's closing sentence to match.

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

### IN-11: `~/running-image.txt` is a fixed path that any re-run overwrites, including a re-run for the restore

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:268-271`, `:284`
**Issue:** The prose says the file "is kept as the written record of `R` until the restore is made". The block's own digest read truncates it on every run, though. The restore is described as "the same plan, apply, wait and health read with `R`". An operator who re-pastes the block for that, or who re-runs it after a partial apply, reads the digest that now runs (`P`) into both the file and `R`. The record of the original release is gone, and the "restore" plans `P` again, which shows no changes. A later incident or rehearsal also overwrites the record.

**Fix:** Write to a timestamped name, refused if it exists (`set -o noclobber`, or the `f=~/running-image-<UTC>.txt` of WR-07's fix), and have the restore read `R` from that named file instead of re-running the digest read.

### IN-12: Check 4's failure prose is narrower than its causes; check 5 and the empty answer have none; the psql version is unstated

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:117-141`
**Issue:**

- "Exit 3 with `invalid input syntax for type uuid` means the id is not exported" also covers an exported value that is not a uuid, such as one with stray whitespace.
- Check 5, which fails the same way, has no such sentence.
- A valid uuid of another project, or a project without a settings row, makes both checks print nothing and exit 0. The page does not say what an empty answer means.
- `\getenv` needs psql 15 and `\bind` psql 16. The page does not state a client version. An older psql exits 3 with `invalid command \getenv` or `invalid command \bind`, which `ON_ERROR_STOP` makes fail safe, but the prose does not anticipate it. `contestant-access.sql` has the same requirement.

**Fix:** Say "exit 3 means the id is not exported, or is not a uuid, or psql is older than 16", repeat it for check 5, and say that no output means no row for that id. State "psql 16 or later" once in § The settings command.

### IN-13: The PostHog read needs a key with the query permission; the runbook does not say so, and the sitting lost two attempts to it

**File:** `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md:297-302`; `infra/scripts/posthog-read.sh:54`
**Issue:** `evidence/210-09-posthog-read.md` records attempts 1 and 2 failing with `ph_query_status=403` because "the key lacked the query permission". Only attempt 3, after the key was fixed, read the count. The runbook's command shows `POSTHOG_PERSONAL_API_KEY=...` with no word on the scope. The script's header asks only for "a read-only personal API key scoped to the project", which does not say that the query endpoint's read scope must be granted. During an incident an operator meets the same 403 with no hint.

**Fix:** Name the required scope in the runbook's bullet and in the script's header, for example "a personal API key with the query read scope (`query:read`) on the project". Let the script's 403 message point to it.

---

_Reviewed: 2026-12-11T15:52:46Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
