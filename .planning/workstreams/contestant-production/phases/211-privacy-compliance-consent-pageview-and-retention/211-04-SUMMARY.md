---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 04
subsystem: analytics
tags: [privacy, analytics, pageview, hooks, gpc, retention]
requires:
  - "211-01: PAGEVIEW_TIME_WINDOW_MS"
provides:
  - "pageviewKeyOf / factsOf / createServerPageviewHandle (lib/server/analytics/serverPageview.ts)"
  - "createPageviewWindow: hour-window counts released at the boundary or shutdown, stamped with the window start, key order, slices of 100, key cap 10 000"
  - "createVoterAppOpen: 60 s cache, single flight, fail closed around an injected lookup"
  - "lookupVoterAppOpen / anonVoterAppOpenLookup (adapter dir, anon getAppSettings, fresh provider per call), re-exported from $lib/api/dataProvider"
  - "serverPageviewHandle from runtime.ts, last element of hooks.server.ts sequence"
affects: [211-07, 211-08, 211-13, 198, 204]
tech-stack:
  added: []
  patterns:
    - "Observe-only last handle: await resolve, return the response, count detached"
    - "Hour-window aggregation in front of the provider, shared with the relay queue"
key-files:
  created:
    - apps/frontend/src/lib/server/analytics/serverPageview.ts
    - apps/frontend/src/lib/server/analytics/serverPageview.test.ts
    - apps/frontend/src/lib/server/analytics/pageviewWindow.ts
    - apps/frontend/src/lib/server/analytics/pageviewWindow.test.ts
    - apps/frontend/src/lib/server/analytics/voterAppOpen.ts
    - apps/frontend/src/lib/server/analytics/voterAppOpen.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/voterAppOpenLookup.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/voterAppOpenLookup.test.ts
  modified:
    - apps/frontend/src/lib/server/analytics/runtime.ts
    - apps/frontend/src/lib/api/dataProvider.ts
    - apps/frontend/src/hooks.server.ts
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "The server pageview record is { name: 'pageview', app, time: windowStart, attributes: { routeId, locale, params } }: the relay's pageview attributes minus duration, no visitId"
  - "Voter-open is read as an anonymous visitor through SupabaseDataProvider.getAppSettings (access.voterApp !== false && access.underMaintenance !== true); a fresh provider and anon client per lookup, at most one lookup a minute through the cache"
  - "A failed lookup is cached as closed for the same 60 s TTL as a success"
  - "A window whose hour has passed is released by the next add if its timer has not fired; the timer is scheduled only when a window opens, so an idle server holds no timer"
metrics:
  duration: "~25 min"
  completed: 2026-11-30
---

# Phase 211 Plan 04: Server-side pageview count Summary

The server now counts a pageview from the page request itself. It counts `GET` document navigations of any of the three apps that render a pageview route as 200 HTML, and skips GPC, prefetch, prerender, data, sub- and remote requests. Voter routes are counted only while the project's voter app is open to an anonymous visitor. Each count carries app, route id, locale and allowed params, with no duration, visit id, address or user agent. Counts are held in a one-hour window and released, stamped with the window start, only at the boundary or at shutdown.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | Pure count decision, hour window, voter-open lookup (TDD) | 80b34e92a (RED), 2c0420fc9 (GREEN) | serverPageview, pageviewWindow, voterAppOpen, voterAppOpenLookup (+ tests), assert-project-scoped-queries.mjs |
| 2 | Wire window and handle in runtime and as last hook | f813a5840 | runtime.ts, dataProvider.ts, hooks.server.ts |

## What was built

- **`serverPageview.ts`**
  - `pageviewKeyOf(facts)` applies the rules in order: only `GET`; not data, sub- or remote requests; a pageview route; status 200 with a `text/html*` content type; no `sec-gpc` header (any value counts as present); `sec-fetch-mode: navigate` and `sec-fetch-dest: document`; no `sec-purpose`. The app comes from `appOfRoute`, and params pass through `allowedPageviewParams`.
  - `factsOf(event, response)` reads only those fields, the route, its params, `locals.currentLocale` and four request headers.
  - `createServerPageviewHandle` awaits `resolve`, returns the response unchanged and counts in a detached task. That task asks `voterAppOpen` only for voter keys. A failure there is swallowed, and the count is lost.
