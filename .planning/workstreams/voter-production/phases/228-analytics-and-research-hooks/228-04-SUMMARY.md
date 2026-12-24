---
phase: 228-analytics-and-research-hooks
plan: 04
subsystem: analytics
tags: [analytics, relay, research, privacy]
requires: ["228-01", "228-02"]
provides:
  - "BatchSchema optional testCondition / trackingId (z.string().regex(ID_PATTERN)); ParsedBatch ok arm returns each only when present"
  - "AnalyticsEvent.testCondition? / trackingId?; ExceptionEvent omits visitId, testCondition, trackingId"
  - "relay buildEvent stamps both onto every kept non-pageview event, independent of sensitivity and visit-id mode"
  - "toLogRecord: openvaa.testCondition / openvaa.trackingId; PostHog: same property names, pageview-guarded, distinct_id unchanged"
affects: [228-05, 228-11, 228-12, 228-13]
tech-stack:
  added: []
  patterns:
    - "Envelope field -> BuildContext -> non-pageview arm of buildEvent (one place an event is rebuilt)"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/analytics/batch.schema.ts
    - apps/frontend/src/lib/analytics/batch.schema.test.ts
    - apps/frontend/src/lib/analytics/analyticsEvent.type.ts
    - apps/frontend/src/lib/server/analytics/relay.ts
    - apps/frontend/src/lib/server/analytics/relay.test.ts
    - apps/frontend/src/lib/analytics/mappers/toLogRecord.ts
    - apps/frontend/src/lib/analytics/mappers/toLogRecord.test.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.ts
    - apps/frontend/src/lib/server/analytics/providers/posthog.test.ts
key-decisions:
  - "The relay checks testCondition by shape only (ID_PATTERN): it reads no settings"
  - "Provider property names: openvaa.testCondition and openvaa.trackingId, in both the log record and PostHog"
metrics:
  duration: ~20 min
  completed: 2026-12-21
requirements: [ANLT-02, ANLT-03]
---

# Phase 228 Plan 04: Research Fields in the Server Pipeline Summary

The batch envelope carries optional `testCondition` and `trackingId` (one token rule, `ID_PATTERN`; a malformed one refuses the whole body). The relay stamps both onto every kept event but the pageview, sensitive events in consent-free mode and visit-id mode `none` included (D-07, D-08, D-12). The log record and the PostHog item write them as `openvaa.testCondition` / `openvaa.trackingId`; PostHog never puts them on a pageview, and `distinct_id` stays the visit id or a fresh random id with `$process_person_profile: false`.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Envelope fields, parseBatch and the kept event type | ddef50a59 | batch.schema.ts (+test), analyticsEvent.type.ts |
| 2 | Relay stamping and the two mappers | 70b262f33 | relay.ts (+test), toLogRecord.ts (+test), posthog.ts (+test) |

## Verification

- RED: Task 1, the accept case with both fields failed (the five refusal cases already passed because the envelope is strict; they now pin the token rule). Task 2, five failures (three relay cases, the log record case, the PostHog properties case).
- GREEN: `src/lib/server/analytics src/lib/analytics src/routes/api/usage` 16 files, 746 tests pass (+18 in this plan: batch 7, relay 5, toLogRecord 2, PostHog 4). `noAddressOrAgent.test.ts` and every existing relay/provider test unchanged and green. ESLint and Prettier clean on the touched files.

## E2E

No E2E run, delta 0.

## Deviations from Plan

None - plan executed as written. Commits are one per task (RED and GREEN in the same commit so no commit is red).

## Notes for later plans

- Plan 05 (browser builder/service): put `testCondition` / `trackingId` at the top level of the batch body beside `routeId` / `locale`, only when defined (an `undefined` member survives `JSON.stringify` as absent, but an empty string would refuse the whole batch: never send `''`). The relay refuses the body with 400 on a malformed token, so the browser must apply the same `ID_PATTERN` before sending.
- A pageview-only batch may carry the fields harmlessly: the relay never stamps the pageview. Per D-08 the browser should still only send them when non-pageview events may be sent.
- Docs (plan 11/12): the log record keys and PostHog property names are `openvaa.testCondition` and `openvaa.trackingId`.

## Self-Check: PASSED
