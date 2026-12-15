---
phase: 254-milestone-code-debt
plan: 11
subsystem: frontend
tags: [auth, supabase-ssr, session, hooks, cookies]
requires:
  - phase: 254-10
    provides: the running E2E expectation (1034 tests, 139 projects, deltas 0)
provides:
  - "supabaseHandle awaits supabase.auth.getSession() before resolve, so an expired session's refresh writes its cookies on the request's own response"
  - "supabaseHandle is exported from hooks.server.ts and covered by unit cases with the real server client"
  - "the cold-entry expired-session E2E case asserts the refreshed cookie on the data response and that the refreshed session is signed in"
affects: [254-13]
tech-stack:
  added: []
  patterns: [await the client's own session read before resolve; the late-write swallow kept as a backstop]
key-files:
  created: []
  modified:
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/hooks.server.test.ts
    - apps/frontend/src/lib/supabase/server.ts
    - tests/tests/specs/voter/cold-entry-dataroot.spec.ts
    - .planning/todos/pending/2026-12-14-expired-session-refresh-lost-after-response.md
key-decisions:
  - "The handle awaits getSession(), not safeGetSession: a cookie read with no network call without a session cookie, and no getUser() round trip on any request"
  - "A rejected session read is logged at warn and the request continues signed out"
  - "The unit cases drive the real createSupabaseServerClient through the real cookie adapter, replacing only the URL and key (a constants mock) and the global fetch, so the order of the cookie write and resolve is measured on the installed @supabase/ssr and auth-js; this needs no import of @supabase/* or #lib/supabase in the test, so the adapter-boundary allowlist is unchanged"
  - "The E2E case keeps its title (delta 0) and gains the set-cookie and signed-in assertions"
requirements-completed: [SC-4, SC-6]
metrics:
  started: 2026-12-15T02:00Z
  completed: 2026-12-15
---

# Phase 254 Plan 11: WR-02, the session awaited before resolve Summary

**`supabaseHandle` now awaits `supabase.auth.getSession()` before `resolve`, inside a try that logs at `warn` and lets the request continue signed out. An expired session's refresh therefore writes its cookies on the request's own response, on every route, whether or not the route's loads read the session. A request without a session cookie makes no auth request. The write-after-response swallow in the cookie adapter stays as a backstop, and its comment says so. Four unit cases cover the handle; two were red first. The cold-entry expired-session E2E case now asserts the refreshed cookie on the `/results` data response: it was red against the old handle and is green with the fix. `254-11-perm-closed-project` is 1034/1034 in 139 projects, with zero deltas and the same test identities as `253-final`.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | the handle awaits the session; unit cases red first | `88af2768a` (red: the cases, and `supabaseHandle` exported), `4cfccfb80` (the fix, the TSDoc and the backstop comment) |
| 2 | the cold-entry E2E asserts the refreshed cookie | `5a7c1d868` (spec); runs `254-11-cold-entry-red` and `254-11-cold-entry-green` |
| 3 | the full chain, and the todo | `39290220b` (todo resolution); run `254-11-perm-closed-project` |

## Why awaiting getSession() puts the refresh on the response

In the installed versions:
- `@supabase/ssr` 0.12.7 builds the server client with `skipAutoInitialize: true`. It writes cookies from an `onAuthStateChange` listener on `TOKEN_REFRESHED` (and the other session events) through `applyServerStorage`, which calls the adapter's `setAll`.
- Registering that listener starts the initial-session load, which nobody awaits.
- In `@supabase/auth-js` 2.119.2, `getSession()` runs `__loadSession`. That function refreshes a session only when its `expires_at` has passed, and returns early with no network call when storage holds no session.
- `_callRefreshToken` awaits the `TOKEN_REFRESHED` notification, and so the listener's `setAll`, before it resolves its result. It also shares one deferred among concurrent callers. So the handle's awaited read and the client's own initial-session load share one refresh, and the cookies are written before the await returns.

`createSafeGetSession` is unchanged. The gate and the loads call it after the handle's read. Its first `getSession()` now finds the refreshed session in storage, and its `getUser()` memo is keyed on that token as before.

## Red, then green

**Unit** (`apps/frontend/src/hooks.server.test.ts`, `describe('supabaseHandle')`). The cases use the real `createSupabaseServerClient` and the real cookie adapter. The test mocks `#lib/utils/constants.ts` for the project URL and publishable key, and stubs the global `fetch`.

| Case | Red at `88af2768a` (export only, no read) | Green at `4cfccfb80` |
|------|------------------------------------------|----------------------|
| writes the refreshed cookie of an expired session before it resolves the request | failed: `fetch` called 0 times by the time the handle returned (`resolve` ran first) | passes: one refresh request, order `set sb-127-auth-token`, then `resolve` |
| makes no auth request and writes no cookie for a request without a session cookie | passes (property of the library, kept as a guard) | passes |
| logs at warn and resolves the request, signed out, when reading the session fails | failed: `getSession` called 0 times | passes |
| attaches the client and safeGetSession to locals before it resolves the request | passes | passes |

- The frontend unit suite has 459 files passed and 1 skipped, and 12259 tests passed and 33 skipped. That is 254-10's 12255 plus these four cases.
- `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings.
- `yarn lint:check` exits 0. Its gates include `assert:no-session-in-loads` and `assert:cookie-names`.
- `yarn format:check` is clean.
- `yarn typecheck:tests` exits 0.
- `yarn build` is green.

**E2E** (`cold-entry-dataroot`, the test `a data request carrying an expired session leaves the server answering`, title kept). After the `/results/__data.json` request with an expired session, the test now asserts three things:
- the response's `set-cookie` carries the session cookie (`set-cookie of the data response carries the refreshed session cookie`);
- the value differs from the one sent;
- a follow-up `GET /contestant/login` carrying the refreshed cookie is redirected (3xx), so the refreshed session is signed in. The entry-route gate redirects only a caller with a verified session.

The docblock section "A returning visitor's expired session" was rewritten to say what is now asserted.

| Run | Tree | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Counted |
|-----|------|------|------|-------|--------|--------|-------|---------|-------------|---------|
| `254-11-cold-entry-red` | the old handle (`88af2768a`'s `hooks.server.ts`) in the working tree, spec uncommitted | 1 | no | 7 | 6 | 1 | 0 | 0 | 0 | red proof |
| `254-11-cold-entry-green` | `5a7c1d868`, clean | 0 | no | 7 | 7 | 0 | 0 | 0 | 0 | yes |

- The red run's single failure is the expired-session test, on `set-cookie of the data response carries the refreshed session cookie`. The plan's red verify, read from `results.json`, prints OK. The run's `devserver.log` holds the backstop's `Auth cookies arrived after the response was generated and were not written.` once; the green run's holds none.

## Full chain (D-15, D-16, D-16a)

`hooks.server.ts` serves every request, so the targeted run is `perm-closed-project`, whose chain holds all 139 projects.

| Run | Head | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Duration |
|-----|------|------|------|-------|--------|--------|-------|---------|-------------|----------|
| `254-11-perm-closed-project` | `5a7c1d868` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 52.3 min wall (02:21:32Z to 03:13:50Z), Playwright 3103 s; restore ok |

- Compared with the earlier chain runs on this host: 254-06 took 54.6 min, 254-07 55.8 min (Playwright 3307 s), 254-08 53.0 min, and 254-10-4 51.6 min (Playwright 3096 s). This run's 3103 s is +0.2 % on 254-10-4, so no per-request cost shows.
- **Deltas against `253-final` plus the zero deltas of 254-01 to 254-10:**
  - 139 projects in each run, every project's total equal: **delta 0**.
  - Test identities (project, file, suite path, title) from `results.json` are 1034 in each run, each test with exactly one result, and the sorted lists are equal: **no title pin changed**. The extended test keeps its title, `cold-entry-dataroot › a data request carrying an expired session leaves the server answering`.
  - The running expectation stays at 1034 tests in 139 projects.
- The run's `idp-functions.log` holds no `ETIMEDOUT`. Its `devserver.log` holds no backstop warn, where `253-final`, `254-08-perm-closed-project` and `254-10-perm-closed-project-4` hold one each (the cold-entry case).
- D-16a over `254-11-cold-entry-green*` and `254-11-perm-closed-project*` prints OK (2 counted directories).

## Cost (T-254-24)

A micro-benchmark of the real `@supabase/ssr` server client with no session cookie and a `fetch` that throws if called ran 20 000 requests after a 2 000-request warm-up, in three rounds:
- client construction alone: 34.6, 25.5 and 25.3 µs per request;
- construction plus the awaited `getSession()`: 25.2, 24.3 and 24.9 µs.

The difference is within noise. With no cookie the read makes no network call, and it only joins the initial-session load the client starts anyway. The chain's duration (above) agrees. The benchmark script was a scratch file and is not committed.

## Threat model

- **T-254-23** (rotated refresh token lost) is mitigated. The refresh is awaited before `resolve`, and the unit and E2E proofs were each red first.
- **T-254-24** (a session read on every request) is mitigated. The read is `getSession()` only, and the measured cost is within noise.
- **T-254-25** (session in the payload) is mitigated. The handle hands nothing new to loads, and `assert:no-session-in-loads` is green within `lint:check`.

No new surface.

## Deviations from Plan

**1. [Rule 3 - Blocking] `supabaseHandle` exported (in `88af2768a`)**
- The handle was a module-local `const`, so the unit cases could not drive it alone. It is now exported. SvelteKit does not validate `hooks.server` exports; only route modules have an export allowlist.

**2. [Rule 3 - Blocking] How the unit cases build the client**
- The plan's sketch was a mocked client whose `getSession` calls `setAll` after a tick. The frontend's adapter-boundary lint forbids importing `@supabase/*` or `#lib/supabase/*` (types included) in `hooks.server.test.ts`.
- The cases instead use the real factory, with a `#lib/utils/constants.ts` mock for the URL and key and a stubbed global `fetch`. They also wrap `createSupabaseServerClient` through `vi.mock('#lib/supabase/server.ts')` so that the failing-read case can swap in a client whose `getSession` rejects.
- This measures the installed library's ordering rather than a model of it. The allowlist is unchanged.

**3. A clarification, not a change: the docblock now speaks of "the third request"**
- The spec's existing third request, the login page with a second expired session, is kept. The docblock renumbers it because the follow-up request with the refreshed cookie now comes second.

## Known Stubs

None.

## Self-Check: PASSED

- The commits `88af2768a`, `4cfccfb80`, `5a7c1d868` and `39290220b` are on `feat/test-speed-and-debt`.
- These files exist: `apps/frontend/src/hooks.server.test.ts`, `tests/e2e-runs/254-11-cold-entry-red/results.json`, `tests/e2e-runs/254-11-cold-entry-green/summary.json` and `tests/e2e-runs/254-11-perm-closed-project/summary.json`.
- The plan's three verify blocks pass.
