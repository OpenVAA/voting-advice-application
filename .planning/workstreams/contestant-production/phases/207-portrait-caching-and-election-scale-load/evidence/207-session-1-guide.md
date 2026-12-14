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
| 5 | The load project, the seed (no portraits), 5,000 accounts | yes | 20-40 min |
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
