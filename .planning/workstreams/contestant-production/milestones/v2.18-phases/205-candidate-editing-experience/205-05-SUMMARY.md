---
phase: 205-candidate-editing-experience
plan: 05
subsystem: contestant-app/profile, contestant/utils, contestant/components
tags: [UX-02, autosave, profile]
requires: [205-01, 205-04]
provides:
  - createAnswerAutosave (stage, status, lastStaged, handles, keptIds)
  - AutosaveStatus status line (role=status)
  - profile long-text answers saved as typed
affects: [205-06, 207]
tech-stack:
  added: []
  patterns: [per-question write loop with one coalesced rerun, draft-equality ownership rule]
key-files:
  created:
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts
    - apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/autosaveStatus/index.ts
    - tests/tests/specs/perm/perm-candidate-editing/autosave.spec.ts
  modified:
    - apps/frontend/src/lib/contestant/components/README.md
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/contestantApp.common.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
    - tests/tests/fixtures/contestant/perm-candidate-editing.ts
decisions:
  - "Saved means stored in the database, answer by answer; on the profile only customData.longText answers autosave (D-02)"
  - "A page leaves a draft out of its leave question and keeps it through Cancel only while the draft is JSON-equal to what its own autosave last staged (checker B1)"
  - "A failed write keeps the draft (also in localStorage) and says so; the next change or Save stores it; logs name the question id and failure kind only"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 05: Autosave helper, status line and the profile Summary

`createAnswerAutosave({ userData })` drafts a staged answer and stores it through `userData.saveAnswers([id])`, one write in flight per question plus one coalesced rerun, with a per-question status (`idle | saving | saved | failed`); `handles(id)`/`keptIds` cover a draft only while it equals what was last staged. `AutosaveStatus` renders an always-present `role="status"` line. The profile's `longText` info questions commit while typing (`commitOn="input"`) and go through the autosave with a status line; the leave question, the Save/Continue label and Cancel count only unsaved changes the autosave does not cover, and Cancel and a confirmed leave call `resetUnsaved({ keep: autosave.keptIds })`.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 51e7bbad8 | feat(205-05): add the answer autosave helper and its status line |
| 2 | e3fd650d1 | feat(205-05): save the profile's long-text answers as they are typed |
| 3 | 5a8b480c2 | test(205-05): long biography saved as typed on the perm-candidate-editing profile |

First code commit `51e7bbad8`, last `5a8b480c2`. Served files for the red script: `answerAutosave.svelte.ts`, the four `autosaveStatus/` source files, the profile `+page.svelte`, the seven `contestantApp.common.json`, `translationKey.ts`.

## Fast verification

- Helper test red (module missing), 6/6 green; `AutosaveStatus` test red (module missing), 4/4 green; profile page: 3 new tests red against 205-04's page, 66/66 green.
- `src/lib/contestant/` + `src/lib/i18n/tests/`: 3134 green. Whole frontend unit suite at `5a8b480c2`: 357 files, 9897 passed, 33 skipped, 0 failed.
- `yarn workspace @openvaa/frontend check`: 0 errors. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0.
- `cd tests && npx eslint` over the touched files: 0; `npx tsc --noEmit -p tests`: 0; `--list` shows the three `autosave:` tests and both `cand-editing-profile-autosaved` scans.
- Acceptance greps: `resetUnsaved({ keep: autosave.keptIds })` 2, `autosave.stage(` 1 in the profile. Planning-id grep: clean.

## Deferred E2E (for the orchestrator)

- Red: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/205-05-red.sh` reverse-applying `git diff 51e7bbad8^ 5a8b480c2 -- <served files above>` under the trap, `--project perm-candidate-editing --grep 'dataset:|biography|cand-editing-profile-autosaved'`. Expected: the three biography tests and both scans fail; `dataset:` passes.
- Green (also 205-04's covering run): check `git log --oneline 4e55513d5..HEAD -- apps packages tests` lists only 205-05 (and 205-06) commits, then `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-05-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`. Targeted set: the gate suite (the profile serves every contestant project that opens it; 205-04's `Input` and store serve every form).
- New titles: `autosave: a long biography is stored once typing pauses, with no Save`; `autosave: a biography left mid-sentence through the menu is stored, nothing is asked, and it is shown on return`; `autosave: a refused write keeps the biography and says it is not saved`; `axe accessibility scan — cand-editing-profile-autosaved` and `(dark)`.
- Deltas against `196-full`: `perm-candidate-editing` +5 (with 205-01 +5, 205-02 +6, 205-03 +8: +24); 205-04 +0; every other project +0.

## For Phase 207 (load model)

Write cadence: at most one `upsert_answers` call per autosaved field per one-second typing pause, plus one when the field is left (native `change`) and one on destroy if a report is pending; one write in flight per question and at most one more queued; all writes of one store serialised. Payload: one answer (`{ [questionId]: { value } }`, or `{ value, info }` for an open answer).

## Split recorded

The `DateQuestion` formats half of todo `2026-11-28-input-textarea-autosave-and-date-formats.md` is not part of UX-02 and stays pending (plan 07 edits the todo).

## Deviations from Plan

1. `expectNoDialog` is folded into the profile fixture's `leaveThroughMenuUnasked()` (records any dialog and asserts none); `failAnswerWrites(page)` returns the function that ends the route (`routeUntilEnded`, the suite forbids `unroute`), so there is no separate `restoreAnswerWrites`.
2. The profile's Cancel is disabled by `hasUnsavedNotAutosaved` too (Cancel with only covered drafts would keep them all).
3. `AutosaveStatus` reads `t` from the component context, so it stays presentational.
4. The page-test fake answers `unsavedProperties` with one stand-in property for a case that sets `hasUnsaved` with no drafted answer, so the existing label tests keep their meaning.
5. The "Save button reads Return" check was not added: the fixture's label kinds cannot tell "Return" from "Save and Return".

## Self-Check: PASSED