- **`pageviewWindow.ts`**
  - Counts are keyed on a deterministic serialisation (params sorted). The boundary timer is unref'd and `release()` runs at shutdown.
  - Events are expanded in key order and handed to `capture` in slices of 100.
  - The window holds at most 10 000 distinct keys. Further new keys are dropped and only the number of drops is logged, at debug.
- **`voterAppOpen.ts`**: the cache, single flight and fail-closed answer. It makes no Supabase call itself.
- **`voterAppOpenLookup.ts`** (in the adapter directory)
  - `lookupVoterAppOpen(provider)` reads `getAppSettings()`, which goes through the adapter's `scopedFrom('app_settings')` and its declared `project_open_for_voters` call. A closed project answers `access.voterApp: false`. A rejection answers closed.
  - `anonVoterAppOpenLookup({ fetch })` builds a fresh `SupabaseDataProvider` over a fresh anonymous client on every call. A provider that cannot be built also answers closed.
- **`runtime.ts`**
  - The queue and the window share one provider. The window's `release()` is attached to `SHUTDOWN_EVENT`, and its timers are unref'd.
  - `serverPageviewHandle` counts when a provider is set. With provider `none` it is a pass-through and nothing is built.
- **`hooks.server.ts`**: one import line, with `serverPageviewHandle` appended as the last element of `sequence(...)` after `appGateHandle`.

## hooks.server.ts merge note

- **Phase 198 pre-check:** Phase 198 has **not landed** on this branch, case (b). `git log --oneline -5 -- apps/frontend/src/hooks.server.ts` shows only `bfbea0d54 feat: run the frontend server as a container task` and `9722cd085 10/12 feat: infrastructure — files for close review`. `grep -n "sequence(" hooks.server.ts` gives one site (line 148), and the ROADMAP marks Phase 198 `[ ]` (not started). The dependency is a merge-order constraint, not a code one.
- **What this plan owns in `hooks.server.ts`:** the import line `import { serverPageviewHandle } from '$lib/server/analytics/runtime';` and the last element `serverPageviewHandle` of `sequence(...)`. The diff is 3 insertions and 1 deletion: the import, `appGateHandle` gaining a trailing comma (+1/−1) and the new element.
- **Last-element rule (sequence contract):** `serverPageviewHandle` is always the LAST element of `sequence(...)`. That means after `appGateHandle` and after any handle Phase 198 or Phase 204 adds, for three reasons:
  - It needs `event.locals.currentLocale`, which `paraglideHandle` sets.
  - It must see only responses that passed the app gate; gate redirects throw before it.
  - It reads the resolved `Response`, so a handle placed after it would hide redirects or errors from it.

  It only observes: it never changes the request, the response or `locals`.
- **Instruction for whoever merges Phase 198 or Phase 204:** resolve `hooks.server.ts` by keeping `serverPageviewHandle` as the last element of `sequence(...)`. Phase 204's client-error endpoint lives under `/api/`, which `isPageviewRoute` never counts.

## Intermediate double counting (plans 04 to 07)

From this plan's commit until plan 07's, a page load reaches the provider twice: once as this server count (released at the hour boundary) and once as the browser's client `pageview` through the relay. Nothing is deployed between plans 04 and 07, because the branch ships as a whole, so the double count exists only on intermediate commits. Plan 07 stops the browser's client pageview, and its SUMMARY records that the double count ends there. Plan 08 removes the client pageview from the vocabulary and the relay.

## Verification

