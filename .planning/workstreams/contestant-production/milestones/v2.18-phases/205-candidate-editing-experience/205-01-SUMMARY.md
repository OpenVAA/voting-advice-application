---
phase: 205-candidate-editing-experience
plan: 01
subsystem: contestant-app/profile, dev-seed, tests/perm
tags: [UX-01, perm-dataset, profile, grouping]
requires: []
provides:
  - perm-candidate-editing template, triad and chain link (last PERM_CHAIN entry)
  - infoQuestionGroups helper
  - grouped profile (headings only with two or more categories)
affects: [205-02, 205-03, 205-04, 205-05, 205-06, 205-07]
tech-stack:
  added: []
  patterns: [perm triad, declareScans light/dark, top-level snippet for a repeated item]
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-candidate-editing.ts
    - apps/frontend/src/lib/contestant/utils/infoQuestionGroups.ts
    - apps/frontend/src/lib/contestant/utils/infoQuestionGroups.test.ts
    - tests/tests/utils/permCandidateEditingData.ts
    - tests/tests/setup/perm/perm-candidate-editing.setup.ts
    - tests/tests/setup/perm/perm-candidate-editing.teardown.ts
    - tests/tests/fixtures/contestant/perm-candidate-editing.ts
    - tests/tests/specs/perm/perm-candidate-editing/profile-categories.spec.ts
  modified:
    - packages/dev-seed/src/templates/index.ts
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts
    - tests/playwright.config.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
decisions:
  - "Category headings on the one profile page, no app setting, no Expander; locked info questions stay in the identity section (D-01)"
  - "Headings render only when the context offers two or more info categories; one category keeps the flat list (operator decision 2026-11-30)"
  - "One perm dataset for the phase, perm-candidate-editing, one spec per requirement, last PERM_CHAIN entry, workers 1 (D-05)"
metrics:
  completed: 2026-12-01
  status: complete (deferred E2E made: tests/e2e-runs/waveB-final-full, 872/872)
---

# Phase 205 Plan 01: Grouped profile and the perm-candidate-editing dataset Summary

The profile groups its editable info questions under `<section aria-labelledby>` + `<h3>` category headings when they span two or more categories (flat list otherwise), through a pure `infoQuestionGroups` helper; the phase's perm dataset `perm-candidate-editing` exists with its triad, chain link and the UX-01 spec with two scans.

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | 7252456ac | feat(205-01): add the perm-candidate-editing dataset |
| 2 | a48d8d2b7 | feat(205-01): group the profile's info questions under their categories |
| 3 | 355acdd43 | test(205-01): add the perm-candidate-editing chain link and the grouped-profile spec |

First code commit `7252456ac`, last `355acdd43`. The served file of the red step: the profile `+page.svelte` (its diff is in `a48d8d2b7` only).

## Fast verification (wave B rules: E2E deferred)

- `packages/dev-seed`: `yarn vitest run --exclude 'tests/integration/**'` → 73 files, 1153 tests passed (built-in censuses `nominationShapeCensus.builtins` and `assertKnownRowProps.builtins` included). The integration tier fails in this worktree because no root `.env` exists (`SUPABASE_URL` unset while a stack answers on 54321) — environment, unrelated to the template; it writes the shared database, so it was not forced here.
- Helper test red (module missing) then green (4 tests). Profile page test: the new grouping test red against the unchanged page, green after; 63/63.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `cd tests && npx eslint` over the new and touched files: 0 errors; `npx tsc --noEmit -p tests`: 0 errors.
- `npx playwright test --list --project perm-candidate-editing` lists the 5 new spec titles plus setup and teardown; `--list --project perm-closed-project` includes all 7 (the new link is in its dependency closure).
- Whole frontend unit suite and `yarn lint:check`: run after 205-02 (see 205-02-SUMMARY).
- Planning-id grep on added lines: clean.

## Deferred E2E

The plan's red and covering green runs, for the orchestrator on the merged wave tree:

- Red: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash tests/e2e-runs/205-01-red.sh`, with `FIRST=7252456ac LAST=355acdd43`, `F=("apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte")`, `--project perm-candidate-editing --grep 'dataset:|profile:|cand-editing-profile-grouped'`. Expected: `profile: the info questions are grouped…` and both `cand-editing-profile-grouped` scans fail; `dataset:` and `profile: a save from the grouped profile…` pass. (A red half on the merged tree may instead be shown against the pre-change parent, per the operator ruling.)
- Green: `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/205-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-01-perm-closed-project --no-db-reset --no-watch --project perm-closed-project'`.
- Projects the profile page serves: `contestant-journey`, `contestant-entry-phone`, `contestant-a11y-scan`, `perm-organization-editing`, `perm-unnominated-entities`, `perm-candidate-editing` — all inside the `perm-closed-project` closure.
- New titles (`perm-candidate-editing`): `dataset: the editor signs in to the candidate's home`; `profile: the info questions are grouped under their categories, in order`; `profile: a save from the grouped profile stores its answers`; `axe accessibility scan — cand-editing-profile-grouped` and its `(dark)` twin.
- Deltas against the last full run on record (`196-full`, 773/773): `perm-candidate-editing` +5, `data-setup-perm-candidate-editing` +1, `data-teardown-perm-candidate-editing` +1, every other project +0.
- `tests/e2e-runs/205-db-check.sh` content: exactly the script in 205-01-PLAN.md's conventions block (not created here; E2E deferred).

## Deviations from Plan

1. **[Rule 3] The page groups only when the context offers two or more categories.** The page test's existing fake questions carry no `category`, and the real context only lists editable questions of its listed categories, so `editableInfoGroups` is computed only for `infoQuestionCategories.length > 1` (and headings still need two non-empty groups). Same behaviour as planned, no crash on a fake with no categories.
2. **The one-category page test passes against the unchanged page** (it pins "unchanged"), so only the two-category test could be shown red.
3. The editable item is a top-level `{#snippet infoQuestionItem}` shared by the grouped and the flat branch, outside `MainContent` so that it is not passed to it as a prop.
4. The fixture registers `contestantEntityHomePage` and `contestantEntityPages` beside the listed fixtures (the `dataset:` test and the scans' `reach` need them).

## Not done (follow-up)

The todo's one-page-per-category layout and an app setting for how info categories are shown (`hidden` / `on-same-page` / `on-own-pages`) are not built; the todo moves to completed only at the phase close.

## Self-Check: PASSED
