---
phase: 246-question-editor
plan: 06
subsystem: admin question editor, semantic-change confirmation
tags: [semantic-diff, confirmation, edit-05, edit-02, tdd, a11y]
requires: [246-01, 246-05]
provides:
  - "semanticDiff.ts: semanticDiff, needsConfirmation, SemanticChange, SemanticChangeCode, SEMANTIC_CHANGE_ORDER, SemanticDiffInput, CategoryType, ScopePart"
  - "components/SemanticChanges.svelte (+ .type.ts): the D1 change list"
affects: [246-09, 246-10]
tech-stack:
  added: []
  patterns: ["one pure diff run in the browser to open D1 and on the server against the re-read row", "change list worded from raw change data by catalogue keys and Intl.ListFormat"]
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/semanticDiff.ts
    - apps/frontend/src/lib/admin/questions/semanticDiff.test.ts
    - apps/frontend/src/lib/admin/questions/components/SemanticChanges.svelte
    - apps/frontend/src/lib/admin/questions/components/SemanticChanges.type.ts
    - apps/frontend/src/lib/admin/questions/components/SemanticChanges.svelte.test.ts
  modified: []
decisions:
  - "The bounds change carries the question type (`{ code: 'bounds'; type; keys }`), an addition to the contract, so the list can name a ranking question's limits Fewest/Most ranked"
  - "On a type change only the limits both types have are compared; a type change into or out of a choice type is the type change alone"
  - "choiceValue is reported only when both the stored and the new type are singleChoiceOrdinal; other choice-to-choice type changes compare labels, removals and additions"
  - "A choice label compares only in project locales the form carries, matching the save's merge which keeps a locale the form did not post"
  - "A removed choice with no label in either locale is named by its id (editor.choices.id), since it has no position"
  - "The default locale in SemanticChanges is projectLocales()[0], as CategoryForm does"
metrics:
  duration: ~25 min
  completed: 2026-12-14
  tasks: 2
  files: 5
---

# Phase 246 Plan 06: Semantic diff and change list Summary

A pure `semanticDiff` that finds every edit that changes what stored answers mean (type, category type, choice label, value, removal, addition, limits, scope; choices by id, scope as sets) in a fixed order, `needsConfirmation` for the D1 gate, and `SemanticChanges.svelte`, which words each change in the admin's language.

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | semanticDiff, RED then GREEN | f5d766001 (test), 3a793b4fa (feat) |
| 2 | SemanticChanges component, RED then GREEN | b1c49eded (test), 0a2be0d7f (feat) |

## Verification

- `semanticDiff.test.ts`: 19 tests green. They include the choices-moved-only negative control (EDIT-02, ids and values unchanged, `[]`), a same-category-type move (`[]`), the text- and flag-only case (`[]`), numeric versus text ids, and ordering.
- `SemanticChanges.svelte.test.ts`: 3 tests green, with every code present and `expectNoAxeViolations` run.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn assert:admin-kit-markup`: 0 findings. `yarn assert:comment-hygiene`: 0 violations. ESLint and Prettier are clean on all five files.
- Acceptance greps: the 3 exports; `expectNoAxeViolations` 3 times; `adminApp.questions.editor.changes` 4 times; no English literal (0).
- **No E2E run.** No route, spec or fixture changed, and no page imports these modules until 246-09/246-10. Plan 246-10 mounts the component and adds it to the barrel.

## TDD Gate Compliance

RED commits come before GREEN commits for both tasks. Each RED run failed: the diff stub threw on all 19 tests, and the component's import failed to resolve.

## Deviations from Plan

- **[Rule 2 - Missing functionality] `bounds` carries the question type.** The contract's `{ code: 'bounds'; keys }` does not tell the component whether the question is a ranking question, but the list must name those limits `minRanked`/`maxRanked`. I added `type: QuestionType` to the bounds change. This is an addition, and every other field is as contracted. 246-09 and 246-10 should use the shape in `semanticDiff.ts`.

No other deviations.

## Validation codes

This plan adds no validation codes. The `notNumber` message from 246-05 is still owed by 246-08/246-10.

## Items for the operator

- Treat a label going from empty to text in one locale as non-semantic? (UI-SPEC change; not done.) The code follows UI-SPEC D1 `choiceLabel` as written: filling in a missing translation of an answered question's choice opens D1, and a test pins that behaviour.

## Known Stubs

None.

## Self-Check: PASSED

All five files exist, and commits f5d766001, 3a793b4fa, b1c49eded and 0a2be0d7f are on `feat/admin-content-editing`.
