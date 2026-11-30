---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 05
subsystem: analytics
tags: [privacy, analytics, rename, view, tracking]
requires:
  - "211-01"
  - "211-03"
provides:
  - "`startView` member of TrackingService, forwarded by appContext, adminContext, contestantContext and voterContext"
  - "`takeView()` and `ViewDraft` in viewTracker.ts"
  - "`MAX_VIEW_DURATION_MS`, `VIEW_DURATION_ROUNDING_MS` in lib/analytics/constants.ts"
affects: [211-07, 211-08]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/analytics/constants.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/relay.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/viewTracker.ts
    - apps/frontend/src/lib/contexts/app/tracking/viewTracker.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts
    - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.type.ts
    - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
    - apps/frontend/src/lib/contexts/app/appContext.popupCountdown.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.settingsRemerge.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.dataConsent.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/appContext.spread.svelte.test.ts
    - apps/frontend/src/lib/contexts/admin/adminContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
    - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/routes/layout.tracking.svelte.test.ts
decisions:
  - "Only the five browser-side identifiers were renamed. The wire event `pageview`, `isPageviewRoute`, `allowedPageviewParams`, `PageviewParamsSchema`, `PAGES_WITHOUT_PAGEVIEW`, `PAGEVIEW_TIME_WINDOW_MS`, the batch field `pageview` and the local `pageview` variable in `submitAllEvents` keep their names. Plan 07 changes that behaviour and renames them with it."
  - "TSDoc that describes behaviour (for example, \"The pageview of a view\" on `ViewDraft`/`takeView`) is left for plan 07 to rewrite."
metrics:
  duration: "~20 min"
  completed: 2026-11-30
---

# Phase 211 Plan 05: Behaviour-free rename of the browser view machinery Summary

This is an identifier-only rename, and no behaviour changes. `startPageview` is now `startView`, `takePageview` is `takeView` and `PageviewDraft` is `ViewDraft`. The two constants `MAX_PAGEVIEW_DURATION_MS` and `PAGEVIEW_DURATION_ROUNDING_MS` are now `MAX_VIEW_DURATION_MS` and `VIEW_DURATION_ROUNDING_MS`. The rename covers the tracking service, the four contexts that forward it, the root layout and the relay.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Rename across the tracking pipeline, constants and relay | 2da07dd71 | constants, relay (+test), viewTracker (+test), batchBuilder (+test), trackingService (+test, type) |
| 2 | Rename the forwarded member in the four contexts and the root layout | db4a9b612 | appContext (+4 tests), adminContext, contestantContext (+test), voterContext, +layout.svelte, layout.tracking test |
| fix | Sort the renamed imports | bd210684d | batchBuilder (+test), relay.test |

## Verification

- `rg -n "\bstartPageview\b|\btakePageview\b|\bPageviewDraft\b|MAX_PAGEVIEW_DURATION_MS|PAGEVIEW_DURATION_ROUNDING_MS"` over the whole repository, excluding `.planning`, prints nothing. `rg -n "startView\(" apps/frontend/src/routes/+layout.svelte` matches twice: `afterNavigate` (:171) and `pageshow` (:194).
- No assertion changed. The only changes in test files are identifiers, plus one test title that names the method (`startView(null, null) starts no view, …`).
- Unit tests:
  - `test:unit src/lib/contexts/app/tracking src/lib/server/analytics src/lib/analytics`: 1057 passed.
  - `test:unit src/lib/contexts src/routes`: 105 files, 2341 passed.
  - `yarn test:unit` (whole repository): exit 0; the frontend has 9014 passed and 33 skipped, the same as after 211-04.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`, `yarn format:check` and `yarn build`: exit 0.
- **Targeted E2E:** each project ran under `flock -o tests/e2e-runs/.stack-run.lock` with `--no-db-reset --no-watch`. Every run exited 0 with no void marker, and every shared-stack restore was ok.

  | Project | Run dir | Result | Last full run `review-fix-861-889-full3` / `--list` on this branch | Delta |
  | ------- | ------- | ------ | ------------------------------------------------------- | ----- |
  | voter-pageview-only | `tests/e2e-runs/211-05-voter-pageview-only` | 3 passed (setup, 1 test, teardown) | 1 test / 3 | 0 |
  | analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `tests/e2e-runs/211-05-analytics-default-standalone` | 28 passed | not in full3 (opt-in); 28 in 211-03 | 0 |
  | voter-journey | `tests/e2e-runs/211-05-voter-journey` | 4 passed (2 tests + setup/teardown) | 2 tests / 4 | 0 |

  No spec was touched, so no titles changed.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Lint] The import order broke after the rename**
- **Found during:** plan-close `yarn lint:check`.
- **Issue:** `simple-import-sort` flagged three import lists whose order changed: `ViewDraft, View` in `batchBuilder.ts` and in `batchBuilder.test.ts`, and `VIEW_DURATION_ROUNDING_MS` before `RELAY_PATH` in `relay.test.ts`. The pre-commit lint-staged run had not flagged them.
- **Fix:** I ran `eslint --fix` and then Prettier on the three files.
- **Commit:** bd210684d.

**Stack lock:** per the orchestrator's override, the E2E runs used `flock -o tests/e2e-runs/.stack-run.lock` instead of `flock tests/e2e-runs/.stack.lock`. `openvaa-stack-up` was not needed because the stack was already up.

## Requirements

PRIV-02 is **not** ticked. This rename only prepares for it; plans 07 and 08 make the switch.

## Known Stubs

None.

## Threat Flags

None. T-211-18 (accidental behaviour change) is mitigated: no assertion was edited, and the unit tests and all three analytics/voter E2E projects are green.

## Self-Check: PASSED

- FOUND: all 21 modified files listed above.
- FOUND: commits 2da07dd71, db4a9b612 and bd210684d.
