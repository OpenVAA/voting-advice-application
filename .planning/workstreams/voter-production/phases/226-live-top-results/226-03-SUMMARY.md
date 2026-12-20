---
phase: 226-live-top-results
plan: 03
subsystem: frontend entity drawer and i18n catalogues
tags: [svelte5, drawer, i18n, paraglide]
requires: []
provides:
  - "openEntityDrawer(getEntity, onClose, options?: { testId?, excludeTabs? })"
  - "questions.resultsPreview.{title, answerMore, empty, rank, chipLabel, chipLabelWithScore} in en fi sv da et fr lb"
affects: [226-04]
tech-stack:
  added: []
  patterns: ["optional options argument whose absence leaves the payload byte-identical (conditional spread)"]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts
    - apps/frontend/src/lib/dynamic-components/entityDetails/openEntityDrawer.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/questions.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/tests/translations.test.ts
decisions:
  - "excludeTabs is spread into the props only when given, so the routed results drawer's payload stays exactly { entity, class }"
  - "The Danish chipLabelWithScore equals en ('match' is the Danish word, as in components.matchScore.label) and is allowlisted; rank and chipLabel are placeholder-only and the parity test did not flag them"
metrics:
  duration: ~10 min
  completed: 2026-12-20
  tasks: 2
  files: 11
---

# Phase 226 Plan 03: Drawer options and preview copy Summary

`openEntityDrawer` takes an optional third argument, `{ testId, excludeTabs }`. With it, an unrouted caller can open the entity drawer under its own test id and without the `children` tab. Without it, the payload is unchanged: `props()` is `{ entity, class: 'min-h-full' }` and `testId` is `voter-results-drawer`. The preview's six strings are now under `questions.resultsPreview` in all seven catalogues, and `translationKey.ts` has been regenerated.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | openEntityDrawer options | 60e07b230 (test, red), b662c4f06 (feat) | openEntityDrawer.svelte.ts, openEntityDrawer.svelte.test.ts |
| 2 | The preview copy in seven catalogues | f8d56e492 (feat) | messages/*/questions.json, translationKey.ts, translations.test.ts |

## TDD record

- **Task 1, red (60e07b230):** 2 of 8 tests failed. The full-options case got `voter-results-drawer` and no `excludeTabs`. The `excludeTabs`-only case had no `excludeTabs` in `props()`. The 6 existing tests passed, and the existing payload assertion was not changed.
- **Task 1, green (b662c4f06):** 8/8 passed. `testId: options.testId ?? 'voter-results-drawer'` is in place. `git diff` of `routes/(voters)/(located)/results` is empty, so the routed caller still passes two arguments.

## Test counts

- `openEntityDrawer.svelte.test.ts` went from 6 to 8 tests. `src/lib/dynamic-components/entityDetails` has 2 files and 27 tests, all passing.
- `vitest run src/lib/i18n`: 8 files and 3591 tests, all passing. In `translations.test.ts` the count stays at 633. One entry was added to its allowlist (`da` `questions.resultsPreview.chipLabelWithScore`).
- `yarn assert:i18n-catalog-namespaces`: 1447 keys and 0 violations.
- `translationKey.ts` has 6 `questions.resultsPreview` keys. Running `generate:translation-key-type` again leaves the file unchanged.
- Frontend `yarn check`: 4379 files, 0 errors, 0 warnings.
- E2E: none. The plan prescribes no E2E run and changes no rendered UI.

## Copy

`answerMore` uses the project's plural form in every locale: `numQuestions=1` first and `numQuestions=*` last. The `{rank}`, `{name}`, `{score}` and `{numQuestions}` placeholders appear verbatim. In fi and et, `chipLabelWithScore` puts the word before the score ("sopivuus {score}", "sobivus {score}"), as those locales read naturally. sv uses "matchning", fr "de correspondance" and lb "Iwwereneestëmmung", following each locale's `components.matchScore.label`.

**Native review wanted:** the fr, lb, et and da copy, as in phase 225.

## Deviations from Plan

1. **[TDD protocol] Separate red commit.** The plan's verification lists two commits. Task 1 is `tdd="true"`, so the failing tests were committed first as `test(226-03)` (60e07b230), as plans 01 and 02 did. That makes three commits.
2. **Allowlist entry.** The parity test flagged only the Danish `chipLabelWithScore` ("{rank}. {name}, {score} match"). Danish uses "match" for the score label too, so the string was allowlisted rather than changed. The plan allowed for this.

## Threat model

- T-226-05 (navigation out of the flow) is mitigated at the hook. `excludeTabs: ['children']` reaches `EntityDetails` through the payload, which the full-options test pins. Plan 04 passes it from the chip.
- T-226-06 (mismatched label) is accepted. This plan only adds copy.

## Known Stubs

None.

## Flag for Kalle's branch

`apps/frontend/messages/<locale>/questions.json` gained the `questions.resultsPreview` group in all seven locales, appended after `weights`. The risk is textual merge conflicts only.

## Self-Check: PASSED

All modified files exist, and the commits 60e07b230, b662c4f06 and f8d56e492 are in `git log`.
