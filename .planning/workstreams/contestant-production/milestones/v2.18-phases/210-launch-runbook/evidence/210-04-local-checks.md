# 210-04 local checks: the todo's checks 2 and 3, and the maintenance page in server-rendered HTML

- Date: 2026-12-08, 22:39Z to 22:53Z (2026-12-09 local time)
- HEAD: `ff5d007095c6cc2ade47598a1854a33aceeefbbb` (`docs(210-03): complete the Contestant App launch runbook plan`)
- Host: the macOS workstation, no `flock`. Before each observation `pgrep -fl 'e2e-run.sh|playwright test'` printed
  nothing (`pgrep_exit=1`), and port 5173 had no listener. The shared local stack (`openvaa-local`) was up.
- No `.env` file and no environment of the edge runtime was read. Every exit status was read on its own line.

## Check 2: the function secret unset answers `500 configuration`

The command, as run (the random suffix is generated in the shell and sent as a header on standard input):

```bash
NONCE=$(openssl rand -hex 8)
printf 'x-identity-callback-secret: wrong-%s\n' "$NONCE" \
  | curl -sS -m 20 -o c2.json -w '%{http_code}' -X POST \
    -H 'Content-Type: application/json' -H @- --data '{}' \
    http://127.0.0.1:54321/functions/v1/identity-callback > c2.code
echo "curl_exit=$?"
docker logs --since 2m supabase_edge_runtime_openvaa-local > c2.log 2>&1
echo "logs_exit=$?"
grep -c IDENTITY_CALLBACK_SERVER_SECRET c2.log
```

```text
curl_exit=0
CHECK2_STATUS=401
CHECK2_RESULT=refused
logs_exit=0
CHECK2_LOG_NAMES_VARIABLE=0
```

The local edge runtime answered `401 refused`: it carries a value of `IDENTITY_CALLBACK_SERVER_SECRET`, so the request
was refused at the credential check, before any configuration failure could arise, and the log names nothing. As the plan
directs, where the value comes from was not looked for. The observation of `500 {"result":"configuration"}` is therefore
not made locally, and check 2 rests on its unit test and the code below.

The unit test, as run:

```bash
yarn workspace @openvaa/supabase vitest run \
  supabase/functions/identity-callback/serverCredential.test.ts --reporter=verbose
echo "c2unitv_exit=$?"
```

```text
c2unitv_exit=0
Test Files  1 passed (1)
Tests  18 passed (18)
✓ presentsServerCredential > refuses a missing header before the configured secret is consulted
✓ presentsServerCredential > refuses an absent header before the configured secret is consulted
✓ presentsServerCredential > refuses an empty header before the configured secret is consulted
✓ presentsServerCredential > throws ERR_ENV_UNCONFIGURED naming the variable when the secret is unset
✓ presentsServerCredential > throws ERR_ENV_UNCONFIGURED naming the variable when the secret is empty
CHECK2_UNIT=pass
```

