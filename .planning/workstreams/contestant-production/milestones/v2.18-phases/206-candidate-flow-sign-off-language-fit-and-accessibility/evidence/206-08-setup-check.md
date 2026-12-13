# 206-08 setup check: `tests/scripts/manual-walk-setup.ts` tried on this box

Date: 2026-12-05. Every command ran inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`. No link, token, password or code is recorded here: the two codes the script prints are masked as `<code>` in the log below; the Mailpit checks count messages and read none.

## Before the trial (two findings that shaped the documented recipe)

1. `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/206-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/206-08-seed --no-db-reset --no-watch --project data-setup-base'` exited 0 (2 passed: `data-setup-base` and its teardown `data-teardown-base`, restore ok). It installed the link-request witness, but the paired teardown project deletes the dataset at the end of the run: the suite project held **0** candidates afterwards. A `data-setup-base` run therefore cannot seed the walk. The walk seeds with `yarn db:seed --template e2e/base --project-id 00000000-0000-0000-0000-0000000000e2` instead (49 candidates, 75 nominations).
2. With only `PUBLIC_PROJECT_ID` exported and the stack restarted (`yarn db:stop && PUBLIC_PROJECT_ID=… yarn db:start`), `account-access` answered **500** to every request: the edge-runtime log read `Missing required environment variable: FUNCTIONS_SECRET_KEY_NAME`. The default edge runtime needs the functions' environment file `apps/supabase/supabase/functions/.env` (git-ignored), made from the tracked `.env.example`, as CI makes it (see 208-06's deferred-items note); the E2E wrapper serves the functions with its own env file, which is why runs never meet this. The script failed loudly (exit 2, `account-access request-link: status 500`), and its `--teardown` then left nothing (`--check` exit 0). The recipe below creates the file with the suite's project id and removes it afterwards.

## The trial

Script: `trial.sh` (copied to `evidence/206-08-setup-trial.sh`), run as `flock -o "$HOME/.openvaa-e2e-v2.lock" bash trial.sh`. Its output, verbatim except the masked codes:

