---
phase: 226-live-top-results
plan: 05
subsystem: frontend voter question flow
tags: [svelte5, drawer, view-transitions, results-preview]
requires: ["226-03", "226-04"]
provides:
  - "ResultsPreview rendered in the questions layout through MainContent's note snippet when voterCtx.resultsPreview is defined"
  - "Unrouted preview drawer with test id voter-questions-preview-drawer and excludeTabs ['children']"
  - "beforeNavigate closes the preview drawer before any navigation"
affects: [226-06, 226-07, 226-08, 228]
tech-stack:
  added: []
  patterns: ["unrouted openEntityDrawer caller driven by a local $state.raw entity, cleared in beforeNavigate"]
key-files:
  created: []
  modified:
    - "apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte"
decisions:
  - "The note snippet is declared at the template's top level and passed as note={voterCtx.resultsPreview ? resultsPreviewNote : undefined}, so with the setting off MainContent renders no note wrapper"
metrics:
  duration: ~10 min
  completed: 2026-12-20
  tasks: 1
  files: 1
---

# Phase 226 Plan 05: Live top results in the question layout Summary

The questions layout renders `ResultsPreview` first in the main content (through `MainContent`'s `note` with `noteRole="none"` and `noteClass="w-full max-w-xl"`, outside every `{#key}`, on video questions too), and its chips open `EntityDetails` in an unrouted drawer that `beforeNavigate` closes before any navigation.

## What was done

- Task 1 (`52772ce64`): `previewEntity` (`$state.raw`) drives `openEntityDrawer(() => previewEntity, () => (previewEntity = undefined), { testId: 'voter-questions-preview-drawer', excludeTabs: ['children'] })` at init; `beforeNavigate` sets it `undefined`; a top-level `resultsPreviewNote` snippet renders the strip guarded by `{#if question}`; `voterCtx.resultsPreview` is read directly in the template. The doc block gains the `questions.resultsPreview` settings line. No `goto`, load, URL read, `viewTransition.ts` or root layout change.

## Verification

- `vitest run "src/routes/(voters)"`: 11 files, 75 tests passed (includes `layout.tracking.test.ts`).
- Full frontend unit suite: 532 files passed, 1 skipped; 14242 tests passed, 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `git diff --exit-code` on `(located)/+layout.ts`, `viewTransition.ts`, `routes/+layout.svelte`: clean.
- Prettier and ESLint clean on the changed file.
- No E2E in this plan; the browser proof is plan 226-08.

## Deviations from Plan

None - plan executed exactly as written.

## Note for Phase 228

`EntityDetails` sends `entityDetails_changeTab` from the preview drawer too, so analytics on tab changes will include question-flow drawer opens alongside results-drawer opens.

## Self-Check: PASSED

- `apps/frontend/src/routes/(voters)/(located)/questions/+layout.svelte` modified and committed in `52772ce64`.
