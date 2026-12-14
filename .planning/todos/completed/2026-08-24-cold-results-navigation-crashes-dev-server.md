---
created: 2026-08-24T10:20:00.000Z
title: Cold direct navigation to /results crashes the dev server
area: frontend
priority: high
files:
  - apps/frontend/src/lib/supabase/server.ts
  - apps/frontend/src/hooks.server.ts
tags: [voter, frontend, bug]
keywords: [dev-server-crash, cookies, supabase-ssr, cold-navigation, auth-refresh]
resolves_phase: 252
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "bug"
  size: S
  prod_risk: H
  user_visible: yes
  needs_decision: no
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Per-request client work (157.2) may have fixed; reproduce first - a crash in prod node would be severe"
---

## Problem

Navigating **directly** to `http://localhost:5173/results` in a browser with no prior
session kills the Vite dev server outright with an uncaught promise rejection:

```
Error: Cannot use `cookies.set(...)` after the response has been generated
    at event2.cookies.set (@sveltejs/kit/src/runtime/server/respond.js:551:15)
    at eval (apps/frontend/src/lib/supabase/server.ts:12:25)
    at Array.forEach (<anonymous>)
    at setAll (apps/frontend/src/lib/supabase/server.ts:11:22)
    at applyServerStorage (@supabase/ssr/dist/main/cookies.js:334:11)
    at async Object.callback (@supabase/ssr/dist/main/createServerClient.js:59:13)
    at async GoTrueClient.js:2190:21
    at async SupabaseAuthClient._notifyAllSubscribers (GoTrueClient.js:2196:13)
node:internal/process/promises:394
    triggerUncaughtException(err, true /* fromPromise */);
```

The process exits — this is not a logged warning, it takes the whole dev server down.

## Reproduction (measured 2026-08-24, HEAD `e74ae377e`)

1. `yarn db:reset-with-data`
2. `cd apps/frontend && yarn dev` (fresh server, no prior requests)
3. In a browser with **no** cookies for `localhost:5173`, navigate straight to
   `http://localhost:5173/results`
4. The page shows a browser error page; the dev server process has exited

Navigating to `/` first and clicking through (`/` → `/intro` → `/constituencies` →
`/questions` → `/results?electionId=…&constituencyId=…`) does **not** crash — the
session cookie is established on the earlier requests, so `setAll` is never called
after the response has been generated.

## Mechanism (hypothesis — NOT yet confirmed)

`createSupabaseServerClient` (`apps/frontend/src/lib/supabase/server.ts:10-20`) hands
`@supabase/ssr` a `setAll` that calls `event.cookies.set(...)` unconditionally.
`GoTrueClient._notifyAllSubscribers` fires that callback **asynchronously**, so on a
route where the auth refresh resolves after the response has been flushed, SvelteKit
throws — and because the call originates inside an unawaited `Promise.all` in auth-js,
nothing catches it.

Suspected fix shape: guard `setAll` so it no-ops once the response is sent (or wrap the
`event.cookies.set` call in a try/catch that logs), rather than letting an async auth
refresh take the process down. **Not verified** — treat as a starting point, not a
diagnosis. Per `feedback_flag_unverified_root_cause`, re-test in isolation before acting.

## Why it is filed rather than fixed

Surfaced during Phase 145's discussion (`145-DISCUSSION-POINTS.md` M-14 / D-07) while
verifying the default seed template in the running app. It has no connection to seed
data — it reproduces on any cold session-less hit to a `(voters)/(located)` route — and
Phase 145's boundary is `packages/dev-seed`. Fixing an `apps/frontend` server-lifecycle
bug there would widen the phase past what its plans can verify.

Worth noting this is a first-run developer-experience defect on the same path Phase 145
exists to repair, so the two are worth mentioning together in any DX write-up.

## Carried forward — this is the standing filing of record (D-07)

Phase 145 closed **without** fixing this, deliberately, and this todo is what carries it
rather than letting it be forgotten. Confirmed at that phase's close (2026-08-24, HEAD
`8372d0dff`):

- **Still unfixed.** Nothing in Phase 145 touched `apps/frontend`; the phase's whole
  product diff is inside `packages/dev-seed`.
