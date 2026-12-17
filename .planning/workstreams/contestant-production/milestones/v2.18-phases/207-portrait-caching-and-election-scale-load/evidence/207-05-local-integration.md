# 207-05 local integration: seed, accounts, sign-in probe, teardown, verify-clean

Local stack only (`http://127.0.0.1:54321`), tree at `aeea328b3`, 2026-12-06. No hosted system was contacted: the two remote cases at the end are refused by the CLI before any client is built.

## How it was run

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up'          # exit 0
flock -o "$HOME/.openvaa-e2e-v2.lock" bash integration.sh > integration.log # x_exit=0
```

`integration.sh` (a scratch script, not committed) sets `L` to a fresh UUID, makes `S=$(mktemp -d)` (mode 700), exports `LOAD_CANDIDATE_PASSWORD=$(openssl rand -base64 24)` in its own shell only, and reads `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the repo-root `.env` for the probe. `$S/load-small.ts` is:

```ts
import { loadTemplate } from '/home/user/voting-advice-application/packages/dev-seed/src/templates/load.ts';
export default { ...loadTemplate, candidates: { count: 50 }, nominations: { count: 50 } };
```

The sign-in probe pipes `{ email, password }` (built by node from the environment) to `curl -s -o /dev/null -w '%{http_code}' -X POST "$PUBLIC_SUPABASE_URL/auth/v1/token?grant_type=password" -H "apikey: $PUBLIC_SUPABASE_PUBLISHABLE_KEY" --data-binary @-`; only the status is printed. The file checks read the accounts files with node and print counts and booleans only. At the end the script removes `$S` and unsets the password.

A first attempt of the same script failed only at the probe step (the script's `source .env` stopped at a placeholder line, so the publishable key was unset; every other step and the clean read-back passed, and that run's project and users were removed by its own teardown). The script then read the two variables through `process.loadEnvFile`, and the run below is the second, complete one.

## Output (integration.log, verbatim)

```text
L=6018b5d9-953a-44da-b8b3-e7c8454f2686
S=<mktemp -d, mode 700>
$ yarn workspace @openvaa/dev-seed load-accounts ensure-project --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686
project_ensured=6018b5d9-953a-44da-b8b3-e7c8454f2686
exit=0
$ yarn db:seed --template $S/load-small.ts --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686
                                                      Portraits uploaded: 0
candidates                            50
nominations                           50
exit=0
$ yarn workspace @openvaa/dev-seed load-accounts create --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686 --count 20 --out $S/accounts.json
accounts_created=20
out=$S/accounts.json
exit=0
accounts_file_mode=600
file_accounts=20 file_opinion=20 file_infoLongText=1 file_info=1 file_has_token=false file_has_password=false
$ yarn workspace @openvaa/dev-seed load-accounts create --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686 --count 2 --offset 20 --prefix load-207-lk- --link-tokens --out $S/links.json
accounts_created=2
link_tokens=2
out=$S/links.json
exit=0
links_accounts=2 links_with_token=2 link_types=magiclink
$ yarn workspace @openvaa/dev-seed load-accounts create (again, existing --out) -> refused
Error: --out '$S/accounts.json' already exists; name a new file.
exit=1
$ curl -X POST $SUPABASE_URL/auth/v1/token?grant_type=password (apikey: local publishable key; body: load-207-0000@example.org + $LOAD_CANDIDATE_PASSWORD)
signin_probe_http=200
$ psql: grants and terms rows of the 20 accounts
grants=20
terms=20
confirmed_users=22
$ yarn workspace @openvaa/dev-seed load-accounts teardown --prefix load-207-
accounts_removed=22
exit=0
$ yarn db:seed:teardown --prefix load_ --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686
Teardown complete: 135 rows deleted, 0 storage objects removed.
Prefix: load_
Project: 6018b5d9-953a-44da-b8b3-e7c8454f2686 (not reopened).
exit=0
$ yarn workspace @openvaa/dev-seed load-accounts drop-project --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686
settings_dropped=1
project_dropped=1
exit=0
$ yarn workspace @openvaa/dev-seed load-accounts verify-clean --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686 --prefix load-207-
clean_users=0
clean_candidates=0
clean_project=0
exit=0
leftover_rows=0
$ SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co yarn workspace @openvaa/dev-seed load-accounts verify-clean --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686 --allow-remote --confirm-ref abcdefghijklmnopqrst
Error: host 'abcdefghijklmnopqrst.supabase.co' is not the staging project (cofbsatfrdysyphajsky); refusing a hosted run.
exit=1
$ SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co DEV_SEED_ALLOW_REMOTE=1 yarn workspace @openvaa/dev-seed load-accounts verify-clean --project-id 6018b5d9-953a-44da-b8b3-e7c8454f2686
Error: a non-local Supabase host needs --allow-remote and --confirm-ref <ref>; load-accounts does not honour DEV_SEED_ALLOW_REMOTE.
exit=1
scratch_removed=yes
```

## Read against the acceptance criteria

| Criterion | Read |
|---|---|
| `project_ensured=` | `project_ensured=<L>`, exit 0 |
| seed exit 0 with `portraits: 0` | exit 0, `Portraits uploaded: 0`, 50 candidates, 50 nominations |
| `accounts_created=20` | yes; accounts file mode 600, 20 accounts, questions grouped 20 / 1 / 1, no token, no password |
| link tokens | `accounts_created=2`, `link_tokens=2`, link type `magiclink` (the confirm page accepts it); the two accounts used `--offset 20` |
| probe 200 | `signin_probe_http=200` for `load-207-0000@example.org` |
| grants 20 and terms 20 | `grants=20` (entity, candidate, editor), `terms=20` (in `<L>`); 22 confirmed users with the prefix |
| `accounts_removed=` ≥ 22 | `accounts_removed=22` |
| seed teardown exit 0 | exit 0, 135 rows deleted, project not reopened |
| `project_dropped=` | `settings_dropped=1`, `project_dropped=1` |
| `clean_users=0`, `clean_candidates=0`, `clean_project=0` | all three, exit 0; a direct psql read of candidates, questions, settings and terms rows of `<L>` reads 0 |
| refused fake remote run | exit 1, `not the staging project`; with `DEV_SEED_ALLOW_REMOTE=1` and no flags also exit 1 |
| no accounts file in the repo | `git status --porcelain` printed nothing after the run; `$S` was removed |
