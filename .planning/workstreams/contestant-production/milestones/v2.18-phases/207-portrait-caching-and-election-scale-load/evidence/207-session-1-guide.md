# Phase 207, operator session 1: the guide

One sitting, one script: `evidence/207-session-1.sh`. It deploys the phase's tree to staging, measures the portraits
(PERF-04) and the candidate load (LOAD-05), restores and cleans up, makes Phase 202's served column walk, and ends
with the LOAD-06 decision line. Every write to a hosted system waits for you to type `y` at that step. A failed check
stops the script with `GATE_FAIL step=N reason=…` (exit 3); fix the cause and resume with `--from N`.

## Have ready

| What | For steps |
| --- | --- |
| An AWS SSO session in account `471112560111` (`aws sts get-caller-identity`) | 0, 1, 2, 6, 7, 8, 10 |
| `gh` signed in, with push rights on `deploy/staging` and reviewer rights on the `staging` environment | 0, 1 |
| Docker running (k6 runs in it); `terraform` 1.17.2, `psql`, `jq`, `node` 24, `yarn`, `openssl` on the PATH | 0 on |
| `SUPABASE_ACCESS_TOKEN` exported (read-only use: the Management API's settings reads) | 2 |
| `SUPABASE_URL=https://cofbsatfrdysyphajsky.supabase.co` and `SUPABASE_SECRET_KEY` exported (the repo-root `.env` must not supply them) | 3, 5, 9 |
| `SUPABASE_PUBLISHABLE_KEY` exported (staging's publishable key) | 4, 7 |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, `PGPASSWORD` of the staging database (`postgres`), as in `infra/envs/staging/supabase/README.md` | 5 (served copy), 9, 10 |
| `SMOKE_CONTESTANT_EMAIL` and `SMOKE_CONTESTANT_PASSWORD` from the keychain item `openvaa-staging-smoke-contestant` (tests/README.md, Deployed smoke run) | 8 |
| The commit to deploy: the HEAD of `feat/v2.18-contestant-production` named in phase 206's `206-13-full-run.md` (`tests/e2e-runs/206-full/head`), checked out | 0, 1 |
| A screen reader, and the identity provider's test identities for staging | the C.16–C.19 walk |
| About two and a half hours, with the workstation kept awake (`caffeinate -i`) | all |

The script generates the synthetic candidates' password itself and never prints it. It refuses the secret keys on the
smoke runs' environment for you (`env -u`), so you do not need to unset them.

## Run it

```bash
caffeinate -i bash .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1.sh \
  --record ~/207-session-1-record.txt --copy override --deploy-commit <40-hex HEAD>
```

The record file must lie outside the repository and must not exist yet. Its session directory,
`~/207-session-1-record.txt.d` (mode 700), holds the accounts file and the k6 output between steps; step 9 removes it.

## Unattended run

With `--secrets-file F` the script runs without a terminal. The secrets come from `F`: `NAME=value` lines, mode 600 or
400, outside the working tree (or ignored by Git). The file is parsed, not sourced. Only the names the steps read are
taken from it, and no value is printed or recorded. A name the file lacks is derived where that is safe:

- `SUPABASE_URL` from the staging ref;
- `PGPASSWORD` from `SUPABASE_DB_PASSWORD`;
- the session pooler connection from the Management API (`postgres.<ref>`, port 5432, `verify-full` against
  `infra/certs/supabase-root-2021-ca.crt`);
- the smoke contestant from the keychain item `openvaa-staging-smoke-contestant`, waiting at most 30 s.

A name that is still missing stops the run before step 0, with `SECRETS_MISSING=<names>` and exit 2. AWS SSO and `gh`
stay your workstation's own sessions. Check the file first; this prints only names and counts:

```bash
S=$(git ls-files '*/207-session-1.sh')
bash "$S" --secrets-check --copy override \
  --secrets-file ~/.config/openvaa/staging-sitting.env
```

It prints `SECRETS_FROM_FILE=<n>`, `SECRETS_DERIVED=<names>` and `SECRETS_MISSING=none`, and exits 0.

Then run the sitting from the repository root, at the checked-out HEAD:

```bash
S=$(git ls-files '*/207-session-1.sh')
caffeinate -i bash "$S" \
  --secrets-file ~/.config/openvaa/staging-sitting.env \
  --record ~/207-session-1-record.txt --copy override \
  --deploy-commit "$(git rev-parse HEAD)" \
  --candidates 5000 --first-hour-share 0.20 --peak-factor 3 \
  < /dev/null > ~/207-session-1-run.log 2>&1
```

What changes unattended:

- **Confirmations.** Every WRITES confirmation is answered `y` and recorded as `stepN_confirmed=y unattended=yes`.
- **The peak.** Step 0 confirms it only when `--candidates`, `--first-hour-share` and `--peak-factor` are all on the
  command line (`step0_confirmed=y unattended=yes`). Otherwise it stops with `peak-flags-not-on-the-command-line`.
- **Questions and gates.** Any other question stops the run with `GATE_FAIL step=N reason=unattended-question`
  (exit 3), as does every failed gate. Nothing is read from standard input.
- **The deploy approval.** Step 1 never approves the deploy. Once the run waits on the `staging` environment it prints
  `AWAITING_STAGING_APPROVAL run=<run id> environment_id=<environment id>`, to the log and to the record. It then polls
  every 15 s until someone else approves, for `--approval-timeout` seconds in all (default 3600), and stops with
  `staging-approval-timeout` if no one does. To approve:

  ```bash
  gh api -X POST \
    repos/OpenVAA/voting-advice-application/actions/runs/<run id>/pending_deployments \
    -F 'environment_ids[]=<environment id>' -f state=approved \
    -f comment='207 session 1'
  ```

- **Values the API does not give.** A step-2 configuration value the API does not return is recorded as
  `unknown source=api-unset` instead of being asked. With `--first-sign-in` off, this also applies to
  `rate_limit_verify`. A missing `rate_limit_token_refresh` still stops the run, because the budget needs it.
- **The bound.** Step 7 records `BOUND=unnamed` instead of asking. When the peak was not met, step 11 routes to
  `name-the-bound-then-rerun-from-11-with-bound`. Read the per-step lines and run the script again with the same
  `--record`, `--copy` and `--secrets-file`, plus `--from 11 --bound auth|task-cpu|database|generator|none`.
- **Resuming.** A stop between steps 6 and 8 leaves staging on the load project. Resume at once with the same command,
  `--from <step>` in place of `--deploy-commit` and the peak flags, or with `--from 8` to restore and clean up.

## Session 2

Session 2 runs the same script unattended, with three more flags: `--apply-auth-limits` raises staging's sign-in
limit through Terraform in step 2, `--session 2` names the sitting, and `--skip-steps 3,4,10` leaves out the steps
session 1 already settled (decision 207-11-A). Step 1 deploys a snapshot commit the script builds itself (decision
207-11-B), so nothing is done by hand between the gates.

### Before you start

- A native arm64 `terraform` is first on the `PATH`. Step 0 stops with `terraform-not-native` when the binary is an
  amd64 build on an arm64 host, because the x86_64 AWS provider crashed under Rosetta in session 1.
- AWS SSO is signed in to account `471112560111`, and `gh` is signed in.
- No `deploy.yml` run is active, and no other staging sitting is running.
- The tracked value of plan 207-10, `rate_limit_token_refresh = 600` in `infra/envs/staging/supabase/terraform.tfvars`,
  is committed at HEAD.
- The secrets file holds `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`. The script reads the SMTP user and
  password from the `infra/envs/staging/dns-mail` outputs and the two identity secrets from SSM itself.

### The command

Run it from the repository root, at the checked-out HEAD, with `SITTING_CLAUDE_SESSION` set to the running session's
address (it becomes the snapshot's `Claude-Session` trailer):

```bash
S=$(git ls-files '*/207-session-1.sh')
export SITTING_CLAUDE_SESSION=<the session's address>
caffeinate -i bash "$S" \
  --secrets-file ~/.config/openvaa/staging-sitting.env \
  --record ~/207-session-2-record.txt \
  --copy override \
  --deploy-commit "$(git rev-parse HEAD)" \
  --candidates 5000 --first-hour-share 0.20 \
  --peak-factor 3 --apply-auth-limits \
  --session 2 --skip-steps 3,4,10 \
  < /dev/null > ~/207-session-2-run.log 2>&1
```

It exits 0 with `SESSION_COMPLETE=yes` as the record's last line, or 3 with `GATE_FAIL step=N reason=…`.

### What the steps do now

- **Step 0** records `SESSION=2`, `APPLY_AUTH_LIMITS=yes`, `SKIP_STEPS=3,4,10`, `TERRAFORM_PLATFORM` and `HOST_ARCH`.
  It reads `AUTH_LIMITS_WANTED=rate_limit_token_refresh=600` from the tfvars and stops with `auth-budget-below-peak`
  when 600 / 5 = 120 sign-ins a minute cannot serve the assumed peak. Then it initialises the Supabase and dns-mail
  roots with the lock file read-only.
- **Step 1** fetches `deploy/staging`, builds the snapshot (HEAD's tree without `.planning/`, parented on the tip) and
  records `DEPLOY_SNAPSHOT=<sha> source=<HEAD> parent=<tip>`. It pushes the snapshot without force and gates the served
  build on it. A tip that already holds the tree is reused with no push (`DEPLOY_SNAPSHOT_REUSED=yes`).
- **Step 2** plans the staging Supabase root. It applies the saved plan only when the plan's one change is
  `module.supabase.supabase_settings.this` updating the auth key `rate_limit_token_refresh` to 600. Any other plan stops
  the sitting before the apply with `auth-limits-plan-not-the-one-change`, and the `auth_limits_*` lines name what the
  plan held. After the apply it plans again, which must read No changes, and reads the served value back. These lines
  show that it worked:
  - `AUTH_LIMITS_PLAN_OK=yes` (or `AUTH_LIMITS_PLAN=no-changes` when the limit was already applied);
  - `AUTH_LIMIT_READBACK_OK=yes`;
  - `AUTH_BUDGET_PER_MINUTE=120` and `PEAK_WITHIN_AUTH_BUDGET=yes peak=50 budget=120`.
- **Steps 3, 4 and 10** record `step<N>_skipped=yes reason=flag` and do nothing else.
- **Step 5** first removes every Auth user under `load-207-` that an earlier, stopped attempt left, with step 9's
  `load-accounts teardown` (`ACCOUNTS_PRECLEAN_EXIT=0`, `ACCOUNTS_PRECLEAN_REMOVED=<n>`); a failure stops it with
  `accounts-preclean`. A failed seed, pre-clean, probe or create records its first error lines as `SEED_ERROR`,
  `ACCOUNTS_PRECLEAN_ERROR`, `ACCOUNT_PROBE_ERROR` or `ACCOUNTS_CREATE_ERROR`, with keys and the accounts' password
  redacted. After `accounts-create`, read that line, then resume with `--from 5`: the pre-clean removes the accounts
  the stopped create left.
- **Step 9** records each attempt's `ACCOUNTS_REMOVED` (0 when unreadable) and `ACCOUNTS_REMOVED_COUNT=read`,
  `partial` or `unread`, and a failed teardown, seed teardown, drop-project or verify-clean its redacted
  `ACCOUNTS_TEARDOWN_ERROR`, `TEARDOWN_ERROR`, `DROP_PROJECT_ERROR` or `VERIFY_CLEAN_ERROR`. After `accounts-teardown`
  (or any later step-9 gate), resume with `--from 9`: every step-9 write is idempotent, and the balance sums the
  removals of every attempt since the last `ACCOUNTS_CREATED`. With every count exact it reads
  `ACCOUNTS_BALANCE_OK=yes basis=count`; when a failed attempt's count is partial or unread it reads
  `ACCOUNTS_BALANCE_OK=yes basis=readback` plus `ACCOUNTS_UNACCOUNTED=<n>`, which passes only with `LOAD_USERS_LEFT=0`
  and the summed removals not above the accounts created; any account left still stops it.

### The deploy approval

When `AWAITING_STAGING_APPROVAL run=<id> environment_id=<id>` prints, the orchestrator approves the `staging`
environment under the standing authorisation, as in the unattended section above. The script never approves it.

### Reading step 7

- `signin_refused_step<i>=<n> attempts=<m> source=k6` is k6's own count of the step's refused sign-ins: the count of
  record.
- `signin_log_lines_step<i>` and the `signin_log_step<i>_by_message` lines count the frontend's `Contestant sign-in`
  log lines after a 120 s ingestion wait (`log_ingestion_wait_s=120`). They are a lower bound only.
- `generator_k6_cpu_max_pct` is the highest CPU of the k6 container (`openvaa-k6-candidate-<pid>`) over
  `generator_k6_samples` samples. `none` means the monitor found no such container, not an idle generator.

### The decision lines

Step 11 writes `PEAK_MET=yes|no figure=<f> peak=50`, `LOAD06_NEEDED=…` and `LOAD06_ROUTE=…`. Unattended, step 7 records
`BOUND=unnamed`. When the peak was not met, read the per-step lines and rerun with the same `--record`, `--copy` and
`--secrets-file`, plus `--from 11 --bound <name>`.

### Resuming

Run the same command against the same record, with `--from <step>` in place of `--deploy-commit` and the peak flags,
and keep `--apply-auth-limits`, `--session 2` and `--skip-steps 3,4,10`. A stop between steps 6 and 8 leaves staging
on the load project: resume at once, or with `--from 8` to restore and clean up.

## The choices at step 0

- **`--copy override`** (the default plan): a separate load project, served by staging only while
  `PUBLIC_PROJECT_ID` is overridden (steps 6 to 8). **`--copy served`** instead seeds the `load_` rows into the served
  project and skips steps 6 and 8; the rows are visible on staging until step 9, and step 9 checks that the project's
  settings did not change.
- **The peak.** Step 0 prints `PEAK_PER_MINUTE` from `--candidates 5000 --first-hour-share 0.20 --peak-factor 3`
  (50 a minute) and the steps (`--steps 5,10,25,50,75 --max-rate 75 --step-seconds 300`). Type `y` to confirm, or type
  the figures you want: the script records them and stops, and you run it again with those flags.
- **`--first-sign-in`** (off by default) loads the invitation-link sign-in instead of the password one.

## The steps and how long each takes

| Step | What | Writes | About |
| --- | --- | --- | --- |
| 0 | Preconditions, the peak, `terraform init` of the staging AWS root | no | 3 min |
| 1 | Push to `deploy/staging`, approve the `staging` job in GitHub, health and rollout read | yes | 15-20 min |
| 2 | The stack's configuration; you are asked for any value the API does not give | no | 2 min |
| 3 | Render-URL headers in two passes, then one probe upload, read and delete | one probe object | 3 min |
| 4 | Re-record the voter journey, a 4-minute egress run with no relay | no | 8 min |
| 5 | The load project, the seed (no portraits), removing accounts an earlier attempt left, 5,000 accounts | yes | 20-40 min |
| 6 | The `PUBLIC_PROJECT_ID` override: plan (gated), apply, stable | yes | 5 min |
| 7 | The candidate load test; then you name the bound (`auth`, `task-cpu`, `database`, `generator`, `none`) | load only | 35 min |
| 8 | The restore, a `No changes` plan, the deployed smoke run | yes | 8 min |
| 9 | Teardown and the read-backs that nothing is left; `check-seed.sql` | yes | 10-20 min |
| 10 | Phase 202's column walk: `fi`, `sv`, back to `en`, with a temporary election | yes, reversible | 6 min |
| 11 | `PEAK_MET` and `LOAD06_NEEDED` | no | — |

If step 7 or anything after step 5 stops, do not leave the override or the accounts in place for long: resume at the
stopped step, or run `--from 8` (override) and `--from 9` to restore and clean up.

## Phase 206's staging rows (C.16–C.19)

After step 10, with the deployed build still served, walk these four rows by hand (they are not script steps). They
need the identity provider's test environment on staging, its test identities and a screen reader. Walk each in fi
and en, with the keyboard and with the screen reader, in the light and dark theme, at phone and desktop width.

| Row | Step | What should happen |
| --- | --- | --- |
| C.16 | The selector's identity-provider panel at phone width | Laid out without overflow; acceptable |
| C.17 | CI2 in its three classes (cancelled, retry, noRetry), light and dark theme, phone and desktop width | One anchor per surface, no overflow, readable contrast; the contact-support text is a link |
| C.18 | CI1 in its five variants, light and dark theme, phone and desktop width | One anchor per surface, no overflow, readable contrast; the party option reads "A party or constituency association" / "Puolue tai valitsijayhdistys" |
| C.19 | CI1 with a pending address: press "Use a different address" by mistake | The one-way switch is acceptable, with Log out or a new address as the way out |

Add one line per row to the record file, in this form:

```
ROW C.16=<pass|finding|not walked: environment> <note>
ROW C.17=<pass|finding|not walked: environment> <note>
ROW C.18=<pass|finding|not walked: environment> <note>
ROW C.19=<pass|finding|not walked: environment> <note>
```

An outcome other than pass becomes a pending todo naming A11Y-08 and the row; it does not reopen phase 206.

## What to send back

The record file, `~/207-session-1-record.txt`, and nothing else: it holds every figure, status and decision line and
no secret, with the four `ROW C.16=` … `ROW C.19=` lines of Phase 206's staging rows. Its last lines are `PEAK_MET=…`, `LOAD06_NEEDED=… BOUND=…`, `LOAD06_ROUTE=…` and `SESSION_COMPLETE=yes`.
`LOAD06_NEEDED=yes` routes to `/gsd-plan-phase 207 --gaps` and a session 2; `BOUND=generator` routes to a re-run with
more generators instead.