- **It did not affect the phase's own measurements.** Every app-level observation in
  Phase 145 was taken through the **warm** voter journey (`/` → intro → constituencies →
  questions → results), where the session cookie is established on the earlier requests
  and `setAll` is therefore never called after the response has been generated. The cold
  path this todo describes was never on the measured route.
- **It did not affect the cardinal E2E gate.** `yarn test:e2e` at that HEAD ran **135
  passed · 0 failed · 0 flaky · 0 skipped · 0 did-not-run** against a fresh dev server
  that stayed up for the whole 11.5-minute run — the suite's fixtures walk the warm path
  too, so nothing in the gate exercises the crash.
- **Named as residue** in
  `.planning/phases/145-default-seed-template-repair/145-NEGATIVE-CONTROL-LEDGER.md`
  § Residue, so the ledger's account of what the phase left behind points here by
  filename.

**Belongs to:** an `apps/frontend` server-lifecycle / hooks phase. The hypothesis in
§ Mechanism above is still **unconfirmed** and must be re-tested in isolation before any
fix is designed on top of it.

## Reproduction by phase 252 (2026-12-14)

Measured at HEAD `d7b6b0399` against a fresh `vite dev` and a fresh adapter-node build (`node --env-file=.env apps/frontend/build`), default template in the default project. Full table: `.planning/workstreams/test-speed-debt/phases/252-low-attention-bug-fixes/252-04-SUMMARY.md` § Reproduction.

- **Cookie-less, as filed: no crash.** `/results` and the located `/results?electionId=…&constituencyId=…`, by curl and in a new Chromium context, each on a cold server: all eight attempts left both servers running; a garbage `sb-127-auth-token` too (auth-js logs `Refresh token is not valid` and carries on). A request with no session cookie never refreshes, so it cannot reach the late write.
- **A live session with an expired `expires_at`: crash, on both servers.** The per-request client starts an un-awaited initial-session load at construction; it refreshes the expired session and `@supabase/ssr` calls `setAll`. On a request whose response is generated first, `event.cookies.set` throws `cookies_set_after_response`, the floating promise rejects unhandled and Node exits. `GET /results/__data.json` (a client-side navigation's data request) did it on every warm-server attempt (dev 6/6, adapter-node 7/7; the one dev survivor was the first request to a server still compiling the route); a full document request only sometimes (1 of 15 browser attempts on dev, 0 of 2 on adapter-node). So the hypothesis in § Mechanism was right; the trigger is an expired session, not a missing one.

**Fixed** in `6f3a77759`: `createSupabaseCookieAdapter`'s `setAll` drops exactly SvelteKit's `cookies_set_after_response` / `set_headers_after_response` errors, logs the cookie names (never values) once per request at warn, and rethrows anything else. The E2E case `a data request carrying an expired session leaves the server answering` (`cold-entry-dataroot.spec.ts`, `1d252b210`) was red at HEAD (`tests/e2e-runs/252-04-red`: the dev server died, ECONNRESET) and is green after (`tests/e2e-runs/252-04-cold-entry-dataroot`). After the fix both servers survive 2/2 attempts each and log the warn line.

Ready to close as done.

Left over, not part of this fix: a refresh that lands late is still lost. The refresh rotated the token at the auth service, but the browser keeps the old cookie, which the service accepts again only inside its reuse interval. Awaiting the session in `supabaseHandle` before `resolve` would write it in time at the cost of a session read on every request; that is a design choice, not taken here.

## Resolution (phase 252, 2026-12-14)

252-04, fixed. Reproduction `d5405b7a8`, test `1d252b210`, fix `6f3a77759`, todo `989c075d7` and `2366f30b6`. The trigger was an expired session, not a missing one; see the reproduction section above. `createSupabaseCookieAdapter`'s `setAll` (`apps/frontend/src/lib/supabase/server.ts`) drops only SvelteKit's after-response cookie and header errors, logs the cookie names at warn and rethrows anything else.

Red, then green: `a data request carrying an expired session leaves the server answering` (`cold-entry-dataroot.spec.ts`) was red at HEAD (`tests/e2e-runs/252-04-red`, the dev server died) and green after (`tests/e2e-runs/252-04-cold-entry-dataroot`) and in the phase's full run `tests/e2e-runs/252-final-2`.

The lost late refresh is filed as [[2026-12-14-expired-session-refresh-lost-after-response]].
