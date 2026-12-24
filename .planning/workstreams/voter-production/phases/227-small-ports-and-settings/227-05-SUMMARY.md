---
phase: 227-small-ports-and-settings
plan: 05
subsystem: frontend ranking components, dev-seed
tags: [ranking, preference-order, range-labels, custom-data, seed]
requires: ["227-01", "227-02"]
provides:
  - "rangeLabels?: { top?: string; bottom?: string } on RankingInput, RankingDisplay and RankingCompare (type RankingRangeLabels, exported from #lib/components/ranking)"
  - "Test ids ranking-range-top/-bottom, ranking-display-range-top/-bottom, ranking-compare-range-top/-bottom"
  - "OpinionQuestionInput (answer and both display branches) and InfoAnswer (non-tag ranking) pass getCustomData(question).rangeLabels"
  - "default seed template: question index 27 (complete opinion ranking) carries custom_data.rangeLabels in en, fi and sv"
affects: [227-10, 227-11]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/components/ranking/RankingInput.svelte
    - apps/frontend/src/lib/components/ranking/RankingInput.type.ts
    - apps/frontend/src/lib/components/ranking/RankingInput.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte
    - apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts
    - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte.test.ts
    - apps/frontend/src/lib/components/ranking/RankingCompare.svelte
    - apps/frontend/src/lib/components/ranking/RankingCompare.type.ts
    - apps/frontend/src/lib/components/ranking/RankingCompare.svelte.test.ts
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte
    - apps/frontend/src/lib/components/questions/OpinionQuestionInput.svelte.test.ts
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
    - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
    - packages/dev-seed/src/templates/defaults/questions-override.ts
    - packages/dev-seed/tests/templates/default.test.ts
    - scripts/assert-project-scoped-queries.mjs
decisions:
  - "RankingRangeLabels is declared once in RankingDisplay.type.ts and imported by the Input and Compare prop types"
  - "Each label is trimmed and shown only when non-blank; the trimmed text is what renders"
  - "In RankingInput the label ids join the group description only when the label renders and the input is not locked; a locked input renders no label of its own and hands rangeLabels to RankingDisplay"
  - "Seed labels use a local SeedLocalizedLabel { en; fi; sv } type, since the locale fan-out does not reach custom_data"
metrics:
  completed: 2026-12-21
  tasks: 2
---

# Phase 227 Plan 05: Range labels on the ranking views Summary

A preference-order question's `customData.rangeLabels` now shows at the two ends of the ranked list in all three ranking views. The labels are plain `small-label` text. `RankingInput` shows them as paragraphs outside the drop zone and adds them to the group description before the count. `RankingDisplay` shows them as paragraphs around the `ol`. `RankingCompare` shows them as one-cell `colspan="3"` rows first in the `tbody` and just before the unranked row. The voter's question page, the entity drawer and the Contestant App get them through `OpinionQuestionInput`, and info answers get them through `InfoAnswer`. The default seed template has one labelled example.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | rangeLabels in the three ranking components, red tests first | 34b88db17 |
| 2 | Thread the labels from the question and seed an example | 192da4885 |
| — | Add `localizeRangeLabels.ts` to the project-scoping guard (see Deviations) | 33b17c358 |

## TDD record

- **Task 1:** 18 new cases (Input 7, Display 5, Compare 6). Before the change, 15 were red. The 3 that passed while red were the "same markup with blank labels as with none" cases, which hold by construction before the prop exists. After the change, all 88 ranking tests pass, including every earlier case unchanged. Axe runs on every view: Input empty, partly ranked, without labels and locked; Display with labels, including an empty ranking; Compare with and without the unranked row. The existing axe cases cover the views without labels. The literal-text case (`'<b>x</b>'`) covers threat T-227-05. No `{@html` appears in `components/ranking/`.
- **Task 2:** The new OpinionQuestionInput cases (answer mode; display mode with one ranking and with two compared) were red (2 of 24) before the threading. The InfoAnswer case was confirmed red by reverting only `InfoAnswer.svelte` (1 of 14). The dev-seed Test 16e was red before the seed change (1 of 35). All pass after.
- **Totals:** `components/ranking/` 88/88. `components/questions/` plus `components/infoAnswer/` 84/84. The full frontend unit suite: 537 files passed and 1 skipped, 14321 tests passed and 33 skipped. dev-seed 1503/1503 with the stack up, so the default-template integration test ran and none were skipped. `yarn build --filter=@openvaa/dev-seed` is green. `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings. `yarn lint:check` exits 0, and its warnings are all in unrelated files. `git diff --stat -- packages/dev-seed/src/templates/e2e` is empty.

## Notes for later plans

- The test ids are fixed as UI-SPEC § Test ids lists them. A docs or throwaway spec can seed `custom_data.rangeLabels` as `{ top: { en: … }, bottom: { en: … } }` on a preference-order question.
- In the default demo data, the labelled question is the 4-choice complete opinion ranking (plan index 27). Its labels are en "Most important" / "Least important", fi "Tärkein" / "Vähiten tärkeä", sv "Viktigast" / "Minst viktig". Other locales fall back as 227-02's localizer does.
- The tag format of `InfoAnswer` shows no labels, as the spec intends.
- Locally, `SUPABASE_URL` comes from `.env`, so the dev-seed integration test fails with `fetch failed` while the stack is down. Run `openvaa-stack-up` before the dev-seed suite. The stack is up as this plan ends.

## Deviations from Plan

- **[Rule 3 - Blocking] The project-scoping guard did not list `localizeRangeLabels.ts` (33b17c358).** Plan 227-02 added that adapter source without an entry in `GUARDED_SOURCES`. That kept `packages/dev-seed/tests/projectScopingGate.test.ts` (2 cases) and the guard step of `yarn lint:check` red, so this plan's dev-seed verify could not pass. The file reaches no client, so it is now guarded like `localizeCustomDataLists.ts` beside it. The file is outside this plan's `files_modified`.
- **Tests beyond the plan's files.** An InfoAnswer case went into `InfoAnswer.svelte.test.ts`. Test 16e, which pins the seeded labels and that no other ranking has them, went into `packages/dev-seed/tests/templates/default.test.ts`, along with a `rangeLabels` member on that file's row type. `OpinionQuestionInput` got two cases, not one, so that both display branches are covered.
- **"Byte-identical" means the same elements and text.** The new `{#if}` blocks add Svelte's empty `<!---->` anchors even when no label is given. The tests compare a render with blank labels to one with none: they are identical in the Input and Display, and also in Compare once the per-mount `id`/`headers` values are stripped. No wrapper, element or id is added without labels.
- **STATE.md and ROADMAP.md were not edited,** as the orchestrator instructed, although the plan's verification asked for it.

## E2E

No E2E run, delta 0. No spec or fixture changed. The e2e seed templates are unchanged, so no existing spec renders a range label.

## Self-Check: PASSED

- Every modified file exists, and commits 34b88db17, 192da4885 and 33b17c358 are in `git log`.
