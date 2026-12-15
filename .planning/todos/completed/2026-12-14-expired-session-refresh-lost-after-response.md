---
created: 2026-12-14
title: "An expired session's refresh that lands after the response is lost, so the user may be signed out once the auth reuse window closes"
area: frontend
severity: medium
source: "Phase 252, plan 252-04 residue (cold /results crash fix)"
files:
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/lib/supabase/server.ts
resolves_phase: 254
tags: [frontend, auth, supabase-ssr, bug]
keywords: [session-refresh, expires-at, set-all, cookies-set-after-response, refresh-token-reuse, supabase-handle]
triage:
  date: 2026-12-14
  package: "frontend"
  app: "both"
  type: "bug"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Decided 2026-12-14 (operator ruling, phase 254 D-02): option 1. Resolved by plan 254-11"
---

# An expired session's refresh that lands after the response is lost

## Problem

`hooks.server.ts` builds a Supabase server client per request. Constructing it starts an un-awaited initial-session load, which refreshes a session whose `expires_at` has passed and then calls the cookie adapter's `setAll`. On a request whose response is generated first (any route whose loads read no session, for example `GET /results/__data.json`), the write is too late. Since `6f3a77759` the adapter drops that write and logs the cookie names at warn instead of ending the process, but the refresh is still lost.

The auth service has rotated the refresh token. The browser keeps the old cookie, which the service accepts again only within its refresh-token reuse interval. A user whose next authenticated request comes after that interval can be signed out.

## Options

1. **Await the session in `supabaseHandle` before `resolve`.** The refresh is then written on the response every time, at the cost of a session read (and possibly a refresh) on every request, voter routes included.
2. **Accept.** Most such requests are voter routes, where nobody is signed in, and the next request on a protected route awaits the session and refreshes within the window in the common case.

A decision is needed between the per-request cost and the occasional sign-out.

## Evidence

- `.planning/milestones/v2.22-phases/252-low-attention-bug-fixes/252-04-SUMMARY.md` (Reproduction, Known residue).
- `completed/2026-08-24-cold-results-navigation-crashes-dev-server.md` (the crash this residue is left over from).
- E2E: `a data request carrying an expired session leaves the server answering` in `tests/tests/specs/voter/cold-entry-dataroot.spec.ts` pins the survival, not the refresh.

## Code review WR-02 (2026-12-14)

The phase 252 code review (`252-REVIEW.md` WR-02) raised this as a warning and left it here, not fixed, pending the decision above.

**Reviewer's evidence:** `apps/supabase/supabase/config.toml` sets `enable_refresh_token_rotation = true` and `refresh_token_reuse_interval = 10`. The auth service has already rotated the refresh token when the late `setAll` is dropped, so the browser keeps the old cookie. The next request more than 10 s later presents a revoked refresh token, and reuse detection revokes the session family. A user carrying a session on voter routes (typically a contestant browsing voter pages) is then signed out with only a server-side warn as the trace (`apps/frontend/src/lib/supabase/server.ts:39-47`; root cause `apps/frontend/src/hooks.server.ts:85-111`). As shipped, the crash has become a silent session loss.

**Reviewer's suggested fix:** option 1 above. In `handle`, await the session load before `resolve` (for example `await event.locals.supabase.auth.getSession()`), so that a refresh's `setAll` always lands on the response, and keep the narrow swallow in `createSupabaseCookieAdapter` only as a backstop.

## Left pending by phase 253 (2026-12-14)

`needs_decision: yes`: the milestone (v2.22, phases 250-253) was run at low attention and decided nothing that needs the operator, so this todo stays pending as it stands. Its earlier dated notes still hold; nothing in phase 253 changed the files it names.

## Resolution (phase 254, 2026-12-15)

Option 1, per the operator's ruling of 2026-12-14 (phase 254, D-02). Resolved by plan 254-11: `88af2768a` (the unit cases, red), `4cfccfb80` (the fix), `5a7c1d868` (the E2E assertion).

- `supabaseHandle` in `hooks.server.ts` now awaits `supabase.auth.getSession()` before `resolve`, inside a try that logs at `warn` and lets the request continue signed out. In the installed `@supabase/auth-js` 2.119.2, a concurrent refresh shares one deferred, which resolves only after the `TOKEN_REFRESHED` notification, so `@supabase/ssr`'s `setAll` has written the cookies when the await returns. `safeGetSession` and `endRequest` are unchanged.
- The write-after-response swallow in `createSupabaseCookieAdapter` stays as a backstop; its comment says so.
- Unit, red then green: `hooks.server.test.ts` drives `supabaseHandle` with the real server client and cookie adapter, with only the URL, key and global `fetch` replaced. An expired session's refreshed cookie must be written before `resolve`; a request without a session cookie makes no auth request; a failing read is logged and the request resolves. Two cases were red at `88af2768a`, all green at `4cfccfb80`.
- E2E, red then green: `a data request carrying an expired session leaves the server answering` (`cold-entry-dataroot`, title kept) now asserts that the `/results/__data.json` response's `set-cookie` carries the session cookie with a new value and that the refreshed session is signed in at the contestant login page. `tests/e2e-runs/254-11-cold-entry-red` (the old handle in the working tree) failed only that test, on `set-cookie of the data response carries the refreshed session cookie`, and its dev-server log holds the backstop's warn. `254-11-cold-entry-green` is 7/7.
- Cost: a micro-benchmark of the real client with no session cookie measured about 25 µs per request with and without the awaited read (within noise: the read makes no network call and only joins the initial-session load the client starts anyway).
- `tests/e2e-runs/254-11-perm-closed-project` at `5a7c1d868`: 1034/1034 in 139 projects, zero deltas, test identities equal to `253-final`, 52.3 min wall. Its dev-server log holds no backstop warn; `253-final`, `254-08` and `254-10`'s chain runs hold one each.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
