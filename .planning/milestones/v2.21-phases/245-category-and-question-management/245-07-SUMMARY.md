---
phase: 245-category-and-question-management
plan: 07
subsystem: admin-app questions list (page and components)
tags: [admin-app, questions, svelte5, a11y, e2e, tdd]
requires:
  - buildQuestionList, effectiveStatus, QuestionListSection (245-02)
  - parseQuestionListQuery, serializeQuestionListQuery, hasActiveFilter (245-02)
  - questionReadiness, categoryReadiness, ReadinessReason (245-02/03)
  - the list load and ROUTE.AdminAppQuestions (245-06)
  - LIST_TEST_IDS, admin-questions spec and fixture (245-04, 245-06)
provides:
  - readinessMessage, readinessReasonList, projectLocales, projectLocaleNames (lib/admin/questions/readinessMessages.ts)
  - QUESTION_TYPE_KEYS, CATEGORY_TYPE_KEYS, STATUS_KEYS, displayName (lib/admin/questions/labels.ts)
  - QuestionStatus component
  - QuestionCategorySection component, with the headerActions, rowActions and nameCell snippets and the categoryQuestions prop
  - the /admin/questions list page
affects: [245-08, 245-09, 245-10, 245-11, 245-13, 246]
tech-stack:
  added: []
  patterns: [readiness reasons as codes mapped to messages on the page, Intl.ListFormat joins in the UI locale]
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/readinessMessages.ts
    - apps/frontend/src/lib/admin/questions/readinessMessages.test.ts
    - apps/frontend/src/lib/admin/questions/labels.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionStatus.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionStatus.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionStatus.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.type.ts
    - apps/frontend/src/lib/admin/questions/components/QuestionCategorySection.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/questions/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/page.svelte.test.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-07-e2e.md
  modified:
    - apps/frontend/src/lib/admin/questions/components/index.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "QuestionCategorySection takes an optional categoryQuestions prop (every question of the category, whatever the filters). The category's readiness and each question's position are read from it, so a filter never hides a not-ready question from the category's readiness line."
  - "A field label inside the readiness sentence is lower-cased at its first letter, except in the noun-capitalising locales de and lb."
  - "Names fall back from the UI locale to the default locale and then to the untitled text, through a dedicated displayName helper. The shared translate() was not used because it also falls back to the first value it finds."
  - "A counts read failure shows a role=alert StatusBanner with tone warning, test id admin-questions-counts-failed, and the list is still shown."
  - "The always-mounted page banner admin-questions-status has no message yet. The actions of 245-08 and later plans write to it."
metrics:
  duration: ~45 min
  completed: 2026-12-14
---

# Phase 245 Plan 07: questions list page Summary

This plan builds a read-only questions list at `/admin/questions`. Each category is an `h2` section, in stored order, with a meta line giving its type, question count and status. The section's table shows each question's position, its name with the external id, its type, candidate and party answer counts, and its effective status. A draft that is not ready also shows a readiness line, for example "Not ready to publish: name missing in Suomi and Svenska." The page has five filters stored in the URL, a total line, and empty, no-result, load-failure and counts-failure states. Every component and page state passes axe in the unit tests and in the light and dark E2E scans.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | d55c93fce | test(245-07): failing tests for the status cell and the category section |
| 1 GREEN | b301983f4 | feat(245-07): question status and category section |
| 2 RED | a2ee7bdf7 | test(245-07): failing tests for the questions list page |
| 2 GREEN | 672aba8fb | feat(245-07): questions list page |
| 3 | 5d8783f22 | docs(245-07): targeted E2E evidence |

All of them are pushed to `origin/feat/admin-content-editing`.

## Tests

- **`readinessMessages.test.ts` (10 tests):**
  - the phrase for each reason code
  - languages named by their names, and by their code when they have no name
  - a field label lower-cased at its first letter, but kept as written in `lb`
  - the list joined in `en` ("and") and in `fi` ("ja")
  - the sentence wrapper
  - the project locales, default first
- **`QuestionStatus.svelte.test.ts` (5 tests, 4 axe states):**
  - the visible, draft and hidden-by-category states
  - the readiness line of a draft that is not ready
  - no readiness line for a published question
- **`QuestionCategorySection.svelte.test.ts` (11 tests, 3 axe states):**
  - published, empty and draft-not-ready categories
  - rows in order with their cells
  - the counts shown as unavailable when the counts are null or missing
  - the name fallbacks
  - the category readiness naming a not-ready question that a filter hides
  - the Actions column only with `rowActions`
  - the header-action and name-cell snippets
- **`page.svelte.test.ts` (11 tests, 5 axe states):**
  - sections in order, the total line, the banner and the intro
  - none of the later plans' actions are rendered
  - the filter options, with Any first
  - Election and Constituency are shown only when the project has them
  - constituency options narrowed by the chosen election
  - a submit navigates to the serialized query
  - the filtered total and Clear filters
  - the no-result, empty, load-failure and counts-failure states

In total, 12 component and page states are checked with axe.

## Gates

