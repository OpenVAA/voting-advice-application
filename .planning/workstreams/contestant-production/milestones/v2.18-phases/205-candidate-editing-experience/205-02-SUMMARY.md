---
phase: 205-candidate-editing-experience
plan: 02
subsystem: components/input, tests/perm
tags: [UX-04, input, reorder, a11y]
requires: [205-01]
provides:
  - Move up / Move down controls for an ordered select-multiple (Input.handleMoveOption)
  - ordered-choices.spec.ts on perm-candidate-editing
affects: [205-03, 205-04]
tech-stack:
  added: []
  patterns: [focus kept after tick(), polite live region for a move]
key-files:
  created:
    - apps/frontend/src/lib/components/input/Input.reorder.svelte.test.ts
    - tests/tests/specs/perm/perm-candidate-editing/ordered-choices.spec.ts
  modified:
    - apps/frontend/src/lib/components/input/Input.svelte
    - apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte
    - apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
decisions:
  - "Reordering is Move up / Move down icon buttons; by pointer means clicking them; drag-and-drop may come later on the same Input.handleMoveOption (operator decision 2026-11-30, D-04)"
  - "Each move button is named `Move {option} up|down, {label}`, as the Deselect button appends the label, so two ordered inputs never share a button name"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 02: Reorder the chosen values of an ordered multiple choice Summary

An ordered `select-multiple` with two or more chosen values (not locked or disabled) gives each chosen row a Move up and a Move down icon button, disabled at the ends; a move reorders `value` through `Input.handleMoveOption`, calls `onChange`, keeps focus on the moved option's button (its other one when the pressed one is now disabled) and is announced in a polite live region.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 0c028a8bc | feat(205-02): move the chosen values of an ordered multiple choice up and down |
| 2 | a6d7347bf | test(205-02): reorder ordered choices on the perm-candidate-editing profile |

First code commit `0c028a8bc`, last `a6d7347bf`. Served files of the diff (for the red script): `apps/frontend/src/lib/components/input/Input.svelte`, `apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte`, `apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts`, `apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/components.json`, `apps/frontend/src/lib/types/generated/translationKey.ts`.

## Fast verification

- `Input.reorder.svelte.test.ts`: 4 behaviour tests red before the change (the 3 "no buttons" cases pass either way), 7/7 green after; all 261 tests under `src/lib/components/input/` green.
- Whole frontend unit suite (shared component DOM changed): 9843 passed, 1 failed, 33 skipped — the one failure was 205-03's red-first `entityPageOf('questions/all')` case, written while the suite ran; green in 205-03's run.
- `yarn workspace @openvaa/frontend check`: 0 errors (after `yarn generate:translation-key-type`; the generated `translationKey.ts` is committed).
- i18n catalogue tests green after `yarn paraglide:compile` (generated, git-ignored).
- `cd tests && npx eslint` over the touched files: 0; `npx tsc --noEmit -p tests`: 0.
- `--list --project perm-candidate-editing` lists the four `ordered:` tests and both `cand-editing-profile-reorder` scans.
- `git diff` of `Input.svelte` touches no textarea or multilingual line. Planning-id grep: clean.

## Deferred E2E (made by 205-03's red script and covering run, then by the orchestrator)

- New titles (`perm-candidate-editing`): `ordered: chosen languages are reordered by pointer, and the order is saved`; `ordered: chosen languages are reordered by keyboard, with focus kept on the moved value`; `ordered: a single chosen language shows no move buttons`; `ordered: at 320 px wide the chosen rows and their move buttons fit`; `axe accessibility scan — cand-editing-profile-reorder` and `(dark)`.
- Expected red without this plan's served diff: the two reorder tests, the 320 px test and both reorder scans fail; `ordered: a single chosen language…` passes.
- Projects reaching an `Input`: every contestant and admin form, so the targeted green run is the covering `--project perm-closed-project` run.
- Delta against `196-full`: `perm-candidate-editing` +6 (4 tests, 2 scans); every other project +0.

## Deviations from Plan

1. **[Rule 3] A test id on each chosen option's label** (`input-option-chosen`, in commit a6d7347bf): the fixture needs the chosen rows' order and a row to measure; the rows had no handle. testIds are flat under `shared` (`inputOptionChosen`, `inputOptionMoveUp`, `inputOptionMoveDown`, `inputOptionMoveStatus`) rather than a `shared.input` subtree, matching the file's shape.
2. The fixture's `expectMoveFocused` and `expectMoveAnnounced` take the question label as well, to scope to one input.

## Self-Check: PASSED
