---
phase: 246-question-editor
plan: 12
subsystem: admin-e2e
tags: [admin, questions, editor, e2e, pgtap, a11y, negative-control]
requires:
  - phase: 246-11
    provides: "edit route, adminQuestionEditor page object, readQuestion, baseAnsweredQuestion, cat-editor owned rows"
provides:
  - "Admin client: baseAnsweredQuestionOfType, baseQuestionByExternalId, answeringCandidateNames, recordQuestion / recordedQuestionIds / restoreQuestion (module-scoped record)"
  - "Editor page object: choiceLabel, setting, refusedBanner, confirmDialog, leaveDialog, cancelDialog"
  - "admin-questions: 3 editor tests + scan pairs admin-question-editor-confirm / -leave (+7)"
  - "pgTAP 81: two GUARD cells, a relabel of an answered question's choices is accepted and keeps answers and ids (plan 39)"
affects: [246-13, 246-14, 246-15]
tech-stack:
  added: []
  patterns:
    - "A base row a test opens is recorded first and restored and asserted in afterEach. The record is module-scoped so scans (which build their own steps) share it"
    - "A negative-control schema mutation is applied through psql inside the stack hold and removed by yarn db:reset in the same hold"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-12-locale-audit.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-12-db.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-12-pgtap-green.txt
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-12-e2e.md
  modified:
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - apps/supabase/supabase/tests/database/81-question-integrity-guards.test.sql
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
key-decisions:
  - "Confirm-write data choice is option (c): every base answered choice question's en/fi/sv labels are read by a concurrent anchor spec. Confirm-writes is proven at the component, route, writer and pgTAP layers. In the browser, the OV012 test shows a confirmed save reaches the database"
  - "The dialogs carry no test id of their own and product code is off limits, so the tests find them by role and catalogue title. No EDITOR_TEST_IDS were added"
  - "The relabel pgTAP cell compares the stored choices with the relabelled ones, so it fails when the relabel is refused, not only when answers change"
requirements-completed: [EDIT-02, EDIT-05, EDIT-06]
duration: 45min
completed: 2026-12-15
---

# Phase 246 Plan 12: Answer-aware confirmation and leave guard Summary

**On real answered base rows, the browser now proves three things: the semantic-change confirmation (with its counts and Cancel), the database's OV012 refusal after a confirmed save, and the leave guard. None of these tests writes a shared row. A pgTAP pair proves the database half of "confirm writes": relabelling an answered question's choices is accepted and keeps every answer and id. Every new check was seen failing under a negative-control mutation, and admin-questions passed 61/61 (+19 against 245-full, +7 from this plan).**

## Performance

- **Duration:** about 45 min
- **Completed:** 2026-12-15
- **Tasks:** 3 of 3
- **Files:** 3 test files changed, 4 evidence files created

## Accomplishments

- **Audit (`verdict: option-c`).**
  - The editor renders choice labels only for `projectLocales()` = `en`, `fi`, `sv`.
  - The `en` labels of the info choice and ranking questions are asserted by `voter-journey` and `contestant-journey`. The Likert labels are rendered by their walks.
  - `fi`/`sv` labels of every base answered question are rendered on CA-AA-1's profile, overview and preview, which `contestant-entry-phone` measures in Finnish and Swedish. CA-AA-1 is nominated in every constituency.
  - All three projects are anchors running alongside `admin-questions`.
  - An owned answered question would need a publish window (OV011).
- **Fixture.**
  - `baseAnsweredQuestionOfType(type)` and `baseQuestionByExternalId(externalId)` (throws unless exactly one row matches).
  - `answeringCandidateNames(id)`: full and last names only. A bare first name such as `Hidden` is an ordinary word on the page.
  - `recordQuestion`, `recordedQuestionIds` and `restoreQuestion`. `restoreQuestion` writes choices and `custom_data` back only when they differ, then asserts every recorded column except `updated_at`.
  - Page-object steps for the choice label, a setting, the refused banner and the two dialogs.
- **pgTAP.** Two `GUARD:` cells in Section 2 on QS, then QS is restored to the fixture choices. `plan (37)` → `plan (39)`, and the header sentence is extended.
- **E2E.** Three tests, two scan pairs, an `afterEach` that restores and asserts every recorded base question, and a header update ("What it writes" and the cases).

## Task Commits

1. **Task 1: Field audit and answer-aware fixture**: `4466fbd20` (test)
2. **Task 2: pgTAP relabel cells**: `6c762e278` (test, `[db]`)
3. **Task 3: E2E tests and scans**: `28c282924` (test); evidence in `3875b9e61` (docs)

## pgTAP

| Run | Result |
|---|---|
| Green (`246-12-pgtap-formatted` gate, 00-helpers then 81) | Files=2, Tests=48, All tests successful |
| Control: `validate_question_type_change` given a first check that raises OV012 on any choices change of an answered question (psql only) | 81: **Failed 2/39, tests 10-11**, exactly the two relabel cells; everything else ok |
| Restore: `yarn db:reset` in the same hold (`mutation present: false`), then green again | Files=2, Tests=48, PASS |

