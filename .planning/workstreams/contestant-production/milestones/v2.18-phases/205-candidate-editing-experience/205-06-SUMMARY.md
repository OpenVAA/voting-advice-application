---
phase: 205-candidate-editing-experience
plan: 06
subsystem: contestant-app/questions, tests/a11y, tests/perm
tags: [UX-02, autosave, open-answer]
requires: [205-05]
provides:
  - open answer of an answered question saved as typed on the question page
  - cand-question-unsaved-logout draft made by a changed choice
affects: [205-07]
tech-stack:
  added: []
  patterns: [handler bound to its question id when Input reads the prop]
key-files:
  created: []
  modified:
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts
    - tests/tests/fixtures/contestant/contestantQuestionPage.fixture.ts
    - tests/tests/fixtures/contestant/perm-candidate-editing.ts
    - tests/tests/specs/perm/perm-candidate-editing/autosave.spec.ts
    - tests/tests/specs/a11y/contestant-a11y.spec.ts
decisions:
  - "The open answer autosaves only while answers are not locked for the question and its stored answer value equals the draft's (D-02)"
  - "B1: the guard, the Save label and Cancel use autosave.handles/keptIds, so a choice changed after an autosaved open answer is an ordinary unsaved change"
  - "B2: onChange={infoChangeFor(question.id)}, the bound handler; the wrapper-component fallback was not needed (the page test passes)"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 06: The question page's open answer saved as typed Summary

On the question page, the open answer of a question whose answer value is stored and unchanged in the draft commits while typing and goes through 205-05's autosave, with a status line under the field. `infoChangeFor(question.id)` binds the handler to the question when `Input` reads the prop at the keystroke, and `handleInfoChange(info, questionId)` / `setAnswer({ …, questionId })` read only that question, so a report flushed on the `{#key}` teardown after the route moved on is staged for the question it was typed for. The leave guard, the Save label and Cancel count only drafts the autosave does not cover; a changed choice after an autosaved open answer is asked about, and Cancel (`resetUnsaved({ keep: autosave.keptIds })`) drops it while the stored open answer stays. The a11y scan `cand-question-unsaved-logout` now makes its draft by choosing another choice, which is never stored on its own.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | f388f8b05 | feat(205-06): save the open answer of an answered question as it is typed |
| 2 | b66a3c331 | test(205-06): open answer saved as typed; the a11y scan's question draft is a changed choice |

Served file of the red script: the question page `+page.svelte` (diff `f388f8b05^..b66a3c331`).

## Fast verification

- Question page tests: eligibility routing, B1 and B2 red against 205-05's page (3 failed); the "changed choice drafts as before" case passed before and pins the unchanged path; 35/35 green after; `questions/` 54/54.
- Whole frontend unit suite after the plan: 9894 passed, 7 failed in `AppLogo.svelte.test.ts` (untouched; 10/10 when rerun alone; recorded in `deferred-items.md` item 3), 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `cd tests && npx eslint` over the touched files: 0; `npx tsc --noEmit -p tests`: 0; `--list --project perm-candidate-editing`: 28 tests; `--list --project contestant-a11y-scan` still lists `cand-question-unsaved-logout` and its dark twin.
- Acceptance greps: `resetUnsaved({ keep: autosave.keptIds })` 2, `infoChangeFor(question.id)` 1, `function handleInfoChange(info: unknown, questionId` 1; `UNSAVED_OPEN_ANSWER|commitInfo` in the a11y spec 0. Planning-id grep: clean.

## Deferred E2E (for the orchestrator)

- Red: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/205-06-red.sh` with `F=("apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte")`, `FIRST=f388f8b05 LAST=b66a3c331`, `--project perm-candidate-editing --grep 'dataset:|open answer|cand-editing-question-autosaved'`. Expected: both open-answer tests and both `cand-editing-question-autosaved` scans fail; `dataset:` passes.
- Negative control of the a11y change: `tests/e2e-runs/205-06-a11y-red.sh` reverse-applying this plan's diff of `tests/tests/specs/a11y/contestant-a11y.spec.ts` only, `--project contestant-a11y-scan --grep 'cand-question-unsaved-logout'`. Expected: the reach fails (the old open-answer draft is autosaved, the unsaved state is gone); then read the base candidate's stored answer to its question 0 through the service role and restore the base template's value if the old reach stored text.
- Green: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-06-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`, then confirm the base candidate's stored answers equal the base template's.
- New titles: `autosave: an edited open answer of an answered question is stored as it is typed`; `autosave: a choice changed after an autosaved open answer is asked about, and Cancel drops only the choice`; `axe accessibility scan — cand-editing-question-autosaved` and `(dark)`. Rewritten reach: `contestant-a11y-scan` › `cand-question-unsaved-logout` (and dark).
- Deltas against `196-full`: `perm-candidate-editing` +4 (project total +28 with 205-01..05); `contestant-a11y-scan` +0; every other project +0.

## Deviations from Plan

1. The `cand-question-unsaved-logout` reach also drops its `expectInfoEditable()` wait, which belonged to the open-answer draft; `selectOtherChoice()` waits for the choices itself.
2. The question fixture's `leaveThroughMenu({ answer: 'unasked' | 'stay' })` records dialogs itself (no separate `expectNoDialog`).
3. The unused script-level `customData` derived of the question page was removed (the template reads its own `{@const customData}`), since `setAnswer` now reads the custom data of the question it is given.

## Self-Check: PASSED
