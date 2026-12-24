---
phase: 228-analytics-and-research-hooks
plan: 08
subsystem: frontend dynamic components
tags: [analytics, results-preview, events]
requires: ["228-02"]
provides:
  - "previewEvents.ts: markOnce('shown' | 'auto'), resetPreviewEventsForTests()"
  - "ResultsPreview emits resultsPreview_open / _close / _shown / _entity"
affects: [228-09, 228-12, 228-13]
tech-stack:
  added: []
  patterns:
    - "Page-life latch as module state (the visit id's lifetime)"
    - "Track calls inside $effect wrapped in untrack; open checked before top so a closed strip computes no matches"
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/resultsPreview/previewEvents.ts
    - apps/frontend/src/lib/dynamic-components/resultsPreview/previewEvents.test.ts
  modified:
    - apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte
    - apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte.test.ts
key-decisions:
  - "resultsPreview_close is tracked without a data argument (like menu_open); the service records it with empty attributes"
  - "The toggle tracks before setResultsPreviewOpen and the chip tracks before onOpenEntity (pinned by invocation order)"
metrics:
  duration: ~15 min
  completed: 2026-12-21
requirements: [ANLT-01]
---

# Phase 228 Plan 08: Live-Results Preview Events Summary

`ResultsPreview` sends the four approved events: `resultsPreview_open {trigger: 'voter'}` / `resultsPreview_close` from the toggle, `resultsPreview_open {trigger: 'auto'}` the first time per document the strip opens by itself, `resultsPreview_shown {answerCount}` the first time per document the open strip lists matches (D-12), and `resultsPreview_entity {entityType, score}` from a chip, also when the score is hidden. The once-only latches live in `previewEvents.ts` as module state, so a remount, a question change or starting over does not resend.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Page-life latches | 9e8105669 | previewEvents.ts (+test) |
| 2 | The preview's four events | d2069e71b | ResultsPreview.svelte (+test) |

## Verification

- RED then GREEN per task: latch test failed to resolve the module; 7 new component cases red before the component change.
- Counts: `previewEvents.test.ts` 3 (new); `ResultsPreview.svelte.test.ts` 28 (+8: voter open/close with ordering, auto once across question change and remount, no auto while closed, closed strip at threshold sends nothing and never calls `getMatches`, shown once across close/reopen/answer/question change/remount, shown when auto-opened, shown deferred until first matches, entity with score shown and hidden, exact keys and ordering). Folder: 2 files, 31 pass. All pre-existing component and axe cases unchanged and green.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier clean.
- No `view-transition-name` change (the existing `results-preview` style untouched).

## E2E

No E2E run, delta 0.

## Deviations from Plan

None of substance. `resultsPreview_close` is tracked as `track('resultsPreview_close')` rather than with an explicit `{}` (identical on the wire: the service stores `data ?? {}`).

## Notes for later plans

- E2E (plan 12): `shown` and `auto` fire at most once per document; a spec that needs them again must reload. With `initiallyOpen` and the threshold met at question start, one auto-open emits both `resultsPreview_open {trigger:'auto'}` and `resultsPreview_shown`.
- `resultsPreview_entity.score` equals the chip's `match.score` (whole percentage) regardless of `contents`.
- Docs (plan 10): the component docblock's `### Tracking events` section lists the four events.

## Self-Check: PASSED
