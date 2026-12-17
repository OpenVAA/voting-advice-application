---
phase: 205-candidate-editing-experience
plan: 03
subsystem: contestant-app/questions, routes, tests/perm
tags: [UX-03, route, one-view, questions]
requires: [205-01, 205-02]
provides:
  - ROUTE.ContestantAppQuestionsAll (questions/all) with its entity-page and pageview entries
  - the one-view answering page and the overview's entry button
  - answer-all.spec.ts on perm-candidate-editing
affects: [205-05, 205-06, 205-07]
tech-stack:
  added: []
  patterns: [bind:valid into a $state record keyed by question id, one Save over every draft]
key-files:
  created:
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/all/page.svelte.test.ts
    - tests/tests/fixtures/contestant/contestantQuestionsAllPage.fixture.ts
    - tests/tests/specs/perm/perm-candidate-editing/answer-all.spec.ts
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/routes/contestantEntityPage.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/params/contestantEntityPage.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[...page=contestantEntityPage]/page.server.test.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/contestantApp.questions.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
    - tests/tests/fixtures/contestant/perm-candidate-editing.ts
decisions:
  - "A dedicated page at questions/all, every question visible under <h2> category headings (no Expander, no Tabs), one Save that returns to the overview, Cancel discards; open answers stay on each question's page (D-03)"
  - "Every drafted answer counts as unsaved on this page, whichever page drafted it (checker W15); one docblock sentence says so"
  - "The pageview of the new route carries the entity type alone (CONTESTANT_ENTITY_PARAMS)"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 03: Answer every opinion question on one page Summary

A new protected route `questions/all` lists every opinion question of the entity under its category's heading (`<section aria-labelledby>` + `<h2>`), each card with its `<h3>` text, election tags as the overview shows them, and `OpinionQuestionInput` in the answering mode; one Save stores every draft and returns to the overview, Save waits while a multi-choice selection is out of range, Cancel discards, leaving with drafts asks first, and while answers are locked the page shows the answers in display mode with the locked note and a Return button. The overview offers the page (`contestant-questions-answer-all`) in its empty and answered states while answers are not locked.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | d63b6843c | feat(205-03): answer every opinion question on one page |
| 2 | cc86d2d3f | test(205-03): answer every opinion question on one page of the perm-candidate-editing dataset |

First code commit `d63b6843c`, last `cc86d2d3f`. Served files of the diff: `apps/frontend/src/lib/routes/route.ts`, `apps/frontend/src/lib/routes/contestantEntityPage.ts`, `apps/frontend/src/lib/analytics/pageviewRoutes.ts`, the overview `questions/+page.svelte`, the new `questions/all/+page.svelte`, the seven `contestantApp.questions.json`, `translationKey.ts`.

## Fast verification

- Red first: `entityPageOf('questions/all')` failed (it read `ContestantAppQuestion` with `questionId: 'all'`), and `pageviewRoutes.test.ts` (2 cases + 1 control) and `routeConsistency.test.ts` ("has a directory on disk") failed until the route directory existed; the matcher and resolver `SUB_PATHS` cases passed before the change (same built path), as the plan expected. The new page test failed with the module missing; 5/5 green after.
- Route, params, analytics, i18n and contestant route tests: 3831/3831 green (after `yarn paraglide:compile`).
- Whole frontend unit suite on the plan-04 tree (includes this plan): 9878 passed, 33 skipped, 0 failed.
- `yarn workspace @openvaa/frontend check`: 0 errors. `TURBO_ENV_MODE=loose yarn lint:check`: green on the plan-04 tree (the run at this plan's end overlapped an uncommitted plan-04 edit; its only error was that edit, fixed before commit).
- `cd tests && npx eslint` over the touched files: 0; `npx tsc --noEmit -p tests`: 0; `--list --project perm-candidate-editing` lists 19 tests (205-01: 5, 205-02: 6, 205-03: 8).
- No destructured reactive accessor in the new page (it destructures only `getRoute`, `t`, `userData`). Planning-id grep: clean.

## Deferred E2E (for the orchestrator, on the merged tree)

- Red for 205-02 and 205-03 together: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/205-03-red.sh` with one trap restoring both file lists, then `git diff 0c028a8bc^ a6d7347bf -- "${F02[@]}" | git apply -R` and `git diff d63b6843c^ cc86d2d3f -- "${F03[@]}" | git apply -R`, `--project perm-candidate-editing --grep 'dataset:|ordered:|all:|cand-editing-profile-reorder|cand-editing-questions-all'`. Expected: the four `all:` tests and the four `cand-editing-questions-all*` scans fail (no route), 205-02's two reorder tests, its 320 px test and its two reorder scans fail; `dataset:` and `ordered: a single chosen language shows no move buttons` pass.
- Green: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-03-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'` (also 205-02's targeted green run).
- Targeted set: the overview and the route table serve every spec reaching `ContestantAppQuestions` or the entity resolver (at least `perm-candidate-editing`, `contestant-journey`, `contestant-a11y-scan`, `contestant-entity-selection`, `contestant-entry-phone`, `perm-unnominated-entities`, `perm-answers-locked`, `perm-hide-hero`, `perm-question-video`, `perm-disable-allow-open`); with 205-02's `Input` set the union is the gate suite.
- New titles (`perm-candidate-editing`): `all: every opinion question is answered in one view and one Save stores them`; `all: Save waits for a multiple-choice selection inside its limits`; `all: leaving with unsaved answers asks first, and Cancel discards them`; `all: while answers are locked the view shows the answers without inputs`; scans `cand-editing-questions-all` and `cand-editing-questions-all-answered`, each with its `(dark)` twin.
- Deltas against `196-full`: this plan `perm-candidate-editing` +8 (4 tests, 4 scans); with 205-01 (+5) and 205-02 (+6) the project stands at +19; every other project +0.
- The lock test restores `contestantEditing: 'open'` in `afterEach`.

## Deviations from Plan

1. **The overview has no component-test harness**, so the answer-all button is covered by the E2E (`clickAnswerAll`, `expectAnswerAll(false)` while locked), as the plan allowed.
2. The page passes the store's answer to `OpinionQuestionInput` as the single question page does (raw `userData.current` answer); choice values are ids, so no localized translation is needed there.
3. Save with nothing unsaved navigates back (label `common.return`), and Cancel is disabled while nothing is unsaved or a save runs.

## Self-Check: PASSED
