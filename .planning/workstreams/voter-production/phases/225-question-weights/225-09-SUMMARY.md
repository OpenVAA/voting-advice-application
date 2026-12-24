---
phase: 225-question-weights
plan: 09
subsystem: docs
tags: [docs, question-weights, auto-advance]
requires: [225-07, 225-08]
provides:
  - publishers' app-settings entries matching.questionWeights and questions.autoAdvance
  - developers' app-settings table rows for both keys
  - feature pages (the-voter-see-when-using, preparing/matching, about/features) describe voter weights as shipped; no post-questions review step
  - generated QuestionWeightInput page; regenerated QuestionChoices, OpinionQuestionInput, IntroSteps, EntityOpinions, EntityDetails pages and the index
affects: [225-10]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/questions/QuestionWeightInput/+page.md
  modified:
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/the-voter-see-when-using/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/matching/+page.md
    - apps/docs/src/routes/(content)/about/features/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/questions/{QuestionChoices,OpinionQuestionInput}/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/{introSteps/IntroSteps,entityDetails/EntityOpinions,entityDetails/EntityDetails}/+page.md
decisions:
  - The developers' table writes the custom list as "a list of `{ weight, label? }`" so the row keeps the table's 86-character column; the full TypeScript shape is in the publishers' entry and dynamicSettings.type.ts
metrics:
  duration: 25min
  completed: 2026-12-20
---

# Phase 225 Plan 09: Question weights docs Summary

A publisher can now enable and configure voter weights and the auto-advance behaviour from the docs alone, the pages that called weighting unavailable describe the shipped feature, and the component pages match the phase's docblocks.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Settings docs and feature pages | b2e8d4892 | 5 content pages |
| 2 | Regenerate component pages and validate links | c319b2974 | generated index, QuestionWeightInput (new) and 5 component pages |

## Content

- Publishers' `### matching` → `questionWeights`: what the voter sees (control, intro step, entity page), overall and category scores, never counts toward `minimumAnswers`, delete/start over clear weights; options `none` (default), `half-normal-double` (0.5×, 1×, 2×), `normal-double` (1×, 2×), a custom list with a JSON example and its rules (at least two, positive, distinct, exactly one weight 1 = default); default label in the locale's number format followed by ×; tooltip naming the weight, read by screen readers; a rule-breaking value is ignored and weights stay off; no Admin App control yet.
- Publishers' `### questions` → `autoAdvance`: unset follows the weights (on with `none`, off with weights), Next button when off, arrow keys never move on, Enter/Space/click/tap do. Default: not set.
- Developers' table: `matching.questionWeights` | `'none'` | `none`, `half-normal-double`, `normal-double` or a list of `{ weight, label? }`; `questions.autoAdvance` | none | boolean; unset follows `matching.questionWeights`.
- `the-voter-see-when-using`: the flow list's "(not yet available)" dropped for weights (kept for live results, Phase 226); the "does not yet offer" sentence replaced by how to enable it, the auto-advance consequence and "an overview of all answers after the statements … is not offered"; the "Currently, however," lead-in reworded.
- `preparing/matching`: voters can weight questions when enabled; a per-question publisher weight still needs a source change.
- `about/features`: "Optional statement weighting by voters, with preset or configurable weight options that apply to both the overall and the category match scores".

## Checks

- Acceptance grep for "does not yet offer" / "not yet available): set statement weight" / "does not yet offer it to voters" under `(content)`: nothing.
- `yarn workspace @openvaa/docs generate:docs` exit 0 (the generator's own validation and format); `validate:links` exit 0, total findings 0 (the new `/publishers-guide/app-settings#matching` link included).
- Generator drift: only the six pages above changed plus the new `QuestionWeightInput` page, every change caused by this phase's docblocks (index "Total: 160 components"). No unrelated drift.
- `yarn format:check` exit 0; lint chain `LINTCHAIN_OK`; `yarn test:unit` (DENO_CERT set) 27 of 27 turbo tasks.
- No frontend source change, so no svelte-check run. No E2E run. Delta 0.

## Deviations from Plan

- The `EntityDetails` generated page also changed (its docblock gained the weights sentence in plan 08); the plan listed `EntityOpinions` only.
- Developers' table type cell shortened as recorded under decisions.

## Flags for Kalle's localized-images branch

None of these changed in this plan: storedSettings, storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings. (Docs only; the publishers' app-settings page gained lines under `### matching` and `### questions`, away from its Branding section.)

## Self-Check: PASSED

Commits b2e8d4892 and c319b2974 are in `git log`; the created page exists.
