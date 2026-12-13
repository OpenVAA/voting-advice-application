# 207-07 local dry run of the candidate load test

Local stack only (Supabase `http://127.0.0.1:54321`, a dev server of this checkout), 2026-12-06, script at `650f461ac`.
No hosted system was contacted. **The local stack enforces no Auth rate limit, so this run proves the script's
correctness and says nothing about capacity or about the hosted sign-in budget.**

## Commands

Under `flock "$HOME/.openvaa-e2e-v2.lock"`, after `openvaa-stack-up`, following the README's local block, with a
100-candidate template (`$S/load-100.ts`: `{ ...loadTemplate, candidates: { count: 100 }, nominations: { count: 100 } }`)
and `S=$(mktemp -d)` (mode 700, outside the repository):

```bash
L=<fresh uuid>
export LOAD_CANDIDATE_PASSWORD=<openssl rand -base64 24>
yarn workspace @openvaa/dev-seed load-accounts ensure-project --project-id $L                 # project_ensured=<L>
yarn db:seed --template "$S/load-100.ts" --project-id $L                                      # exit 0, 100 candidates, 100 nominations, Portraits uploaded: 0
yarn workspace @openvaa/dev-seed load-accounts create --project-id $L --count 60 --out "$S/accounts.json"   # accounts_created=60
yarn workspace @openvaa/dev-seed load-accounts create --project-id $L --count 10 --offset 60 \
  --prefix load-207-lk- --link-tokens --out "$S/links.json"                                     # accounts_created=10, link_tokens=10
FRONTEND_PORT=5275 PUBLIC_PROJECT_ID=$L ANALYTICS_PROVIDER=log \
  __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal \
  yarn workspace @openvaa/frontend dev --host 0.0.0.0 > "$S/dev.log" 2>&1 &
SUPABASE_PUBLISHABLE_KEY=<local publishable key> infra/scripts/load-check/candidate-load-check.sh \
  --base-url http://host.docker.internal:5275 --supabase-url http://host.docker.internal:54321 \
  --accounts "$S/accounts.json" --steps 2,4 --step-seconds 60 --max-rate 5 --questions 5 --think-seconds 5 \
  --out "$S/run-final"
SUPABASE_PUBLISHABLE_KEY=<local publishable key> infra/scripts/load-check/candidate-load-check.sh \
  --base-url http://host.docker.internal:5275 --supabase-url http://host.docker.internal:54321 \
  --accounts "$S/links.json" --first-sign-in --steps 2 --step-seconds 30 --max-rate 5 --questions 5 --think-seconds 5 \
  --out "$S/run-first"                                                                          # LOAD_CANDIDATE_PASSWORD unset
```

## The first attempt, and the fix

The first run of `8b653a31e` printed `k6_exit=99`, `signin_success=0.0000` and `error_rate=0.0000` at both steps:
every sign-in post was answered **200**, not 303. A curl of the form action from the host showed the same 200 with the
session cookie set. k6 sends no `Accept` header, and SvelteKit negotiates `*/*` toward `application/json`, the reply an
enhanced form receives; a browser without script sends `Accept: text/html` and gets the action's 303. The script now
sends `Accept: text/html` on both sign-in posts (`650f461ac`), and the README says so. The accounts were recreated
with a fresh password before the runs below (`accounts_removed=71`, then the two `create` calls again).

## Password sign-in run (`run-final`)

```text
wrapper_exit=0
k6_exit=0
step=1 rate_per_min=2 signed_in_sessions=2 signin_p95_ms=116.8 save_p95_ms=16.7 page_p95_ms=69.3 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=2 rate_per_min=4 signed_in_sessions=5 signin_p95_ms=117.7 save_p95_ms=10.9 page_p95_ms=63.1 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
figure_sessions_per_minute=4
figure_step=2
figure_meets_assumed_peak=no
assumed_candidates=5000
assumed_first_hour_share=0.2
assumed_peak_factor=3
assumed_peak_per_minute=50
session_questions=5
session_think_seconds=5
session_autosaves=3
session_first_sign_in=no
```

Per-kind request counts from `summary.json` (`summaryTrendStats` includes `count`):

| Kind | Step 1 (2 sessions) | Step 2 (5 sessions) | Per session | Expected per session from the shape |
| --- | --- | --- | --- | --- |
| `signin` (form post, 303) | 2 | 5 | 1 | 1 |
| `entry` (sign-in page) | 2 | 5 | 1 | 1 |
| `read` (Supabase reads) | 24 | 60 | 12 | 5 anonymous + 5 as the user + `get_entity_user_data` + `get_entity_notices` = 12 |
| `page` (`__data.json`) | 20 | 50 | 10 | home 2 + profile 2 + questions overview 1 + **5 moves × 1** = 10 |
| `save` (`upsert_answers`) | 20 | 50 | 10 | 3 autosaves + 2 profile saves + **5 moves × 1** = 10 |

`iterations=7`, `http_reqs=238` (34 a session), `http_req_failed` 0 of 238: every sign-in answered 303, every save
200, no `changed` refusal (`save_changed` 0 at both steps). The `__data.json` count per move seen by k6 is 1, every one
with `x-sveltekit-invalidated=0001100`, equal to the shape file's `dataJsonPerMove = 1` and
`invalidatedDataJsonPerMove = 1`.

## First sign-in run (`run-first`, `--first-sign-in`, 10 link-token accounts)

```text
wrapper_exit=0
k6_exit=0
step=1 rate_per_min=2 signed_in_sessions=2 signin_p95_ms=69.2 save_p95_ms=12.2 page_p95_ms=61.4 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
figure_sessions_per_minute=2
figure_step=1
figure_meets_assumed_peak=no
assumed_candidates=5000
assumed_first_hour_share=0.2
assumed_peak_factor=3
assumed_peak_per_minute=50
session_questions=5
session_think_seconds=5
session_autosaves=3
session_first_sign_in=yes
```

`iterations=2`, `http_reqs=68`, 0 failed; `page` 20, `save` 20, `read` 24, `signin` 2: the same shape after a
`POST /auth/confirm` of `token_hash` and `type`, which answered 303 with the session cookie.

## Settled assumptions

- **RESEARCH A2 (cookie format): confirmed.** The session cookie is `sb-127-auth-token` locally, its value
  `base64-` followed by base64url JSON holding `access_token`; the token decoded in k6 was accepted by PostgREST for
  every RPC. Locally the cookie came as one piece; the `.0`/`.1` chunk path is coded and was not exercised (a staging
  token's length decides it).
- **RESEARCH A10 (form-action origin under the dev server): confirmed.** `Origin: http://host.docker.internal:5275`
  passes SvelteKit's check with the dev server on `--host 0.0.0.0` and
  `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal`; no `ORIGIN` was needed.

## Frontend log

`grep -c 'Contestant sign-in failed:' "$S/dev.log"` read **1** before the two runs above and **1** after them: the one
line is a hand-made curl post during the diagnosis whose password carried a trailing newline
(`Invalid login credentials`). The two runs added **0**.

## Teardown

```text
accounts_removed=70
Teardown complete: 235 rows deleted, 0 storage objects removed. (Project <L>, not reopened)
settings_dropped=1
project_dropped=1
clean_users=0
clean_candidates=0
clean_project=0          (verify-clean exit 0)
psql: projects where id = <L> -> 0; auth.users like 'load-207-%' -> 0; candidates like 'load_%' -> 0
```

The dev server was stopped (`curl` exit 7), `$S` was removed with the accounts files in it, the password was unset,
and `git status --porcelain` printed nothing.
