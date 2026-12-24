---
phase: 228-analytics-and-research-hooks
plan: 05
subsystem: frontend tracking
tags: [analytics, research, test-conditions, trackingId, batch]
requires: ["228-04"]
provides:
  - "buildBatch({ …, testCondition?, trackingId? }): fields on the envelope only when it holds a non-pageview event, counted in the byte cap"
  - "TrackingServiceInputs.testCondition / trackingId thunks, read at each flush, sent only when maySendEvents"
  - "RelayBatch.testCondition? / trackingId? in the E2E capture fixture"
affects: [228-07, 228-12, 228-13]
tech-stack:
  added: []
  patterns:
    - "Flush-time thunks gated by the event send policy, independent of the visit-id mode"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.ts
    - apps/frontend/src/lib/contexts/app/tracking/batchBuilder.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.test.ts
    - tests/tests/fixtures/shared/relayCapture.fixture.ts
key-decisions:
  - "buildBatch treats an empty string as absent (an empty field would fail the envelope and lose the whole batch)"
  - "The fields are counted in the byte budget whenever non-pageview events exist before the cap loop; if the cap drops all of them the body is a few bytes under the count"
metrics:
  duration: ~15 min
  completed: 2026-12-21
requirements: [ANLT-02, ANLT-03]
---

# Phase 228 Plan 05: Research Fields in the Browser Batch Summary

`buildBatch` puts `testCondition` and `trackingId` on the envelope exactly when it carries an event other than the pageview, within the byte cap; `TrackingServiceImpl` reads both from flush-time thunks and passes them only when `maySendEvents` (consent in gated mode, free mode, visit-id mode `none` too; never with `trackEvents` off, without consent in gated mode, or under GPC).

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | The batch builder's research fields and byte budget | ecb231e1e | batchBuilder.ts (+test) |
| 2 | The tracking service's flush-time inputs and the capture type | bb3f86abf | trackingService.svelte.ts (+test), relayCapture.fixture.ts |

## Verification

- RED then GREEN per task: builder 2 red (fields on an event body; byte-cap case); service 4 red (gated+consent, free, `none`, read-at-flush).
- Counts: `batchBuilder.test.ts` 23 (+7, incl. `undefined`/`''` cases), `trackingService.svelte.test.ts` 36 (+7); tracking folder 7 files, 358 pass. "Never writes to a browser store" and the exact seven-member surface lock unchanged and green (the thunks are private fields).
- `yarn typecheck:tests` exit 0; ESLint and Prettier clean on all touched files.

## E2E

No E2E run, delta 0 (the fixture type edit is exercised by the analytics projects in plans 12 and 13).

## Deviations from Plan

**1. [Rule 2 - Correctness] Empty strings treated as absent in `buildBatch`.** A `''` field fails the relay's envelope and loses the whole batch; the builder maps `''` to absent. Pinned by `it.each([undefined, ''])`. Commit ecb231e1e.

## Notes for later plans

- Plan 07 passes `testCondition: () => <active condition>` and `trackingId: () => research.trackingId` into `trackingService({...})`.
- E2E (plans 12/13): `relayCapture.getBatches()` returns the raw body, so `batch.testCondition` / `batch.trackingId` are directly assertable; a pageview-only batch never has the keys.

## Self-Check: PASSED
