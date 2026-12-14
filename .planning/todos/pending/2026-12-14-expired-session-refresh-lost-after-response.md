---
created: 2026-12-14
title: "An expired session's refresh that lands after the response is lost, so the user may be signed out once the auth reuse window closes"
area: frontend
severity: medium
source: "Phase 252, plan 252-04 residue (cold /results crash fix)"
files:
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/lib/supabase/server.ts
resolves_phase: null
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
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Accept, or await the session in supabaseHandle at the cost of a session read per request"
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

- `.planning/workstreams/test-speed-debt/phases/252-low-attention-bug-fixes/252-04-SUMMARY.md` (Reproduction, Known residue).
- `completed/2026-08-24-cold-results-navigation-crashes-dev-server.md` (the crash this residue is left over from).
- E2E: `a data request carrying an expired session leaves the server answering` in `tests/tests/specs/voter/cold-entry-dataroot.spec.ts` pins the survival, not the refresh.

## Code review WR-02 (2026-12-14)

The phase 252 code review (`252-REVIEW.md` WR-02) raised this as a warning and left it here, not fixed, pending the decision above.

**Reviewer's evidence:** `apps/supabase/supabase/config.toml` sets `enable_refresh_token_rotation = true` and `refresh_token_reuse_interval = 10`. The auth service has already rotated the refresh token when the late `setAll` is dropped, so the browser keeps the old cookie. The next request more than 10 s later presents a revoked refresh token, and reuse detection revokes the session family. A user carrying a session on voter routes (typically a contestant browsing voter pages) is then signed out with only a server-side warn as the trace (`apps/frontend/src/lib/supabase/server.ts:39-47`; root cause `apps/frontend/src/hooks.server.ts:85-111`). As shipped, the crash has become a silent session loss.

**Reviewer's suggested fix:** option 1 above. In `handle`, await the session load before `resolve` (for example `await event.locals.supabase.auth.getSession()`), so that a refresh's `setAll` always lands on the response, and keep the narrow swallow in `createSupabaseCookieAdapter` only as a backstop.

## Left pending by phase 253 (2026-12-14)

`needs_decision: yes`: the milestone (v2.22, phases 250-253) was run at low attention and decided nothing that needs the operator, so this todo stays pending as it stands. Its earlier dated notes still hold; nothing in phase 253 changed the files it names.
