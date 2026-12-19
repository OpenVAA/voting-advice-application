---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 11
subsystem: ui
tags: [admin-kit, select, a11y, wcag-2.5.3, gap-closure]
requires:
  - phase: 241-admin-kit-and-existing-pages-migrated
    provides: "FormField kind=select (241-01), the question-info migration (241-07), the last full run 241-full-r2 (241-10)"
provides:
  - "LanguageSelector rendered as the kit's FormField select: one select style on question-info, accessible name = visible label"
  - "Targeted E2E proof: admin-access and admin-a11y-scan green at delta 0 against 241-full-r2"
affects: [242, 245, argument-condensation after the restack]
tech-stack:
  added: []
  patterns: ["Feature selects are thin wrappers over FormField kind=select, not the shared Select"]
key-files:
  created:
    - apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte.test.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-11-e2e.md
  modified:
    - apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.svelte
    - apps/frontend/src/lib/admin/components/languageFeatures/LanguageSelector.type.ts
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
key-decisions:
  - "LanguageSelector is fixed in place rather than replaced on the page, so every caller (question-info now, argument-condensation after the restack) gets the kit select"
  - "LanguageSelectorProps derives from FormFieldProps minus kind/label/hint/value/children; the id falls through to FormField's $props.id() default"
requirements-completed: [KIT-03]
duration: ~1h10m (one 45-min admin-access run with its dependency chain)
completed: 2026-12-13
---

# Phase 241 Plan 11: Language selector on the kit's select field Summary

**`LanguageSelector` now renders the kit's `FormField kind="select"`. The target-language select on question-info has the same control classes as the election select above it. Its accessible name is its visible label "Target Language" (previously the placeholder `aria-label` overrode it, a WCAG 2.5.3 failure). The help line is tied by `aria-describedby`, and the field still posts `language` and starts on the current locale.**

## Performance

- **Started:** 2026-12-13T19:05Z
- **Completed:** 2026-12-13T20:15Z
- **Tasks:** 2/2
- **Files modified:** 5

## Accomplishments

- `LanguageSelector.svelte` uses `FormField kind="select"`. The label is `adminApp.languageFeatures.targetLanguage.label` and the hint is `...help`. It has one `<option>` per `locales` entry, labelled `lang.<l>`, and no placeholder option. `selected` is still `$bindable(ctx.locale)` and `name` still defaults to `'language'`. The shared `Select` and `getUUID` imports are gone. question-info's `<LanguageSelector name="language" />` is unchanged.
- A new unit test covers the component. It checks that the name comes from `<label for>` alone with no `aria-label`, that `name` defaults to `language` and a given name wins, and that the options are exactly the 3 locales. It also checks the `fi` default, that the help text is in `aria-describedby`, and that the control classes equal those of a bare `FormField kind="select"`. axe passes.

## Task Commits

| Task | Commit | Message |
|---|---|---|
| 1 (RED) | `86e18bf50` | test(241-11): the language selector is named by its label on the kit's select |
| 1 (GREEN) | `33067efff` | fix(241-11): the language selector is the kit's select field |
| 2 | `7d3170d56` | docs(241-11): targeted E2E evidence |

## Verification

**Unit tests:**
- RED at `86e18bf50`: 6 of 6 failed. No select took its name from its label alone, because the shared `Select`'s `aria-label` overrode it.
- GREEN, admin scope (`src/lib/admin src/routes/admin`): 41 files and 494 tests passed. Before this plan it was 40 files and 488 tests.
- Whole frontend unit suite after `yarn build`:

| Files | Tests |
|---|---|
| 441 passed, 1 skipped (442) | 12355 passed, 33 skipped (12388), 0 failed |

**Static checks:** `yarn workspace @openvaa/frontend check` reports 3927 files, 0 errors and 0 warnings. `yarn lint:check` exits 0, markup guard included; its only warnings are pre-existing ones in files this plan did not touch. `grep -n "components/select\|getUUID" LanguageSelector.svelte` prints nothing.

**Targeted E2E** at `33067efff` through `e2e-hold.sh`, judged against `241-full-r2` with `project-pins.mjs`. Neither run was void.

| Run | Project | Wrapper exit | Run total (deps) | Project tests | Delta | Titles |
|---|---|---|---|---|---|---|
| `241-11-admin-access` | admin-access | 0 | 887/887 | 17/17 | +0 | identical |
| `241-11-admin-a11y-scan` | admin-a11y-scan | 0 | 16/16 | 14/14 | +0 | identical |

The summed project delta against `241-full-r2` is 0, so the phase's expected full-run total stays at 1042. Details are in `evidence/241-11-e2e.md`.

## Deviations from Plan

None. The plan was executed as written.

One test-method note: the frontend has no `@testing-library`, so the plan's `getByRole('combobox', { name })` is a small helper. It finds the `<select>` whose `label[for]` text is the name and requires the select to have no `aria-label` or `aria-labelledby`.

## Notes for the orchestrator / verifier

- Per the CLAUDE.md phase rule, this gap plan made targeted runs only. If the phase close needs a full run that includes this fix, the expected total is 1042, which is `241-full-r2` plus a summed delta of 0.
- The verification's optional items were not taken up because the plan does not include them:
  - widen the markup guard to refuse a shared `<Select` in the Admin scope;
  - add a dedicated `adminApp.questionInfo.generate.questionType` key.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: LanguageSelector.svelte, LanguageSelector.type.ts, LanguageSelector.svelte.test.ts, evidence/241-11-e2e.md
- FOUND commits: 86e18bf50, 33067efff, 7d3170d56