- **RED:** all four test files failed before implementation, because the modules were missing ("Cannot find module").
- **GREEN:**
  - The new tests pass: serverPageview 29, pageviewWindow 11, voterAppOpen 7 and voterAppOpenLookup 6. `noAddressOrAgent.test.ts` passes and scans the new modules.
  - `yarn workspace @openvaa/frontend test:unit src/lib/server src/lib/api src/hooks`: 69 files passed, 1 skipped, 1761 tests.
  - `yarn test:unit` (whole repo): green; the frontend has 9014 passed and 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn lint:check`, `yarn format:check` and `yarn build`: exit 0.
- `yarn assert:project-scoped-queries`: 0 violations, 24 guarded sources.
- The acceptance greps for `user-agent|getClientAddress|x-forwarded-for` in the three server modules, and for `.rpc(|.from(` in `voterAppOpen.ts` and `voterAppOpenLookup.ts`, print nothing.
- **Dev check:** the Vite dev server emits no `sveltekit:shutdown`, so a local run never releases a partial window, the same as the queue. With a one-hour window, a server count shows up in the dev log only when an hour boundary passes while the server runs. The record itself is pinned by `pageviewWindow.test.ts`: `time` equals the window start, and no event has `duration` or `visitId`.
- **Targeted E2E,** each run under `flock -o tests/e2e-runs/.stack-run.lock` with `--no-db-reset --no-watch` (no void markers):

  | Project | Run dir | Exit | Result | Last full run `review-fix-861-889-full3` | Delta |
  | ------- | ------- | ---- | ------ | ------------------------------- | ----- |
  | voter-journey | `tests/e2e-runs/211-04-voter-journey` | 0 | 2/2 passed (+ setup/teardown, 4 total) | 2 | 0, same titles |
  | admin-account-flows | `tests/e2e-runs/211-04-admin-account-flows` | 0 | 25/25 passed (27 with setup) | 33 | see note |
  | contestant-terms-gate-phone | `tests/e2e-runs/211-04-contestant-terms-gate-phone` | 0 | 2/2 passed (6 total) | 2 | 0, same titles |

  **The admin-account-flows count note:** `review-fix-861-889-full3` ran at `6939fcae8`, on branch `docs/review-decisions-861-889`. That branch's `admin-account-flows.spec.ts` also scans `admin-jobs`, `admin-argument-condensation`, `admin-home-tools` and `admin-question-info`, each in light and dark, which makes 8 more tests. This branch's spec, which this plan does not touch, declares 25: `playwright test --list --project admin-account-flows` prints "Total: 25 tests". All 25 passed. The difference is between the branches, not from this plan, and this plan's own delta is 0. The two `DataProvider returned an invalid result` error lines in the voter-journey dev-server log also appear in full3 (15 there), so they predate this plan.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The new adapter source had to be listed in the guard's `GUARDED_SOURCES`**
- **Found during:** Task 1.
- **Issue:** check 5 of `assert-project-scoped-queries.mjs` refuses an adapter source that is in neither `GUARDED_SOURCES` nor `DEFERRED_SOURCES`.
- **Fix:** I added `${ADAPTER_DIR}/utils/voterAppOpenLookup.ts` to `GUARDED_SOURCES`, so checks 1–8 apply to it. `packages/dev-seed/tests/projectScopingGate.test.ts` passes (121 tests).
- **Commit:** 2c0420fc9.

**2. [Rule 3 - Blocking] The re-export through `$lib/api/dataProvider`**
- **Issue:** the adapter-boundary ESLint rule bans `$lib/api/adapters/**` imports from `lib/server`.
- **Fix:** `anonVoterAppOpenLookup` is re-exported beside `createSupabaseAnonClient`, as the plan anticipated.
- **Commit:** f813a5840.

**3. [Rule 2 - Correctness] The lookup never rejects**
- **Issue:** `anonVoterAppOpenLookup`'s function could throw if the provider could not be built, for example with no project id.
- **Fix:** it is wrapped so that it answers closed. `createVoterAppOpen` also catches a lookup that throws synchronously, and a test covers that.

**4. Lint fix in a test**
- A `let` arrow assignment in `serverPageview.test.ts` failed `func-style`. I replaced it with a holder object before the GREEN commit.

**Stack lock:** per the orchestrator, E2E runs used `flock -o tests/e2e-runs/.stack-run.lock` instead of `flock tests/e2e-runs/.stack.lock`.

## Requirements

PRIV-01, PRIV-04 and PRIV-05 are **not** ticked; this plan delivers their server side only:
- **PRIV-01** also requires that the browser send nothing before the choice; plans 07 and 08 do that.
- **PRIV-04** is the Admin App's own opt-in, in plan 12.
- **PRIV-05** also requires that no prompt and no browser analytics appear for a closed voter app, in plan 09.

## TDD Gate Compliance

RED `test(211-04)` 80b34e92a precedes GREEN `feat(211-04)` 2c0420fc9. No refactor commit was needed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- **T-211-12:** the window time, release at the boundary or shutdown, and key order are covered by tests.
- **T-211-13:** `factsOf` reads only the listed fields, and `noAddressOrAgent` scans the new modules.
- **T-211-14:** each Sec-Fetch and Sec-Purpose rule has its own test.
- **T-211-15:** the count runs detached, and the key cap and slices are tested.
- **T-211-16:** the GPC tests cover any value.
- **T-211-17:** the anonymous client is in the adapter directory and covered by the guard.

## Self-Check: PASSED

- FOUND: all eight created files and four modified files.
- FOUND: commits 80b34e92a, 2c0420fc9 and f813a5840.
