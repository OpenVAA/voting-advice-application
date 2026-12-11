---
phase: 214-ranking-answers-in-the-contestant-app
plan: 01
subsystem: frontend
tags: [contestant-app, ranking, answer-store, autosave, svelte5]
requires:
  - "Phase 213: OpinionQuestionInput's ranking branch reporting every action, [] included"
  - "Phase 212: upsert_answers strips null keys and replies with the whole answers blob"
provides:
  - "entityUserDataState: a stored deletion leaves no saved answer, also across an older re-read"
  - "createAnswerAutosave.stage(questionId, LocalizedAnswer | null)"
  - "Questions overview: an emptied ranking is deleted at once; its open answer is held"
  - "Question page: an emptied ranking is deleted through Save ('Save and Return'), which leads to the questions list; focus fallback to the first enabled answer button"
affects:
  - "Plan 214-02: the profile's [] path, the journey step 18.8 and the closing full run build on this"
tech-stack:
  added: []
  patterns: ["deletion recorded as null in #written and dropped in init's merge"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts
    - apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.test.ts
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/+page.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/page.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts"
decisions:
  - "214-01: D-04 is a widened stage(), not a separate stageDeletion (Claude's discretion in CONTEXT)"
  - "214-01: the store's EntityUserDataState.setAnswer interface was widened to LocalizedAnswer | null; the implementation already took null, the interface did not, and the autosave's Pick of it would not typecheck otherwise. Its resetAnswer doc now names setAnswer(id, null) for a backend deletion"
  - "214-01: deletesStoredAnswer is a $derived over unsavedQuestionIds, the drafted null and a non-empty saved value (Claude's discretion)"
  - "214-01: the question page's open-answer field reads a typed $derived shownInfo (draft/saved info, else the held text), because the inline `answer?.info ?? heldInfo` did not typecheck against Input's textarea union"
metrics:
  completed: 2026-12-10
  tasks: 4
  files: 9
requirements-completed: [CAND-01, CAND-02]
---

# Phase 214 Plan 01: Clearing a ranking on the opinion pages — Summary

A ranking opinion question can now be cleared on the questions overview (stored at once through the autosave) and on its own page (stored through Save, which then leads to the questions list), and the cleared question counts as unanswered because the answer store no longer resurrects a deleted answer from the stale merge (214-RESEARCH Finding 1). The open answer of a cleared ranking is held and stored with the next valid ranking.

**Plan base:** `06cb434874e06df2a5ae5490f833258c4b8b8ab9`

## E2E baseline (plan base)

| Project | `--list` Total at plan base |
|---|---|
| perm-candidate-editing | 820 (dependency chain included) |

Listing in `tests/e2e-runs/214-01-base/perm-candidate-editing.list`. Every project the plan names is in its closure: contestant-journey (3 rows), perm-candidate-editing (37), perm-answers-locked (6), perm-disable-allow-open (3), perm-hide-if-missing-answers (1), perm-hide-hero (1), perm-question-video (4), perm-hide-election-tags (1), perm-hide-category-tags (1), perm-organization-editing (47), perm-unnominated-entities (76), contestant-a11y-scan (41), admin-contestants (46).

## Commits

| Task | Commit | Subject |
|---|---|---|
| 1 | `9d1898351` | fix(214-01): a stored deletion leaves no saved answer, and the autosave stages null |
| 2 | `876e982dd` | feat(214-01): the questions overview deletes an emptied ranking and holds its open answer |
| 3 | `43a64c595` | feat(214-01): the question page stores a cleared ranking through Save and returns to the list |

## Red first

**Task 1 (store, `entityUserDataState.svelte.test.ts` › "a stored deletion")** against HEAD's store:
- "saveAnswers deletes the answer from the saved data and the draft" — red: `expected { value: [ 'a', 'b' ] } to be undefined` (the stale merge).
- "save deletes the answer from the saved data and the draft" — red, same.
- "keeps the deleted answer deleted over an older read of the entity, and takes a newer read as given" — red, same.
- "keeps an answer the reply still holds although null was sent for it" — green at HEAD: a pin that the fix deletes only what the reply lacks.

**Task 1 (autosave, "stages the deletion of a stored answer as null …")**: green at HEAD under vitest (JS ignores the type), red under `yarn typecheck` (`Argument of type 'null' is not assignable to parameter of type 'LocalizedAnswer'`) until the widening, which is the red the plan names.

**Task 2 (overview, `questions/page.svelte.test.ts` › "a ranking")** against HEAD's page: 4 red ("deletes the stored answer once the ranking is emptied …", "holds nothing once a stored ranking without an open answer is emptied …", "drops the draft and writes nothing …", "stages the deletion when a ranking is emptied while its first write is still running"); "stores the held open answer with the next valid ranking after a deletion" passed at HEAD by accident (the out-of-range hold kept the stored info) and was tightened to assert the deletion write first, which made it red; the non-empty out-of-bounds case and the multiple-choice pin are regression pins, green at HEAD. The old "… an emptied one included …" case is rewritten (Finding 7; `grep -c "an emptied one included"` = 0).

**Task 3 (question page, "question page — clearing a ranking")** against HEAD's page: 5 red (the deletion through Save and its target, the held open answer on the field, typed-after-deletion and stored with the next ranking, the no-stored-answer `resetAnswer`, the button focus fallback); "focuses the checked input of the answer, not a button …" is green at HEAD as the pin of the existing input focus.

## Acceptance greps

- `grep -c "LocalizedAnswer | null" answerAutosave.svelte.ts` = 3 (≥ 2)
- overview: `stage(question.id, null)` = 1, `resetAnswer` = 1
- question page: `deletesStoredAnswer` = 5 (≥ 4), `button:not([disabled])` = 1, `ContestantAppQuestions'` = 3
- `git diff --stat 06cb43487 -- apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte apps/frontend/src/lib/components/input apps/frontend/src/lib/components/ranking packages/dev-seed/src/templates/e2e/base.ts` is empty.

## Gates (at `43a64c595`)

| Gate | Exit |
|---|---|
| `yarn build --filter=@openvaa/frontend` | 0 |
| `cd apps/frontend && yarn test:unit` | 0 (429 files passed, 12191 tests) |
| `yarn lint:check` | 0 |
| `yarn format:check` | 0 |
| `yarn typecheck` (frontend) | 0 errors, 0 warnings |

## E2E

One targeted run after the last code commit (`43a64c595`):

| Run directory | Commit | Wrapper exit | Void | counts |
|---|---|---|---|---|
| `tests/e2e-runs/214-01-perm-candidate-editing` | `43a64c595` | 0 | no | total 820, passed 820, failed 0, flaky 0, skipped 0, didNotRun 0 |

`node tests/scripts/e2e-evidence.mjs` confirms it. Titles pinned: the `--list` of `perm-candidate-editing` at `43a64c595`, with line:column stripped, equals the plan-base listing.

| Project | Delta vs plan base |
|---|---|
| perm-candidate-editing (closure) | +0 (820 → 820) |
| contestant-journey | +0 |

The plan adds and renames no E2E test.

## Deviations

- **[Rule 3 — blocking] `entityUserDataState.type.ts` edited.** Not in the plan's file list: its `setAnswer` signature did not take `null`, so the autosave and the pages could not pass it under typecheck. The implementation already accepted `null`; only the interface and its `resetAnswer` doc (which named a non-existent `{ value: null }` convention) changed.
- The store tests' fixture holds no `info` on the stored ranking: `LocalizedEntityData['answers']` is an intersection whose `info` cannot be typed by a literal (plain string vs `LocalizedString`); the info path is covered by the page tests.

## Issues Encountered

None blocking.

## Self-Check: PASSED
