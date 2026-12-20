---
phase: 225-question-weights
plan: 03
subsystem: analytics
tags: [analytics, events, question-weights, privacy]
requires: []
provides:
  - answer_setWeight { questionId, weight } and answer_resetWeight { questionId } in EventSchema (the relay's vocabulary), both in SENSITIVE_EVENTS
  - fixtures and rejection rows for both events
  - analytics docs table rows; posthog-read.sh's sensitive list
affects: [225-05, 228]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/analytics/events.schema.ts
    - apps/frontend/src/lib/analytics/events.fixtures.ts
    - apps/frontend/src/lib/analytics/events.schema.test.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
    - infra/scripts/posthog-read.sh
decisions:
  - A8 both weight events are sensitive (Phase 228's ANLT-01 review may reclassify)
metrics:
  duration: 25min
  completed: 2026-12-20
---

# Phase 225 Plan 03: Weight events Summary

The analytics vocabulary, which the relay rebuilds every event from, now holds `answer_setWeight` (`questionId`, a positive `weight`) and `answer_resetWeight` (`questionId`), both strict and both sensitive, with fixtures, rejection rows, the docs table rows and the privacy read script's sensitive list.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Vocabulary, fixtures and tests | c5583e9b8 | events.schema.ts, events.fixtures.ts, events.schema.test.ts |
| 2 | Docs table rows | f974b113b | developers-guide/configuration/analytics/+page.md |
| (fix) | posthog-read.sh sensitive list | cdb041165 | infra/scripts/posthog-read.sh |

## Tests

- Red first: with fixtures and rows added and no schema members, 3 failed (the batch-of-every-sample test, the names-once test, the `SENSITIVE_EVENTS` set) and the fixture record would not typecheck.
- Green: `src/lib/analytics` + `src/lib/server/analytics` 661 tests, after the docs rows (`eventCatalogue.test.ts` failed only between task 1 and task 2).
- Rejection rows: `answer_setWeight` with weight 0, -1, `'high'`, an extra `value` attribute, a 65-character id, an id with a slash; `answer_resetWeight` with an extra `weight`, an id with a slash. `SENSITIVE_EVENTS` expectation extended by both names (the existing "is what isSensitiveEvent answers for every name" case covers `isSensitiveEvent`).

## Checks

- Frontend `yarn check` 0 errors, 0 warnings; lint chain `LINTCHAIN_OK`.
- `yarn test:unit`: 27 of 27 turbo tasks and `test:unit:tests` green; `test:unit:infra` failed once at `posthog-read.test.ts` (see deviation), then 1050 of 1050 after the fix.
- Docs page Prettier-clean (column widths unchanged).
- No E2E run (nothing sends the events until plan 05). Delta 0.

## Deviations from Plan

**1. [Rule 3 - Blocking] `infra/scripts/posthog-read.sh` holds its own copy of the sensitive set**
- **Found during:** `yarn test:unit` (`test:unit:infra`)
- **Issue:** `posthog-read.test.ts` holds the script's `SENSITIVE_EVENT_NAMES` equal to `SENSITIVE_EVENTS`; the plan did not list the file.
- **Fix:** both names added after `answer_delete` (the self-test's `answer_delete.*filters_active` pattern still matches).
- **Commit:** cdb041165

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

Commits c5583e9b8, f974b113b and cdb041165 are in `git log`; the modified files exist.
