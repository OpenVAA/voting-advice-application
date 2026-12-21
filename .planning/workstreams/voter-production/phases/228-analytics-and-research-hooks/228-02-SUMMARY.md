---
phase: 228-analytics-and-research-hooks
plan: 02
subsystem: analytics
tags: [analytics, events, privacy, docs]
requires: ["228-01"]
provides:
  - "EventSchema members resultsPreview_open {trigger: 'voter'|'auto'}, resultsPreview_close {}, resultsPreview_shown {answerCount}, resultsPreview_entity {entityType, score}"
  - "SENSITIVE_EVENTS holds resultsPreview_entity"
  - "Developers' analytics catalogue rows for the four events; Fields drift of the results_* rows fixed"
  - "infra/scripts/posthog-read.sh SENSITIVE_EVENT_NAMES holds resultsPreview_entity"
affects: [228-08, 228-11, 228-13]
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
key-decisions:
  - "resultsPreview_shown.answerCount reuses NumAnswersSchema (int 0..10000); resultsPreview_entity.score is int 0..100 like results_ranked_entity"
metrics:
  duration: ~15 min
  completed: 2026-12-21
requirements: [ANLT-01]
---

# Phase 228 Plan 02: Live-Results Preview Events Summary

The closed vocabulary gains the four live-results events with the approved attributes (D-01/D-02): `resultsPreview_open {trigger}`, `resultsPreview_close {}`, `resultsPreview_shown {answerCount}` and `resultsPreview_entity {entityType, score}`, placed after `registration_modeChosen`. Only `resultsPreview_entity` is sensitive (D-03). No member admits an entity name or id. The docs catalogue and the PostHog read script follow, and the catalogue's `results_*` Fields column now matches the schema.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 2 (drift part) | Catalogue Fields match the event schema | 9fb475f16 | analytics/+page.md |
| 1 + 2 | Four members, fixtures, twins, sensitivity; catalogue rows; PostHog list | 8a63aee18 | events.schema.ts, events.fixtures.ts, events.schema.test.ts, analytics/+page.md, posthog-read.sh |

## Verification

- RED: `events.schema.test.ts` failed to load (`REJECTED_TWINS` / `VALID_EVENTS` lookups of the new names) before the members existed.
- GREEN: `events.schema.test.ts` 375 tests (+42: 16 per-name sweeps, 15 rejected twins, 7 admit cases, 4 sensitivity cases); `src/lib/analytics` + `src/lib/server/analytics` 15 files, 719 tests pass. The mapper and relay sweeps over `EVENT_NAMES` cover the new names.
- `eventCatalogue.test.ts` 12 pass; `infra/scripts/posthog-read.test.ts` 9 pass; Prettier clean (root config for the frontend files, the docs workspace's own Prettier for the page).
- `answer_setWeight` / `answer_resetWeight` unchanged.

## E2E

No E2E run, delta 0.

## Deviations from Plan

- **Commit split for green commits.** The RED test change was not committed on its own (a red commit is not allowed); the drift fix went first as a docs commit (green alone), then the schema, fixtures, tests, the four catalogue rows and the PostHog list in one `feat` commit, because the catalogue test and the PostHog list test would be red with only one side.
- **Docs formatting.** The root Prettier ignores `apps/docs`; the page was formatted with the docs workspace's Prettier (`cd apps/docs && yarn prettier --write <page>`). Later plans touching docs pages should do the same.
- **Extra twins:** an unknown attribute on `resultsPreview_open` and `resultsPreview_shown`, and a `trigger` on `resultsPreview_close`, beyond the behaviour list.

## Notes for later plans

- Plan 08 emits with `track('resultsPreview_open', { trigger })`, `track('resultsPreview_close', {})`, `track('resultsPreview_shown', { answerCount })`, `track('resultsPreview_entity', { entityType, score })`; `score` must be a whole number 0..100 (round as the results list does).

## Self-Check: PASSED
