---
phase: 227-small-ports-and-settings
plan: 09
subsystem: docs, skills
tags: [docs, settings, component-docs, skills]
requires: ["227-03", "227-04", "227-05", "227-06", "227-07", "227-08"]
provides:
  - "Publishers' guide entries for matching.distanceMetric, questions.showQuestionNumber, questions.showArgumentsInBasicInfo, elections.fewNominationsWarning"
  - "Developers' settings rows for the six new key paths"
  - "Corrected feature pages (about/features, the-voter-see-when-using, the-statements-or-questions-posed, data-import-and-deletion)"
  - "Regenerated component pages for ElectionSelector, QuestionBasicInfo, RankingInput, RankingDisplay, RankingCompare, QuestionHeading"
  - "context-reactivity lists nominationCounts and electionsWithNominations; the matching skill notes matching.distanceMetric"
affects: [227-10, 227-11]
key-files:
  created: []
  modified:
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/matching/+page.md
    - apps/docs/src/routes/(content)/about/features/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/the-voter-see-when-using/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/the-statements-or-questions-posed/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/data-import-and-deletion/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/electionSelector/ElectionSelector/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/questions/QuestionBasicInfo/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingCompare/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingDisplay/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingInput/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/questionHeading/QuestionHeading/+page.md
    - .claude/skills/components/context-reactivity.md
    - .claude/skills/matching/SKILL.md
decisions:
  - "Generated pages were produced with generate:docs, as in 226-06: generate:component-docs alone writes only apps/docs/scripts/.temp, and the move step copies into the site"
  - "The developers' fewNominationsWarning.thresholds rows have default `none`, because the shipped default is `thresholds: {}`"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 09: Docs and skills for the small ports Summary

The six ports are now documented where publishers and developers look for them. The publishers' guide has entries for the four new settings, and the developers' table has six new rows. The matching page and four feature pages are corrected, the six changed components have regenerated pages, and the two skills name the new accessors and the metric setting.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Settings rows and the publishers' guide | d82199ad7 |
| 2 | Feature pages, generated component pages and skills | 205dc15cd |

## What changed

- **Publishers' app settings page:**
  - `matching.distanceMetric`: `manhattan` (default) or `euclidean`. Directional is not offered, and an invalid value falls back to the default. The entry links to the matching page.
  - `questions.showArgumentsInBasicInfo` and `questions.showQuestionNumber`, in alphabetical order. The first is Voter App only. The second applies in both apps, and while category tags are off the heading shows the number whatever the setting is.
  - `elections.fewNominationsWarning`:
    - `thresholds` per type, a whole number of at least 1 that means "fewer than". Zero nominations never warns.
    - `showIn` takes `results` and/or `picker`. On the election picker it applies only where the constituency is known.
    - It is off until a threshold is set.
    - The counts differ by place: picker counts are published nominations, and the results count is the shown list after `entities.hideIfMissingAnswers`. This covers T-227-11.
    - An invalid value is ignored.
    - The `elections` lead sentence now reads "Apart from `fewNominationsWarning`, these have no effect if there is just one election."
- **Developers' table:** the rows `matching.distanceMetric`, `questions.showArgumentsInBasicInfo`, `questions.showQuestionNumber`, `elections.fewNominationsWarning.showIn`, `.thresholds.candidate` and `.thresholds.organization`, in alphabetical order within each group and padded by Prettier.
- **Matching page:** the "requires a change to the application's source code" sentence is replaced. A project now chooses with `matching.distanceMetric`. The dimensionality paragraph is unchanged.
- **Feature pages:**
  - `about/features`:
    - elections without nominations are disabled, and the only election with nominations is auto-selected
    - the few-candidates warning
    - ranking range labels
    - pros and cons in the basic info
    - the overall question number
    - the metric chosen by a setting
  - `the-voter-see-when-using`: the disabled elections, the auto-selection, and that a deep link still leads to the notice that no candidates or parties are available.
  - `the-statements-or-questions-posed`: `custom_data.rangeLabels` with localized `top`/`bottom`, shown in both apps.
  - `data-import-and-deletion`: the JSON shape of `rangeLabels`. The database does not check it, and the app shows only non-blank labels.
- **Generated component pages:** `generate:docs` changed only ElectionSelector, QuestionBasicInfo, RankingInput, RankingDisplay, RankingCompare and QuestionHeading. The index has no change, because no component was added. A second run produced a byte-identical diff, so the generator is idempotent. Link validation inside `generate:docs` passed.
- **Skills:** `context-reactivity.md` § 1b lists `nominationCounts` and `electionsWithNominations` after `nominationsAvailable`, with one line each. `matching/SKILL.md` notes that the Voter App picks the metric from `matching.distanceMetric` through `utils/matching/distanceMetric.ts`.

## Verification

- Task 1 plan verify: all six keys are in the developers' table, the old matching sentence is gone, both setting names are in the publishers' page, and Prettier is clean on the three pages. **PASS**
- Task 2 plan verify: `generate:component-docs` exits 0, the skills contain the accessors and the setting, `rangeLabels` is on the import page, and `disabledIds`/`optionNotes` are on the ElectionSelector page. **PASS**
- `yarn prettier --check` is clean on every touched file. Each file was named literally, and the generated pages are included.
- `yarn workspace @openvaa/docs generate:docs` exits 0 twice, and the second run adds no diff.

## Deviations from Plan

- **[Rule 3 - Blocking] `generate:component-docs` does not write into the site.** It writes only `apps/docs/scripts/.temp`. `yarn workspace @openvaa/docs generate:docs` (generate, move, navigation, link validation, format) was run to update the generated pages, following the precedent of 226-06. The plan's literal verify command was also run and passes.
- **The publishers' `showQuestionNumber` wording was corrected in Task 2's commit.** The Task 1 wording could be read as the setting controlling the tags-off case, but tags off always shows the number. The regenerated QuestionHeading page made this visible, and the fix landed in 205dc15cd.
- STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, as the orchestrator instructed, although the plan's verification asked for it.

## E2E

No E2E run, delta 0. Only docs and skills changed.

## Notes for plans 10-11

- No product code changed. The docs now state behaviour that the throwaway specs can check against:
  - the picker counts are published nominations, and the results count is the shown list
  - election-picker warnings appear only where the constituency is known
  - an election without nominations is disabled with "No candidates yet"
- Phase 229's docs check can grep the publishers' page for the four setting names and the developers' table for the six key paths.

## Self-Check: PASSED

- Commits d82199ad7 and 205dc15cd exist on `feat/voter-production-readiness`.
- Every file in key-files is modified in those commits.
