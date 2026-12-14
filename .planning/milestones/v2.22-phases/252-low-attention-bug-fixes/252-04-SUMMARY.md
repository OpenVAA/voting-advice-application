---
phase: 252-low-attention-bug-fixes
plan: 04
subsystem: frontend
tags: [supabase-ssr, cookies, auth-refresh, server-crash, adapter-node]

requires:
  - phase: 252-03
    provides: tests/e2e-runs/251-final as the reference full run (1029/1029)
provides:
  - createSupabaseCookieAdapter.setAll drops a cookie or header write SvelteKit refuses after the response, logs the cookie names once per request at warn, rethrows anything else
  - E2E case 'a data request carrying an expired session leaves the server answering' (cold-entry-dataroot)
affects: [252-06 todo closure, 252-06 full run (+1 test in cold-entry-dataroot)]

tech-stack:
  added: []
  patterns:
    - "a SvelteKit write-after-response error is recognised by name 'SvelteKit error' and the code on its message's first line"

key-files:
  created: []
  modified:
    - apps/frontend/src/lib/supabase/server.ts
    - apps/frontend/src/lib/supabase/server.test.ts
    - tests/tests/specs/voter/cold-entry-dataroot.spec.ts
    - .planning/todos/pending/2026-08-24-cold-results-navigation-crashes-dev-server.md

key-decisions:
  - "The crash reproduces only with a live session whose expires_at has passed, not cookie-less as filed; the fix branch was taken"
  - "The late write is dropped, not made to land: awaiting the session in supabaseHandle would write it in time but adds a session read to every request, a design choice left to the operator"

requirements-completed: [SC-4, SC-6]

duration: about 1 h 30 min wall clock
completed: 2026-12-14
---

# Phase 252 Plan 04: cold /results crash Summary

**A request whose response is generated before the per-request Supabase client's un-awaited session refresh returns no longer ends the Node process: `setAll` drops SvelteKit's write-after-response error and logs the cookie names at warn. Reproduced on the dev server and the adapter-node build, proven by an E2E case that was red first.**

## Branch check (SC6)

After `git fetch`, `git diff HEAD...origin/<b>` over `apps/frontend/src/lib/supabase`, `hooks.server.ts`, `cold-entry-dataroot.spec.ts` and the todo is empty for `feat/voter-production-readiness`, `feat/admin-content-editing`, `akita-ship-wip` and `feat/v2.18-contestant-production`.

## Task Commits

1. **Task 1: reproduce**: `d5405b7a8` (this file's Reproduction section)
2. **Task 2: red test, fix, todo**: `1d252b210` (test), `6f3a77759` (fix), `989c075d7` and `2366f30b6` (todo)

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

## Red, then green

- **E2E.** `tests/e2e-runs/252-04-red` (at `1d252b210`, fix absent): the new case failed `apiRequestContext.get: read ECONNRESET` on `GET /contestant/login`; the dev server log has `cookies_set_after_response … triggerUncaughtException`. The located `/en/results` case failed too, as a casualty of the dead server (it ran in parallel). 2 failed, 4 passed.
- **Unit.** The `server.test.ts` cases written before the fix: three red (`cookies.set` refusal, `setHeaders` refusal, one warn per request), the rethrow case green, as it should be at HEAD. After: 39/39 in `lib/supabase`.
- **Servers, after the fix.** `seq.sh` with the fixed tree: dev 2/2 and adapter-node 2/2 answer `GET /` 200 twice after the data request, and each logs `Auth cookies arrived after the response was generated and were not written.` with `{ cookies: [ 'sb-127-auth-token' ] }`, no value.

## The E2E case

`a data request carrying an expired session leaves the server answering` (project `cold-entry-dataroot`): a run-scoped user with no grants (`cold-entry-expired-<tag>@test.openvaa.local`, removed in `finally`; earlier runs' leftovers are removed by prefix first), a password sign-in, the session written into the cookie as `@supabase/ssr` stores it with `expires_at` an hour back. `GET /results/__data.json` must answer 200; then `GET /contestant/login` with a second such session must answer below 400 and carry a `Set-Cookie` for the derived cookie name, which proves the server reads the cookie the case writes (a wrong name would pass vacuously); then `GET /` must answer 200. The second sign-in between the requests is what gives the late write time to land first; no timeout is used.

## Gates

`yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. Frontend `test:unit`: 455 files, 12214 passed, 33 skipped. `yarn typecheck:tests` clean. ESLint and Prettier clean on the touched files.

## Targeted E2E (against tests/e2e-runs/251-final)

| Run dir | Project | wrapper-exit | Result | Delta | Title pins |
|---|---|---|---|---|---|
| 252-04-cold-entry-dataroot | cold-entry-dataroot (+data-setup-base, teardown) | 0 | 6/6 passed (4 in the project), restore ok | +1 | the three 251-final titles identical; new: `a data request carrying an expired session leaves the server answering` |
| 252-04-cold-entry-dataroot-contestant | cold-entry-dataroot-contestant (+setup chain) | 0 | 5/5 passed (1 in the project), restore ok | 0 | identical |

No void marker in any run. The plan's separate `252-04-green` run was not made: the `252-04-cold-entry-dataroot` run is the same project at the same tree and is the green run. The green dev-server log carries the warn line once.

## Deviations from Plan

**1. [Rule 1 - Bug] The trigger is an expired session, not a missing one.** The plan's eight attempts (cookie-less and garbage cookie) all survived. A fifth step with a real session whose `expires_at` had passed crashed the dev server once in a browser, and `GET /results/__data.json` crashed both servers on every warm attempt. The E2E case uses that request and that cookie rather than a cold browser navigation, because only it is deterministic.

**2. The case's second request is the contestant login page**, outside the voter routes, as the non-vacuity check described above. It needs no stored session and stays in the voter project.

**3. `/en/results/__data.json` did not crash in 15 attempts per server**, against every attempt on `/results/__data.json`. Not explained; the case uses the unprefixed path, which is what a base-locale client navigation requests.

## Known residue

A refresh that lands late is lost: the auth service rotated the token, the browser keeps the old cookie, and the service accepts it again only within its reuse interval. Recorded in the todo; not changed here.

## Known Stubs

None.

## Threat Flags

None: T-252-07 is mitigated (a late write no longer ends the process) and T-252-08 (names only in the log) is asserted by the unit test.

## Self-Check: PASSED