```text
$ yarn db:seed --template e2e/base --project-id <suite project>
candidates                            49
nominations                           75
Total                                181
$ psql ... count candidates of the suite project
49
$ sed "s/^PUBLIC_PROJECT_ID=.*/PUBLIC_PROJECT_ID=<suite project>/" apps/supabase/supabase/functions/.env.example > apps/supabase/supabase/functions/.env
$ yarn db:stop && PUBLIC_PROJECT_ID=<suite project> openvaa-stack-up
db:stop exit 0
openvaa-stack-up: account-access OPTIONS 200
openvaa-stack-up: identity-callback OPTIONS 200
openvaa-stack-up: send-email OPTIONS 200
openvaa-stack-up exit 0
mailpit before, manual-walk-passwordless: 0
mailpit before, manual-walk-invited: 0
mailpit before, manual-walk-candidate: 0
$ PUBLIC_PROJECT_ID=<suite project> yarn tsx tests/scripts/manual-walk-setup.ts
Removed first: users 0, otherEditorGrants 0, invitations 0, requests 0, nominations 0, candidatesRestored 4

Prepared in project 00000000-0000-0000-0000-0000000000e2. Mail: http://127.0.0.1:54324

| Walk row | What | Candidate | Address | Where |
|---|---|---|---|---|
| code registration, fi | code <code> | test-e2e-base-ca-registration | type manual-walk-code-fi@test.openvaa.local | Mailpit, recipient manual-walk-code-fi@test.openvaa.local, after Continue |
| code registration, en | code <code> | test-e2e-base-ca-recovery | type manual-walk-code-en@test.openvaa.local | Mailpit, recipient manual-walk-code-en@test.openvaa.local, after Continue |
| email registration | invitation, mail sent, slot given back | test-e2e-base-ca-invitation | manual-walk-invited@test.openvaa.local | Mailpit, recipient manual-walk-invited@test.openvaa.local |
| set-password gate, no grant | sign-in mail sent, invitation withdrawn | none | manual-walk-passwordless@test.openvaa.local | Mailpit, recipient manual-walk-passwordless@test.openvaa.local |
| sign-in, profile, answers, preview, log out | editor with no password, terms accepted | test-e2e-base-ca-scan-used | manual-walk-candidate@test.openvaa.local | set it through "Forgot password?"; Mailpit, recipient manual-walk-candidate@test.openvaa.local |

Mailed sign-in and reset mails stay valid for one hour. Finish with --teardown, then --check.
setup exit 0
mailpit after, manual-walk-passwordless: 1
mailpit after, manual-walk-invited: 1
$ the reset request the walk makes for manual-walk-candidate (account-access request-recovery, publishable key)
request-recovery status 200
mailpit after, manual-walk-candidate: 1
$ yarn tsx tests/scripts/manual-walk-setup.ts --check   (before teardown, expected exit 1)
The walk left in project 00000000-0000-0000-0000-0000000000e2: users 3, invitationsUnderPrefix 1, invitationsOnCandidates 3, grantsOnCandidates 1, nominations 0, requests 0, alteredCandidates 4
check exit 1
$ yarn tsx tests/scripts/manual-walk-setup.ts --teardown
Removed from project 00000000-0000-0000-0000-0000000000e2: users 3, otherEditorGrants 0, invitations 2, requests 0, nominations 0, candidatesRestored 4
teardown exit 0
$ yarn tsx tests/scripts/manual-walk-setup.ts --check
Nothing of the walk remains in project 00000000-0000-0000-0000-0000000000e2: users 0, invitationsUnderPrefix 0, invitationsOnCandidates 0, grantsOnCandidates 0, nominations 0, requests 0, alteredCandidates 0
check exit 0
$ yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-000000000001 --check  (refusal)
manual-walk-setup: refusing the default project 00000000-0000-0000-0000-000000000001
exit 2
$ yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-0000000000ff --check  (refusal)
manual-walk-setup: no project 00000000-0000-0000-0000-0000000000ff exists; --project must name an existing project
exit 2
$ rm apps/supabase/supabase/functions/.env && yarn db:stop && openvaa-stack-up   (the shared stack as it was)
db:stop exit 0
openvaa-stack-up: account-access OPTIONS 200
openvaa-stack-up: identity-callback OPTIONS 200
openvaa-stack-up: send-email OPTIONS 200
openvaa-stack-up exit 0
```

## Reading

- Summary printed: the five-row table above (two codes with their candidates, the email invitation, the user with no password, the editor with no password). No mailed URL, session or password is printed; the codes are printed because the walk types them.
- Mailpit counts: `manual-walk-passwordless@…` 0 → **1**, `manual-walk-invited@…` 0 → **1**; the reset request the walk makes for `manual-walk-candidate@…` was answered 200 and its mail arrived (0 → **1**), so the editor with no password can set one through "Forgot password?".
- `--check` before teardown: exit **1** (users 3, invitations, one grant, four altered candidates), which is the guard working.
- `--teardown`: users 3, otherEditorGrants 0, invitations 2, requests 0, nominations 0, candidatesRestored 4; exit 0.
- `--check` after teardown: **exit 0**, every count 0.
- Refusals: `--project` naming the default project → exit 2 "refusing the default project"; naming a project that does not exist → exit 2.
- After: `apps/supabase/supabase/functions/.env` removed, `yarn db:stop`, `openvaa-stack-up` exit 0 (account-access, identity-callback, send-email OPTIONS 200): the shared stack is as it was. The `e2e/base` rows stay in the suite project; the next `data-setup-base` run tears them down and reseeds.

## Static checks

- `yarn typecheck:tests` exit 0 (`tests/tsconfig.json` now includes `scripts/*.ts`)
- `yarn eslint tests/scripts/manual-walk-setup.ts` exit 0; `yarn prettier --check` clean
- `yarn assert:comment-hygiene` 0 violations; `yarn assert:test-keys-scope` 0 findings, self-test passed
- `grep -ciE "console\.(log|info)\(.*(token|password|link)" tests/scripts/manual-walk-setup.ts` → 0
- `yarn vitest run --config tests/vitest.config.ts invitationConstants` 2 passed (the prefix list is unchanged: `manual-walk-` is kept in the script, which refuses to run if it overlaps a suite prefix)
