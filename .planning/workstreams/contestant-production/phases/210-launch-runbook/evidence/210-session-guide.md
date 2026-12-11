# Phase 210, the operator session: the guide

One sitting, one script, three parts: `evidence/210-session.sh`. The **rehearsal** (steps 0 to 3) rehearses the
runbook's incident steps on staging; **staging-auth** (steps 4 and 5) makes the auth checks on staging; **production**
(steps 6 to 11) makes the pre-launch checks on the production project and writes nothing to it. Every part appends to
the same record file. A failed check stops the script with `GATE_FAIL step=N reason=…` (exit 3); fix the cause and
resume the same part with `--from N`. A WRITES step does nothing until you type `y` at it.

## Have ready

| What | For |
| --- | --- |
| An AWS SSO session in staging's account `471112560111`; `gh` signed in; `terraform` 1.17.2, `psql` 16 or later, `jq`, `curl`, `perl` on the PATH | rehearsal |
| Staging's database connection (`PGHOST`, `PGUSER`, `PGPASSWORD`, … as `postgres`, `infra/envs/staging/supabase/README.md`) in the shell, or the secrets file for the unattended run | rehearsal |
| The PostHog read key (keychain item `openvaa-staging-posthog-read`), optional: without it step 3 records `not-read` | rehearsal |
| One of the identity provider's test identities for staging | staging-auth, step 4 |
| `SMOKE_CONTESTANT_EMAIL` in the shell (keychain item `openvaa-staging-smoke-contestant`, as in `tests/README.md`), and a staging account you can sign in to by email | staging-auth, email half |
| The codes file: four claimed staging test codes, one per line, mode 600, outside the repository (`~/210-budget-codes.txt`), and the password of its last code | staging-auth, code half |
| A phone on another network (mobile data, Wi-Fi off) | staging-auth, step 5 |
| A clone of the downstream repository at its deployed commit, and an upstream checkout at the upstream commit that deploy took (`git worktree add ~/openvaa-probe <commit>`) | production |
| The production `postgres` password and a Supabase access token that reaches the production project's organisation, both asked at the terminal without echo when the shell lacks them; the pooler host, user, port, database and publishable key are then derived from the token (each asked when the Management API does not answer, or taken from `PG*` and `SUPABASE_PUBLISHABLE_KEY` when set); an AWS session that reaches the deployment's account (a profile is asked when none answers); `node` 24 | production |

Run every command from the repository root. The record file must lie outside the repository; use one for the whole
sitting, `~/210-session-record.txt`.

## Run it

The rehearsal, unattended from the secrets file (the standing arrangement). Check the file first; this prints only
names and counts and must end `SECRETS_MISSING=none`:

```bash
S=$(git ls-files '*/210-session.sh')
bash "$S" --part rehearsal --secrets-check \
  --secrets-file ~/.config/openvaa/staging-sitting.env
caffeinate -i bash "$S" --part rehearsal \
  --secrets-file ~/.config/openvaa/staging-sitting.env \
  --record ~/210-session-record.txt \
  < /dev/null > ~/210-session-rehearsal.log 2>&1
```

Attended instead, with staging's `PG*` in the shell, drop `--secrets-file` and the redirections. The run ends with
`part=rehearsal done=…`.

The staging-auth part, attended only (`--budget` names the halves plan 210-06 chose from 207-09's record; `none` when
207-09 settled both):

```bash
bash "$S" --part staging-auth --budget both \
  --budget-codes ~/210-budget-codes.txt \
  --record ~/210-session-record.txt
```

The production part, attended only:

```bash
D=<clone>/infra/envs/nuorten-2027/supabase
bash "$S" --part production --downstream-root "$D" \
  --probe-checkout ~/openvaa-probe \
  --record ~/210-session-record.txt
```

Both attended parts refuse `--secrets-file` and `--secrets-check` (exit 2) before the file is opened.

## The steps and how long each takes

| Step | What | Writes | About |
| --- | --- | --- | --- |
| 0 | Preconditions, `terraform init` of the staging AWS root, the settings read | no | 3 min |
| 1 | The maintenance page on, both pages read, off again | yes, put back | 5-10 min |
| 2 | A rollback to an older image by digest, then the restore: two rollouts | yes, put back | 2 × a few min |
| 3 | One client error, its CloudWatch count (up to 5 min), the PostHog poll (up to 10 min) | one record | 15 min |
| 4 | The bank sign-in on staging, by you | no | 5 min |
| 5 | Per half, 31 wrong sign-ins, then your sign-in from the phone inside the five-minute window | the budget | 7 min a half |
| 6 | Preconditions and the safety checks (production ref, not staging's, not port 6543, read-only session) | no | 1 min |
| 7 | The conformance probe | no | 1 min |
| 8 | The todo's check 1: one POST with a wrong secret, refused | no | seconds |
| 9 | `check-deployment-settings.sql` | no | seconds |
| 10 | `DEFAULT_LOCALE`, the app-name override, the boot-log count over 30 days | no | 1 min |
| 11 | The launch state (the settings command's read), then `PRODUCTION_WRITES=none` | no | seconds |

## What each part writes

- **rehearsal:** staging's maintenance flag (`underMaintenance` on, then off) and its running image (an older digest,
  then the running one again); it puts both back, and its exit trap puts back whatever a stop left, or records
  `RESTORE_PENDING=yes` with the command to run. It posts one client-error record to staging's log and PostHog.
- **staging-auth:** it changes no row, but it spends staging's sign-in budget: staging may refuse sign-ins until the
  recorded `BUDGET_WINDOW_END`, this machine's, and everyone's if the budget is shared.
- **production:** it writes nothing. Every database call runs in a read-only transaction, the settings command only
  reads, no Terraform runs, AWS is only read, and the one POST is refused before the function reads anything. Closing
  the production Contestant App before launch is the runbook's own step, which you run by hand with the settings
  command when you choose; it is not part of the sitting.

## What to send back

The record file, `~/210-session-record.txt`, and nothing else. It holds every status, count and answer, and no secret,
no production ref and no production project id: the ref is recorded as `PRODUCTION_REF_SHA8` only. It ends with
`part=production done=…`, after `PRODUCTION_WRITES=none`. If the rehearsal ran unattended, its log
`~/210-session-rehearsal.log` shows the same lines.
