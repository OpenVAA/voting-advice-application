---
phase: 250-test-speed-measure-then-cut
plan: 05
subsystem: e2e-fixtures
tags: [e2e, playwright, fixtures, admin, sign-in, measurement]
requires: [250-04]
provides:
  - "C3 (admin session reuse) measured, made, measured again and reverted: projected full-run saving about 16 s, under the 30 s threshold"
affects: [250-06]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified: []
decisions:
  - "C3 not taken: reusing the admin persona's session saves about 0.3-0.4 s per reused call, not the 1.9 s the login step costs, because the reused path still pays a full Admin home navigation; projected full-run saving about 16 s < 30 s"
  - "The cache was keyed by persona address; both specs make personas with fresh addresses per describe (or per test), so only the calls after a describe's first could reuse a session: 10 of 43 in admin-contestants, 38 of 42 in admin-nomination-review"
metrics:
  duration: "about 75 min (about 60 min of it E2E over 6 runs)"
  completed: 2026-12-13
requirements-completed: [SC-2]
---

# Phase 250 Plan 05: Admin Session Reuse (C3) Summary

C3 was measured, made and measured again, then reverted: reusing the admin persona's session in `signInToAdminApp` projects a full-run saving of about 16 s, under the 30 s gate. The fixture is byte-identical to its state before the plan. All six targeted runs were green.

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1: measure the UI sign-in cost (uncommitted `test.step` instrumentation, removed afterwards) | none | tests/tests/fixtures/admin/adminContestants.fixture.ts (temporary) |
| 2: reuse the admin session | b1ada5aef | tests/tests/fixtures/admin/adminContestants.fixture.ts |
| 2: revert, the measured projection being under 30 s | b3449eee4 | tests/tests/fixtures/admin/adminContestants.fixture.ts |

Branch check (before editing): `git log merge-base..origin/<b> -- tests/tests/fixtures/admin/adminContestants.fixture.ts` is empty for origin/feat/voter-production-readiness, origin/feat/admin-content-editing, origin/akita-ship-wip and origin/feat/v2.18-contestant-production.

## Task 1: measurement (single-project runs, instrumented)

| Project | Run | Tests | Busy s | Calls | "login page and submit" total / mean | "admin home" total / mean |
|---|---|---|---|---|---|---|
| admin-contestants | 250-05-before-contestants (exit 0, 302.6 s) | 46 | 289.5 | 43 | 81.8 s / 1903 ms | 13.4 s / 311 ms |
| admin-nomination-review | 250-05-before-review (exit 0, 285.6 s) | 47 | 273.1 | 42 | 78.8 s / 1877 ms | 11.9 s / 283 ms |

Scale to the full run (baseline busy / single-project busy): admin-contestants 504.0 / 289.5 = 1.741; admin-nomination-review 477.9 / 273.1 = 1.750.

- Plan formula (every call's login step removable): (81.8 x 1.741 + 78.8 x 1.750) / 3 = (142.4 + 137.9) / 3 = **93 s**.
- Calls that can actually hit a cache (personas are made with fresh addresses per describe in admin-nomination-review and in admin-contestants' list describe, and per test in its contestant-page and act-as describes): 10 x 1.903 x 1.741 + 38 x 1.877 x 1.750 = 33.1 + 124.8 = 157.9 s work, / 3 = **53 s**.

Both projections are at least 30 s: go to Task 2.

## Task 2: after-runs and decision

| Project | Run | head | Tests | Busy s before -> after | D |
|---|---|---|---|---|---|
| admin-contestants | 250-05-after-contestants (exit 0, 286.4 s) | b1ada5aef | 46 (delta 0, titles identical to before and to 250-baseline) | 289.5 -> 274.6 | 14.9 s |
| admin-nomination-review | 250-05-after-review (exit 0, 274.1 s) | b1ada5aef | 47 (delta 0, titles identical) | 273.1 -> 261.0 | 12.0 s |

Measured projected full-run saving: (14.9 x 1.741 + 12.0 x 1.750) / 3 = (25.9 + 21.0) / 3 = **15.6 s < 30 s**. Per test, the reused calls in admin-nomination-review saved 0.0-0.6 s (typically 0.3-0.4 s), and tests with no cache hit moved by a similar amount in either direction, so even the 15.6 s is mostly at the edge of run-to-run noise. The cause: the UI path's cost is dominated by one server-rendered navigation (to the login page) and the post-submit landing is cheap, while the reused path pays a full navigation to the Admin home; replacing one navigation by another saves little.

Decision: **not taken**. Reverted by b3449eee4 (`git diff b1ada5aef~1 b3449eee4` is empty), then both projects re-run on the reverted tree:

| Project | Run | head | Result |
|---|---|---|---|
| admin-contestants | 250-05-reverted-contestants (exit 0, 306.2 s) | b3449eee4 | 48/48 passed (46 project tests), verdict OK |
| admin-nomination-review | 250-05-reverted-review (exit 0, 298.4 s) | b3449eee4 | 49/49 passed (47 project tests), verdict OK |

The reverted runs' busy times, 293.7 s (admin-contestants) and 285.0 s (admin-nomination-review), sit 4-12 s above the before-runs on the same tree, which bounds the run-to-run noise of a single-project busy time at about the size of the measured D.

C3 row result for the final plan: not taken, measured projection 15.6 s (Task 1 projection 53-93 s did not survive the after-runs).

## Deviations from Plan

1. **Checker note on sign-out invalidation not applicable.** The note asked to invalidate the cache when the logout test (admin-contestants ~1273) signs the cached persona out. That test signs nobody out: it asserts that no Log out control is offered in the act-as view. No test in either spec signs the admin out. The server verifies sessions with `getUser()` (`apps/frontend/src/lib/supabase/safeGetSession.ts`), not `getClaims()`, so a revoked session would have been answered with the login form and the helper's fallback would have fired. Moot after the revert.
2. **Revert commit type.** The revert uses `revert(250-05)` rather than one of the listed types, as it is a revert.
3. While the change was in place, `sessionCookieNameOf` shared the helper's cookie-name pattern; the revert removed that with the rest.

## TDD Gate Compliance

Not a TDD plan.

## Known Stubs

None.

## Self-Check: PASSED

- Commits b1ada5aef and b3449eee4 exist; `git diff b1ada5aef~1 HEAD -- tests/tests/fixtures/admin/adminContestants.fixture.ts` is empty.
- All six run directories have wrapper-exit 0 and no VOID marker; the instrumentation was never committed.
