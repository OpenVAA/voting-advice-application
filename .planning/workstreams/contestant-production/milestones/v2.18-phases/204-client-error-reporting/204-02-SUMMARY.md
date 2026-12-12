---
phase: 204-client-error-reporting
plan: 02
subsystem: frontend (server, analytics runtime)
tags: [ops, error-reporting, posthog, privacy]
requires: ["204-01"]
provides:
  - "lib/server/clientErrors/toExceptionEvent.ts"
  - "enqueueClientErrorEvents export of lib/server/analytics/runtime.ts"
  - "optional forward dependency of handleClientError"
affects: [204-04]
tech-stack:
  added: []
  patterns: [pure record-to-event mapper, provider gate inside the analytics runtime]
key-files:
  created:
    - apps/frontend/src/lib/server/clientErrors/toExceptionEvent.ts
    - apps/frontend/src/lib/server/clientErrors/toExceptionEvent.test.ts
    - apps/frontend/src/lib/server/analytics/runtime.test.ts
  modified:
    - apps/frontend/src/lib/server/clientErrors/handler.ts
    - apps/frontend/src/lib/server/clientErrors/handler.test.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.ts
    - apps/frontend/src/lib/server/clientErrors/runtime.test.ts
    - apps/frontend/src/lib/server/analytics/runtime.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.test.ts
decisions:
  - "D15 route (a): records reach PostHog as $exception events through the relay's queue and PostHog provider; route (b) (CloudWatch subscription → Lambda) recorded, not built"
  - "D16 no consent for the leg; Sec-GPC requests are logged but not forwarded"
  - "D17 only provider posthog forwards (gate in the analytics runtime); log would duplicate the stderr line"
  - "D18 a record with routeId null (no app) is not forwarded"
metrics:
  completed: 2026-12-01
  tasks: 2
  files: 9
---

# Phase 204 Plan 02: PostHog `$exception` leg Summary

On a deployment with `ANALYTICS_PROVIDER=posthog`, each accepted, non-GPC client error record is also queued as a closed `$exception` event (no visit id, so the provider assigns a fresh random `distinct_id`, no person profile, no geo) through the analytics relay's one queue and PostHog provider; every other configuration and every GPC request gets the stderr line only.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | a23363b0d | feat(204-02): map client error records to $exception events, queued for PostHog only |
| 2 | 3e8bb4a4b | feat(204-02): forward accepted client error records without Sec-GPC |

**Last code commit of this plan (for 204-04's premise check): `3e8bb4a4b`.**

## Red-first evidence

- Task 1 (stub mapper returning `undefined`, stub `enqueueClientErrorEvents = () => 0`): 6 failed — 4 `toExceptionEvent.test.ts` mapping cases (closed key set, navigation status, no stacktrace, anonymous frame `?`), the added `posthog.test.ts` case, and the analytics runtime's posthog case. Green: 9 files / 217 tests.
- Task 2 (204-01's handler and runtime, no forward): 4 failed — handler `hands the record the line was written from to the forward`, `forwards only the report, never the drop-count line`; runtime `queues an accepted voter report as one $exception event`, `queues nothing for the report a burst refuses`. Green: 41/41.
- GPC mutant (committed tree, `&& headers.get('sec-gpc') === null` removed, absolute-path `trap` restore): failed `writes the line but does not forward a request that carries Sec-GPC`; restored, `git diff --exit-code` clean.

## Verification

- Quick suite (`src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/routes/api/usage src/lib/server/analytics`): 17 files, 351 tests passed.
- `yarn check`: 3267 files, 0 errors, 0 warnings. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `git diff --stat 5df4e2151 -- …/providers/posthog.ts …/queue.ts …/relay.ts` → empty; `hooks.server.ts` unchanged.
- `grep -c "server/analytics" toExceptionEvent.ts` → 0; `grep -c "createQueue(" analytics/runtime.ts` → 1.
- `grep -ci posthog` over `clientErrors/handler.ts` and `clientErrors/runtime.ts` → 0 and 0.
- `git diff a14c95694 -- …/handler.test.ts | grep -c '^-[^-]'` → 0 (204-01's handler cases unedited; runtime.test.ts gained the analytics-runtime mock and a `routeId` parameter on its request builder).
- Planning-id hygiene grep over `apps/frontend/src` added lines: no output.

## Deferred E2E

None in this plan, by its own decision: the leg is inert under the wrapper (the E2E dev server runs `ANALYTICS_PROVIDER=log`). Its covering run is 204-04's phase-close full run (`tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-full --no-db-reset --no-watch`), which under the wave B rules the orchestrator runs on the merged tree. Test-count delta for every Playwright project: 0. Whether an `$exception` event actually reaches PostHog is checked in Phase 210's attended staging session.

## Deviations from Plan

None - plan executed as written. (`$exception` property shape is PostHog's documented one, MEDIUM confidence; a correction touches only `toExceptionEvent.ts`.)

## Known Stubs

None.

## Self-Check: PASSED
