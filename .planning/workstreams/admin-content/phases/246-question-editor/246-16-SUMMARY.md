---
phase: 246-question-editor
plan: 16
subsystem: admin-question-editor
tags: [semantic-diff, edit-05, d-15, tdd, e2e-targeted]
requires:
  - phase: 246-question-editor
    provides: "semanticDiff (246-06), its browser and server callers (246-09, 246-10), ruling D-15 (246-15)"
provides:
  - "semanticDiff: a filled-in choice label translation is not choiceLabel; a changed or cleared non-empty label still is"
  - "UI-SPEC D1 choiceLabel row and RESEARCH Pitfall 6 / Open Question 3 state ruling D-15"
  - "Targeted admin-questions (66/66) and admin-a11y-scan (18/18) green at the code commit, delta 0"
affects: [246-17, 246-18]
tech-stack:
  added: []
  patterns: ["a label locale counts as changed only when its stored trimmed text is non-empty"]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-16-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/semanticDiff.ts
    - apps/frontend/src/lib/admin/questions/semanticDiff.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionForm.svelte.test.ts
    - apps/frontend/src/lib/server/admin/questionEditor.test.ts
    - .planning/workstreams/admin-content/phases/246-question-editor/246-UI-SPEC.md
    - .planning/workstreams/admin-content/phases/246-question-editor/246-RESEARCH.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
key-decisions:
  - "D-15 implemented in labelChanged: a project locale the form carries counts only when its stored trimmed text is non-empty; then any difference, clearing included, is choiceLabel. Plain-text stored labels are still read as the default-locale text."
requirements-completed: [EDIT-05]
duration: ~55min
completed: 2026-12-15
---

# Phase 246 Plan 16: Filled-in choice label ruling (D-15) Summary

`semanticDiff` now ignores a choice label filled into a locale whose stored text was empty, whitespace-only or missing, while a changed or cleared non-empty label stays `choiceLabel`. The browser and the server's confirm re-check both use the function, so both follow the rule. Unit, component and server tests were seen red before the change.

## Performance

- **Duration:** about 55 min, including two E2E runs of about 8 min each and a stack restart
- **Completed:** 2026-12-15
- **Tasks:** 2
- **Files modified:** 4 source/test, 3 planning docs plus one new evidence file

## Accomplishments

- **The rule as implemented:** for each project locale the form carries, `labelChanged` sets `was = (before[locale] ?? '').trim()` and reports a change when `was !== '' && was !== (form text).trim()`. `before` is the stored record, or `{ [defaultLocale]: text }` for a plain-text label. The `Object.hasOwn` guard and the change's position, id and label output are unchanged. The TSDoc of `semanticDiff` and `labelChanged` states the rule.
- **Tests:** in `semanticDiff.test.ts`, fills from `''`, from a missing key and from whitespace-only text each give `[]`. A plain-text label gets `[]` for an `sv` fill and a `choiceLabel` at position 3 for an `en` change. A non-empty label changed or cleared gives a `choiceLabel`. A mixed fill plus change gives one item. The test that pinned the old contract ("the contract as written") was replaced. `questionEditor.test.ts` has two new cases: filling a missing `fi` on an answered question saves (200, written), and changing a non-empty `en` answers 409 `confirm` with one `choiceLabel`. In `QuestionForm.svelte.test.ts`, filling the empty or missing `sv` labels on the answered form submits with no dialog.
- **Contract:** UI-SPEC D1's `choiceLabel` row and the paragraph below the table now state D-15, with the copy unchanged. RESEARCH Pitfall 6 notes the ruling, and Open Question 3 is RESOLVED (operator, D-15).
- **E2E:** `admin-questions` 66/66 and `admin-a11y-scan` 18/18 passed at `309ebcf62`. Neither run was void, and `project-pins.mjs` gave verdict OK for both.

## RED run (Task 1, before `semanticDiff.ts` changed)

`yarn test:unit` on the three files: 6 failed and 92 passed. The failing titles:

- `semanticDiff > finds nothing when a label is filled in a locale whose stored text was empty`
- `semanticDiff > finds nothing when a label is filled in a locale the stored label lacks`
- `semanticDiff > finds nothing when a label is filled in a locale whose stored text was whitespace only`
- `semanticDiff > reads a plain-text stored label as the default locale`
- `saveQuestionEdit > filling in a missing choice label translation of an answered question → written without confirmation`
- `QuestionForm — semantic-change confirmation > does not ask when a choice label is filled in a locale whose stored text was empty`

As expected, the clear, change, mixed and server confirm cases passed under the old rule. After GREEN, the three files passed 98/98. The full frontend unit suite passed (497 files, 13493 tests). `yarn check` reported 0 errors and 0 warnings, and eslint and prettier were clean.

## E2E pin audit

Every `choiceLabel(` / `fillChoice(` site in `tests/tests` is listed in `evidence/246-16-e2e.md`. The two answered-question sites (`admin-questions.spec.ts:1619` and the confirm scan's `reach` at `:1882`) change choice 0's non-empty `en` label, so they remain semantic. `fillNewQuestion` (`:111`) fills a new question, which has no diff. No E2E test pinned the old rule, and none was added.

## Targeted runs and deltas

| Run | Result | Delta vs 245-full | From this plan |
|-----|--------|-------------------|----------------|
| `tests/e2e-runs/246-16-admin-questions` | wrapper 0; 68/68 (66 project) | +24 | 0 |
| `tests/e2e-runs/246-16-admin-a11y-scan` | wrapper 0; 20/20 (18 project) | +2 | 0 |

## Task Commits

1. **Task 1 RED:** `f8e4e4848` test(246-16): failing semantic-diff cases for filled-in choice labels
2. **Task 1 GREEN:** `309ebcf62` fix(246-16): a filled-in choice label translation is not a semantic change
3. **Task 2:** `7a08c6c63` docs(246-16): choiceLabel ruling in UI-SPEC and research; targeted E2E

## Deviations from Plan

**1. [Rule 3 - Blocking] Stack lock held by dockerd**
- **Found during:** Task 2, first `admin-questions` hold
- **Issue:** I ran `openvaa-stack-up` under `flock` on the stack lock. The `dockerd` it starts (with `setsid nohup`) inherited the lock's file descriptor, so `e2e-hold.sh` waited on the lock for more than 10 minutes without starting.
- **Fix:** killed the waiting hold. It had not reset the database or created a run directory. I stopped `dockerd` with SIGTERM, which touched no volume, and re-ran `openvaa-stack-up` with fd 3 closed. Both runs were made after that, and the lock was free between them.
- **Files modified:** none (recorded in `evidence/246-16-e2e.md`)

**2. [Plan detail] Fixture choice in the QuestionForm case**
- The edit fixture `QUESTION` has no empty label, so the new component case passes `renderEdit` a question override. In it, choice 1 has `sv: ''` and choice 2 has no `sv` key, and the test fills both. This covers the empty case and the missing case in the browser.

**3. [Plan detail] `246-applied-versions.txt`**
- `e2e-hold.sh` appended one line per run (verdict OK). That file is committed with Task 2 even though the plan's `files_modified` does not list it.

No plan-provided check command was broken. Both automated verify blocks passed as written.

## Known Stubs

None.

## Next

246-17 (ruling D-14: app-shared separate modules), then 246-18 (the phase's full run).

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/admin/questions/semanticDiff.ts (contains `was !== ''`)
- FOUND: .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-16-e2e.md
- FOUND commits: f8e4e4848, 309ebcf62, 7a08c6c63
