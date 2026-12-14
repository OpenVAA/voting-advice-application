# Phase 252 Plan 04: cold /results reproduction (in progress)

## Reproduction

Measured 2026-12-14 at HEAD `d7b6b0399`, default project (`00000000-0000-0000-0000-000000000001`) seeded with `yarn db:seed --template default` (one election `db8c197f-…`, constituency `ddfe4e5e-…` used for the located URL). Scripts in the session scratchpad (`repro/run.sh`, `valid.sh`, `data.sh`, `seq.sh`, `browse.mjs`, `valid.mjs`).

Servers, each started fresh for every step and stopped by its own process group:

- (a) dev: `yarn workspace @openvaa/frontend dev` on 5173.
- (b) adapter-node: `yarn build --filter=@openvaa/frontend`, then `PORT=3999 ORIGIN=http://localhost:3999 node --env-file=.env apps/frontend/build`. (A first attempt that sourced `.env` with `set -a; . ./.env` exited at startup, because `.env` holds `<placeholder>` values a shell cannot parse; those eight attempts never reached a server and are not counted.)

The wait for a server is a TCP connect only, so no HTTP request reaches it before the step. After each request: `sleep 3`, `kill -0 <pid>`, `curl /`, and a grep of the server's log for `Cannot use .cookies.set|after the response has been generated|uncaught|Uncaught|triggerUncaughtException`.

### The plan's eight attempts: no crash

| Server | Step | `/results` | `/results?electionId=…&constituencyId=…` | Process after each | Log grep |
|---|---|---|---|---|---|
| dev | 1 curl, no cookie | 307 | 307 | alive, `/` 200 | 0 |
| dev | 2 curl, garbage `sb-127-auth-token` | 307 | 307 | alive, `/` 200 | 0 |
| dev | 3 Chromium, new context | 200 at `/constituencies?electionId=…&next=%2Fresults` | 200 at `/results/<electionId>?…` | alive, `/` 200 | 0 |
| dev | 4 Chromium, garbage cookie | same as 3 | same as 3 | alive, `/` 200 | 0 |
| node | 1 curl, no cookie | 307 | 307 | alive, `/` 200 | 0 |
| node | 2 curl, garbage cookie | 307 | 307 | alive, `/` 200 | 0 |
| node | 3 Chromium, new context | as dev | as dev | alive, `/` 200 | 0 |
| node | 4 Chromium, garbage cookie | as dev | as dev | alive, `/` 200 | 0 |

The garbage cookie (an expired `expires_at`, a garbage refresh token) did make auth-js try a refresh: each such server log carries `AuthApiError: Refresh token is not valid` (status 400, `validation_failed`), and the process survived it. A cookie-less request never reaches a refresh, so the todo's cookie-less reading cannot crash at this HEAD.

### Beyond the plan: a live session whose access token has expired crashes both servers

A garbage token is refused; a real returning user's token is refreshed. So a fifth step used a real session: a confirmed user made through the auth admin API, signed in with a password, its session JSON written into `sb-127-auth-token` (`base64-` + base64url) with `expires_at` an hour in the past, so auth-js refreshes it with a live refresh token. A new user and session for every request.

| Server | Request (live-refresh cookie) | Result |
|---|---|---|
| node | curl `/results`, then Chromium `/results`; then the same for the located URL | 307 with a refreshed `Set-Cookie` and `Cache-Control: private, no-cache, no-store…`; alive |
| dev | the same | the curl requests alive; the **Chromium request to `/results` killed the dev server** (`307 GET /results`, then `SvelteKit error: cookies_set_after_response … at setAll (src/lib/supabase/server.ts:24:20) … at async Promise.all (index 1)`, `triggerUncaughtException`). Not reproduced in 8 more fresh-server browser attempts and 3 more full reruns: a race |
| dev, node | `GET /results/__data.json` (the request a client-side navigation to `/results` makes), warm server | **every attempt kills the process**: dev 2/2 and node 2/2 on the first request (`warm.sh`); dev 4/4 and node 4/4 in `seq.sh`, where the `GET /` sent right after the data request gets `Empty reply from server` and the next `Couldn't connect` |
| dev, node | `GET /en/results/__data.json`, warm server | no crash in 15 attempts per server |

The adapter-node log is the same failure in the production bundle (`instance.js` `event.cookies.set` → `hooks.server.js` `setAll` → `@supabase/ssr` `applyServerStorage` → `GoTrueClient.js` `_notifyAllSubscribers` → `triggerUncaughtException`), and Node exits.

### Mechanism (read from the installed sources, confirmed by the measurements above)

`hooks.server.ts` builds a server client per request. Constructing it registers `onAuthStateChange` listeners (supabase-js's own and `@supabase/ssr`'s), and `onAuthStateChange` starts an un-awaited task that emits the initial session: it loads the session from the cookies and, when `expires_at` has passed, refreshes it. Nothing on a voter route awaits that task, because no voter handler or load reads the session. When the response is generated before the refresh returns, `@supabase/ssr`'s `TOKEN_REFRESHED` listener calls our `setAll`, `event.cookies.set` throws SvelteKit's `cookies_set_after_response` (SvelteKit replaces `cookies.set` and `setHeaders` with throwing stubs once the response is generated), `_notifyAllSubscribers` rethrows it, and the floating task rejects with no handler. A `__data.json` response is generated with no await (the root and `(located)` server loads are synchronous), so the refresh always loses; a full page render awaits several PostgREST reads and usually wins, which is why the todo saw it only sometimes.