The code path the test pins, in `apps/supabase/supabase/functions/identity-callback/index.ts`: step 0 calls
`presentsServerCredential` with the header and `Deno.env.get('IDENTITY_CALLBACK_SERVER_SECRET')` ("an unset secret
throws and is answered as `configuration`, never as an open door"); the catch arm logs the `ERR_ENV_UNCONFIGURED`
throw, whose `variable` is `IDENTITY_CALLBACK_SERVER_SECRET`, and answers `configuration` (500) when
`isConfigurationFailure(e)` reads that code.

Conclusion: the deployed behaviour of check 2 (`500 {"result":"configuration"}` and the variable named in the log) is
established by the unit test and the code, not by a local request, because the local runtime holds a secret. A local
`401 refused` to a wrong header shows the refusal half of step 0 on the running function.

## Check 3: superseded by the start-up rule

The todo's check 3 ("with the frontend variable unset, a bank sign-in ends on the provider's error screen with
`configuration_error`") cannot happen any more. With an identity provider configured, the frontend server refuses to
start without `IDENTITY_CALLBACK_SERVER_SECRET`: `init` in `apps/frontend/src/hooks.server.ts` computes
`missingRequiredEnv({ ...privateEnv, ...publicEnv })` and throws
`Required environment variables are unset or invalid: <names>` when it is not empty (production only, not in development
or during the build), and `apps/frontend/src/lib/server/startup/requiredEnv.ts` lists the secret as required once
`PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` is set. A deployed task that cannot start is rolled back by the ECS circuit breaker
(rehearsed on staging on 2026-11-13).

The unit test, as run:

```bash
cd apps/frontend
npx vitest run src/lib/server/startup/requiredEnv.test.ts --reporter=verbose
echo "c3unitv_exit=$?"
```

```text
c3unitv_exit=0
Test Files  1 passed (1)
Tests  32 passed (32)
✓ missingRequiredEnv > reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up and the secret is absent
✓ missingRequiredEnv > reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up and the secret is empty
✓ missingRequiredEnv > reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up and the secret is only spaces
✓ missingRequiredEnv > reports nothing for identity-provider sign-in when a provider is set up with the secret
CHECK3_UNIT=pass
CHECK3=superseded-by-start-up-rule
```

The case that pins it: "reports IDENTITY_CALLBACK_SERVER_SECRET when an identity provider is set up and the secret is
%s" (absent, empty, only spaces).

## A4: the maintenance page in the server-rendered HTML

The observation script (in the session's scratch directory, not committed) did, in order, with
`PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGDATABASE=postgres` and the local stack's well-known default password
exported in the shell beforehand, and `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001` (the local default
project). A trap set `underMaintenance=false` on every exit.

```bash
psql -X -f infra/scripts/contestant-access.sql                                    # read
CONTESTANT_ACCESS_SET=underMaintenance=true psql -X -f infra/scripts/contestant-access.sql
FRONTEND_PORT=5173 yarn workspace @openvaa/frontend dev &                         # background
curl -s -m 5 -o /dev/null -w '%{http_code}' http://localhost:5173/api/health      # until 200
curl -sS -L --max-redirs 5 -m 120 -o en-on.html -w '%{http_code} %{url_effective}\n' http://localhost:5173/en
curl -sS -L --max-redirs 5 -m 120 -o login-on.html -w '%{http_code} %{url_effective}\n' \
  http://localhost:5173/en/contestant/login
CONTESTANT_ACCESS_SET=underMaintenance=false psql -X -f infra/scripts/contestant-access.sql
curl -sS -L --max-redirs 5 -m 120 -o en-off.html -w '%{http_code} %{url_effective}\n' http://localhost:5173/en
# stop the dev server, then read again
psql -X -f infra/scripts/contestant-access.sql
```

Three attempts did not start a usable server and are not evidence of the page: the first two answered `/api/health` with
500, the server's own errors naming `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and then the Supabase URL as unset (the dev server's
environment lacked both; the root `.env` was not read to find out why). The fourth attempt gave the dev server the local
stack's own public values in its environment, the `PUBLISHABLE_KEY` and `API_URL` lines of
`yarn supabase status -o env` (run in `apps/supabase`, captured into the shell without printing). The third attempt read
`/en` without following redirects and got `307` (`/en` redirects to `/`, English being the base locale); its
`A4_TITLE_IN_SSR=no` is discarded. The fourth attempt, redirects followed:

```text
read_before_exit=0           under_maintenance=false source=stored   open_for_voters=true
set_on_exit=0                after_under_maintenance=true source=stored   changed=yes
health_ok=yes after=4s
curl_on_exit=0 status=200 http://localhost:5173/
title_on=<title>Election Compass</title>
curl_login_on_exit=0 status=200 http://localhost:5173/contestant/login
title_login_on=<title>Election Compass</title>
set_off_exit=0               after_under_maintenance=false source=stored  changed=yes
curl_off_exit=0 status=200 http://localhost:5173/
title_off=<title>Election Compass</title>
port_listeners_after_stop=0
read_final_exit=0            under_maintenance=false source=stored
```

```text
A4_TITLE_IN_SSR=no
A4_TITLE_AFTER_OFF=absent
A4_SETTINGS_IN_SSR=yes
A4_OPEN_FOR_VOTERS=true
```

The document title the server renders does not carry the maintenance suffix (" – Under Maintenance"), on `/en` or on the
sign-in page, while the project is under maintenance: the browser adds it after hydration. What the server-rendered HTML
does carry is the settings response it fetched for the page, embedded as a `data-sveltekit-fetched` script whose body is
escaped JSON: `{\"settings\":{\"access\": {\"underMaintenance\": true}, …` while on (on `/en` and on the sign-in page), and
`{\"underMaintenance\": false}` after the switch was set off.

Conclusion for the sitting: the title cannot be read over HTTPS; the embedded settings can. `210-session.sh` step 1
therefore reads `underMaintenance` from the page's embedded settings (`true`, `false`, or `absent` when the page carries
none), and says so in its header. A project closed to voters answers an anonymous visitor through
`get_public_app_settings` without `underMaintenance`, so its sign-in page is expected to carry `absent`; that case was not
observable locally (the local default project is open to voters) and is first observed in the sitting when staging is
closed.

## The local settings row put back

The set wrote an `access` member (`{"underMaintenance": false}` after the switch off) that the seeded row of the default
project does not hold. It was removed, so the row is again exactly the seeded one, and read back:

```bash
psql -X -A -t -v ON_ERROR_STOP=1 -c "update public.app_settings set settings = settings - 'access' \
  where project_id = '00000000-0000-0000-0000-000000000001' \
  and settings -> 'access' = '{\"underMaintenance\": false}'::jsonb returning settings::text"
echo "remove_access_exit=$?"
PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001 psql -X -f infra/scripts/contestant-access.sql
echo "final_read_exit=$?"
```

```text
{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}
UPDATE 1
remove_access_exit=0
contestant_app=true source=default
contestant_editing=open source=default
under_maintenance=false source=default
candidate_registration_modes=email,code source=stored
open_for_voters=true
final_read_exit=0
LOCAL_UNDER_MAINTENANCE_AFTER=false source=default
```
