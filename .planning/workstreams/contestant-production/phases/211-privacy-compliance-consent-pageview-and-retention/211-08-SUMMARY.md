---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 08
subsystem: analytics
tags: [analytics, privacy, relay, zod, vocabulary]
requires:
  - phase: 211-04
    provides: server-side pageview count (builds `AnalyticsEvent`s named `pageview` outside the vocabulary)
  - phase: 211-07
    provides: no browser of this build sends a `pageview`
provides:
  - wire vocabulary without a client `pageview`; the relay drops a browser's pageview as an invalid event
affects: [211-09, 211-13]
tech-stack:
  added: []
  patterns: ["server-only event names live outside the browser vocabulary"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/analytics/events.schema.ts
    - apps/frontend/src/lib/analytics/events.fixtures.ts
    - apps/frontend/src/lib/analytics/events.schema.test.ts
    - apps/frontend/src/lib/analytics/eventCatalogue.test.ts
    - apps/frontend/src/lib/analytics/batch.schema.ts
    - apps/frontend/src/lib/analytics/batch.schema.test.ts
    - apps/frontend/src/lib/analytics/constants.ts
    - apps/frontend/src/lib/analytics/mappers/toLogRecord.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingEvent.type.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingEvent.type.test.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/relay.test.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
key-decisions:
  - "A browser's `pageview` is refused by the vocabulary itself, so the relay counts it in `dropped` like any invalid event; no special branch"
  - "Every wire event may now carry `visitId`; the relay's `keptVisitId` takes any `WireEvent`"
  - "PRIV-01 and PRIV-02 ticked: nothing sent before the choice (07), view only after consent (03/07), server-only pageview without duration/address/agent, hour-stamped (04), relay refuses a client pageview (08)"
requirements-completed: [PRIV-01, PRIV-02]
duration: 12min
completed: 2026-11-30
---

# Phase 211 Plan 08: Client pageview removed from the wire vocabulary Summary

**`EventSchema` no longer has a `pageview` member and the relay lost its pageview rebuild branch, so a stale or forged browser pageview is dropped and counted as a failed event while the server's own hour-windowed count stays the only pageview.**

## Performance

- **Duration:** ~12 min
- **Completed:** 2026-11-30
- **Tasks:** 1 (TDD: RED + GREEN commits)
- **Files modified:** 13

## Accomplishments

- `events.schema.ts`: `pageview` member removed; docblocks now say every wire event may carry `visitId` and that the pageview is counted by the server and refused from a browser. Internal `PageviewParamsSchema`/`MAX_PAGEVIEW_PARAMS` renamed to `ViewParamsSchema`/`MAX_VIEW_PARAMS`.
- `relay.ts`: the `pageview` branch in `buildEvent` and the `Exclude<WireEvent, { name: 'pageview' }>` narrowing are gone; `viewAttributes` takes a view only. `MAX_VIEW_DURATION_MS` is still imported, for the view.
- `TrackingEventName` excludes only `'view'`; the `track('pageview', ...)` compile control remains (now because the name is outside the vocabulary).
- New tests: `EventSchema` refuses a pageview; relay `[pageview, answer]` (gated + memory) queues only `answer` with `log.debug(..., { dropped: 1 })`; a lone `[pageview]` batch queues nothing.
- The pageview-only schema twins (65-char param name/value, path in place of params) moved to the `view` twins; the duration-rounding assertion moved to the view cap test.
- Docs: the catalogue loses its `pageview` row (the `eventCatalogue.test.ts` sync test requires it) and says why; "The server pageview" and "The pageview has no id" bullets now describe the server count truthfully (no duration, hour stamp, no visit id). `posthog.ts`'s `PAGEVIEW` mapping and `pageviewWindow.ts` are untouched.

## Task Commits

1. **Task 1 RED** - `e079be622` (test): vocabulary and relay expected to refuse a browser's pageview (3 tests seen failing)
2. **Task 1 GREEN** - `2899f5abd` (feat): drop the client pageview from the vocabulary, relay, types, fixtures, tests and docs catalogue

## Verification

- `yarn test:unit`: all green (frontend analytics/server/tracking: 26 files, 7186 tests).
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0. `yarn build`: exit 0.
- Acceptance greps: no `z.literal('pageview')` in events.schema.ts; no `name === 'pageview'` in relay.ts; `PAGEVIEW` still in posthog.ts.
- Targeted E2E (under `flock -o tests/e2e-runs/.stack-run.lock`, no void marker):
  - `PLAYWRIGHT_ANALYTICS_STANDALONE=1 ... --project analytics-default-standalone` (`tests/e2e-runs/211-08-analytics-default-standalone`): 29 passed, exit 0.
  - `--no-db-reset --project voter-pageview-only` (`tests/e2e-runs/211-08-voter-pageview-only`): 3 passed (setup, spec, teardown), exit 0.
- Test-count deltas of this plan: 0 for every E2E project (no spec or fixture changed); analytics-default-standalone stays at 29 as plan 07 left it, voter-pageview-only 3 in `--list`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Dependent unit tests and docs used the removed fixture/row**
- **Found during:** Task 1 GREEN
- **Issue:** `batch.schema.test.ts`, `mappers/toLogRecord.test.ts` used `VALID_EVENTS.pageview`; `eventCatalogue.test.ts`'s repository check failed on the docs row naming `pageview`.
- **Fix:** switched those tests to the `view` sample (toLogRecord: a view with its visit id removed); renamed the fixture names in eventCatalogue's own fixture page to `view`; removed the docs row and corrected the server-pageview description (it still said "coarsened duration").
- **Files modified:** batch.schema.test.ts, toLogRecord.test.ts, eventCatalogue.test.ts, analytics `+page.md`
- **Commit:** 2899f5abd

**2. [Rule 1 - Comment accuracy] `constants.ts` described the duration constants as pageview durations** — now "view duration". Commit 2899f5abd.

## Threat Flags

None. T-211-25 / T-211-26 mitigated: the vocabulary refuses `pageview`; the mixed-batch relay test proves the drop, and the dropped event's content is never logged (only the count).

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: e079be622, 2899f5abd
- FOUND: all modified files listed above
