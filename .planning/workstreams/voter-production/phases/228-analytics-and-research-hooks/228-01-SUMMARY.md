---
phase: 228-analytics-and-research-hooks
plan: 01
subsystem: analytics
tags: [privacy, analytics, review]
requires: []
provides:
  - "228-PRIVACY-REVIEW.md: the recorded privacy review (D-10)"
  - "analytics review lens: approved trackingId exception under 'Not a finding'"
affects: [228-02, 228-04, 228-05, 228-11, 228-13]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/228-analytics-and-research-hooks/228-PRIVACY-REVIEW.md
  modified:
    - .claude/skills/openvaa-review/references/lenses/analytics.md
key-decisions:
  - "The privacy review records Kalle's inline approval (2026-12-21) with no further sign-off"
metrics:
  duration: ~10 min
  completed: 2026-12-21
requirements: [ANLT-01, ANLT-02, ANLT-03]
---

# Phase 228 Plan 01: Privacy Review Summary

The privacy review Kalle approved inline is written down as `228-PRIVACY-REVIEW.md`: six events, two batch fields, the survey placeholders, the privacy notice lines, three approved exceptions (trackingId on sensitive events in consent-free mode, trackingId in visit-id mode `none`, the score on `resultsPreview_entity`), the D-12 timing of `resultsPreview_shown`, the D-05 variant validation and the accepted residuals. The analytics lens names the trackingId exception so the quality pass does not re-raise it.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Write 228-PRIVACY-REVIEW.md | 2ca0c7d1a | 228-PRIVACY-REVIEW.md |
| 2 | Name the approved exception in the analytics lens | 2ca0c7d1a | .claude/skills/openvaa-review/references/lenses/analytics.md |

Both tasks went into the one commit the plan's verification names (`docs(228-01): record the approved privacy review`).

## Verification

- The plan's grep loop finds every required key in the review.
- The lens diff is additions only (`2 0`).

## E2E

No E2E run, delta 0 (no product code).

## Deviations from Plan

None - plan executed exactly as written. One note: `mayAttachVisitId` and `mayFillVisitId` live in `apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts`, not in `analytics/modes.ts` as the plan's interfaces said; the review cites them by name only.

## Notes for later plans

- The review commits the implementation to: storage keys `appContext-testCondition` and `appContext-trackingId` written only when a valid parameter arrives; both fields stamped on every non-pageview event, never inside `attributes`; trackingId never the PostHog `distinct_id`; `resultsPreview_open {trigger: 'auto'}` at most once per page life; `resultsPreview_shown` once per page life when the open strip lists at least one match.

## Self-Check: PASSED