| Gate | Exit |
|------|------|
| `yarn lint:check` | 0 |
| `yarn workspace @openvaa/frontend check` | 0 (4126 files, 0 errors, 0 warnings) |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 (477 files: 476 passed, 1 skipped; 12788 tests: 12755 passed, 33 skipped). 245-06 ended at 473 files and 12751 tests. |
| `yarn assert:admin-kit-markup` | 0 (117 files, 0 findings) |
| staged-path guard (every commit) | printed nothing |

Acceptance greps:
- `Intl.ListFormat` appears in `readinessMessages.ts`.
- The section has 1 `data-testid="admin-questions-category"` and 1 `tabindex="-1"`.
- The type file mentions `rowActions`, `headerActions` and `nameCell` at least 3 times.
- The page has 0 `variant="main"` and 1 `variant="prominent"`.
- 0 reactive accessors are destructured.
- Each owned `LIST_TEST_IDS` id appears once across the page and the section.

## Targeted E2E (details in `evidence/245-07-e2e.md`)

Each run was made at HEAD `672aba8fb` through the phase hold. Applied versions were `verdict=OK`, the wrapper exited 0, no run was void, restore was ok, and `project-pins.mjs` exited 0.

| Run | Project | Result | Delta |
|-----|---------|--------|-------|
| `245-07-admin-questions` | admin-questions | 4/4 passed | **admin-questions +4**: `list:`, `filters:`, the two `admin-questions-list-states` scans |
| `245-07-admin-a11y-scan` | admin-a11y-scan | 16/16 passed (`A11Y + 2`, A11Y = 14 + 0) | **admin-a11y-scan +2**: `admin-questions-list` light and dark |
| `245-07-voter-journey` | voter-journey | 3/3 passed | **voter-journey 0**, the same titles as the baseline |

Every run was green on its first attempt, so no run was retried.

## Deviations from Plan

1. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, as in 245-01 deviation 1.
2. **[Rule 2] `categoryQuestions` prop on `QuestionCategorySection`.** This prop is additive and optional, and defaults to the section's questions. `QuestionListSection.questions` holds only the questions that match the filters. Computing the category's readiness from it would drop a not-ready, non-draft question that a filter hides, and positions would renumber under a filter. The page passes every question of the category. A unit test covers this case.
3. **[Rule 3] New module `lib/admin/questions/labels.ts`.** It holds the type, category-type and status message keys and `displayName`, the fallback from the UI locale to the default locale. Both the section and the status cell need these, and later plans (245-08 onwards, and 246) can reuse them. The module is not in the plan's file list.
4. **Additive exports from `readinessMessages.ts`:** `projectLocales()` (default first) and `projectLocaleNames()`. Both are read from `staticSettings.supportedLocales`, which is en, fi and sv in this tree (see 245-04).
5. **Field label casing in the readiness sentence.** `fields.shortName` and `fields.info` are capitalised form labels. Inside the sentence ("{field} missing in …") the first letter is lower-cased with the UI locale's rules, except in `de` and `lb`, which capitalise nouns. This is how this plan reads the UI-SPEC's "lower-cased by the sentence's own grammar in each locale".
6. **The row-header id `{question.id}-name` is on the name span inside the `<th>`.** `AdminTable` renders the `<th>` and does not let a cell set its id. The kit is not edited in this phase. A later `aria-describedby="{id}-name"` therefore names the question's name only, without its external id.
7. **The counts-failure banner has a test id, `admin-questions-counts-failed`.** That id is not in `LIST_TEST_IDS`. The banner is `mode="alert" tone="warning"`.
8. **The Task 2 RED commit `a2ee7bdf7` had two `func-style` lint errors in the test file.** The pre-commit hook did not catch them. They are fixed in the GREEN commit `672aba8fb`, and `yarn lint:check` exits 0.
9. **The empty state has no Add category action.** The plan says no control is rendered before its page exists, and Add category arrives in 245-11. The UI-SPEC's empty state names that action, so 245-11 must add it to `EmptyState list.empty`.

## Known Stubs

- **The page banner `admin-questions-status` is mounted with no message** (`+page.svelte`). This is intentional: 245-08 and the following plans write the publish, delete and reorder outcomes into it.
- **The no-categories empty state has no Add category action** (`+page.svelte`). 245-11 adds it, as described in deviation 9.

Neither stub stands in the way of this plan's goal, which is a read-only list.

## Threat Flags

None. The plan's threats are handled as follows:
- **T-245-64:** names render as Svelte text, with no `{@html}`, and the markup guard passed.
- **T-245-65:** the filter form builds its URL only through `serializeQuestionListQuery(parseQuestionListQuery(...))`.
- **T-245-66:** accepted. The page shows counts only.

## Notes for the operator

- The readiness line names locales from `staticSettings.supportedLocales`. In this tree that is en, fi and sv, not the seven locales the UI-SPEC assumes (see 245-04's note).
- 245-11 should add the Add category action to the empty state (deviation 9).
- 245-08 can pass `aria-describedby="{question.id}-name"` and `"{category.id}-heading"` from its snippets. Both ids are rendered.

## Self-Check: PASSED

- The created files exist, including `evidence/245-07-e2e.md` and the three run directories with `summary.json`.
- Commits d55c93fce, b301983f4, a2ee7bdf7, 672aba8fb and 5d8783f22 are in `git log` and on `origin/feat/admin-content-editing`.