The later-QS check: only the Section 7 `bulk_import` of `guard_q_s` names QS's choices, and it names the fixture's choices, which the restore puts back. No later cell reads a label.

## E2E

| Run | Dir | HEAD | Result |
|---|---|---|---|
| Red A (mutations 1-3) | `tests/e2e-runs/246-12-red` | `6c762e278` + uncommitted tests | 63 total, 56 passed, **7 failed: exactly the 7 new tests** |
| Red B (mutation 2 only) | `tests/e2e-runs/246-12-red-b` | same | 62 passed, **1 failed: the refusal test, at the banner text** (generic failure text shown) |
| Green | `tests/e2e-runs/246-12-admin-questions` | `28c282924` | **63/63**, wrapper exit 0, not void; `project-pins.mjs` exit 0, verdict OK |

The mutations were D1's `openModal` replaced with a no-op, the `answers` refusal key returning `errors.writeFailed`, and `beforeNavigate` returning first. All three were reverted, and `git diff --name-only -- apps packages` is empty.

**Project delta against 245-full:** `admin-questions` 42 → 61 (**+19** in total, **+7** from this plan), 19 ADDED, 0 REMOVED. No other project is affected: the fixture and data module are imported only by this spec, and no product source changed.

**Title pins (ADDED by this plan):**

- `editor: changing a choice of an answered question asks first with its answer counts, and Cancel writes nothing`
- `editor: a confirmed change that would invalidate stored answers is refused with a banner that names no candidate`
- `editor: leaving with unsaved changes asks first, and Cancel keeps what was typed`
- `axe accessibility scan — admin-question-editor-confirm` and `(dark)`
- `axe accessibility scan — admin-question-editor-leave` and `(dark)`

## Gate exits

| Gate | Exit |
|---|---|
| `yarn lint:check` (after the Task 1 fixture) | 0 |
| `npx tsc --noEmit -p tests/tsconfig.json`; eslint and prettier on the spec and fixture | 0 |
| `yarn assert:comment-hygiene` (Task 2 and Task 3) | 0 |
| `yarn assert:a11y-scan-wiring` | 0 |
| Both staged-path guards, before every commit | empty |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] GitHub push protection rejected the pgTAP evidence**
- **Found during:** Task 2 push.
- **Issue:** `yarn db:reset` prints the local stack's `db:status` JSON, including the local demo keys. That JSON was in `246-12-pgtap-green.txt`, and secret scanning blocked the push.
- **Fix:** The line was replaced with a marker saying it was removed, and the unpushed commit was amended. No force-push was needed. The E2E evidence was checked for the same patterns (0 matches).
- **Commit:** `6c762e278`

**2. [Plan wording] No new `EDITOR_TEST_IDS`**
- The confirm and leave dialogs and the change list have no test ids in the product. This plan commits no product source, so the page object finds the dialogs by role and catalogue title, and the change list by `listitem`. `confirm` and `leaveConfirm` were already there.

**3. [Plan wording] The refusal key is `answers`, not `answersInvalidated`**
- Mutation 2 changed `questionRefusalKey`'s `'answers'` case, which is the type the writer gives OV012.

**4. [Rule 2 - Proof gap] A second control run for the refusal banner**
- In red run A, mutation 1 stops the refusal test at the dialog, so mutation 2 was never exercised. Red run B (mutation 2 only) showed the refusal test failing at the banner text. Only that test failed.

**5. [Plan wording] The confirm scan is not closed with Cancel**
- `declareLightAndDarkScans` has no step after the scan, so the test ends with D1 open and nothing sent. The `afterEach` restore-and-assert proves that the recorded base row is unchanged.

**6. [Strengthening] The second pgTAP cell compares the stored choices with the relabelled ones**
- If it compared only answers and ids, it would pass under the control mutation, because a refused relabel also keeps them. It now also asserts that the relabel was stored, and with that it failed under the mutation as the plan expects.

## Known Stubs

None.

## Threat Flags

None. T-246-48 (base rows are only cancelled or refused, each test asserts its record, and the `afterEach` restores and asserts), T-246-49 (no UUID and no candidate full or last name in `document.body.innerText`) and T-246-50 (mutations never staged, the guards empty, the psql mutation removed by `db:reset` and green again) are mitigated as planned.

## Self-Check: PASSED

- FOUND: evidence/246-12-locale-audit.md, 246-12-db.md, 246-12-pgtap-green.txt, 246-12-e2e.md
- FOUND: tests/e2e-runs/246-12-red, 246-12-red-b, 246-12-admin-questions
- FOUND: commits 4466fbd20, 6c762e278, 28c282924, 3875b9e61
