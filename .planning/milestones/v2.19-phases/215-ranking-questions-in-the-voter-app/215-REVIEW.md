---
phase: 215-ranking-questions-in-the-voter-app
reviewed: 2026-12-11T03:50:00Z
depth: standard
files_reviewed: 20
files_reviewed_list:
  - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte
  - apps/frontend/src/lib/components/ranking/RankingDisplay.type.ts
  - apps/frontend/src/lib/components/ranking/RankingDisplay.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/RankingCompare.svelte
  - apps/frontend/src/lib/components/ranking/RankingCompare.type.ts
  - apps/frontend/src/lib/components/ranking/RankingCompare.svelte.test.ts
  - apps/frontend/src/lib/components/ranking/index.ts
  - apps/frontend/src/lib/testing/axe.ts
  - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte
  - apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte.test.ts
  - apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte
  - apps/frontend/src/lib/dynamic-components/entityDetails/EntityInfo.svelte
  - apps/frontend/src/lib/dynamic-components/entityDetails/EntityDetails.svelte.test.ts
  - apps/frontend/src/lib/contexts/voter/matchState.svelte.test.ts
  - apps/frontend/messages/en/components.json
  - apps/frontend/package.json
  - tests/tests/specs/voter/voter-journey.spec.ts
  - tests/tests/utils/testIds.ts
  - tests/tests/specs/contestant/contestant-journey.spec.ts
  - tests/tests/fixtures/contestant/contestantQuestionsOverviewPage.fixture.ts
findings:
  critical: 0
  warning: 1
  info: 1
  total: 2
status: issues_found
---

# Phase 215: Code Review Report

**Reviewed:** 2026-12-11
**Depth:** standard
**Files Reviewed:** 20
**Status:** issues_found

The review was carried out in the executing session against the gsd-code-reviewer brief (the Agent tool is unavailable here).

## Summary

The diff `1edc35096..ec8014e09` adds two base components (`RankingDisplay`, `RankingCompare`) and a jsdom axe helper, wires them into `EntityOpinions`, `InfoAnswer` and `EntityInfo`, and adds component, unit and journey tests. I read every listed file in full, and the six other locale catalogues for the two new keys.

Checked and found sound:

- **XSS:** both components render labels as Svelte text. `InfoAnswer`'s `@html` tag path escapes each label before `sanitizeHtml` (the escaping was added during execution, when the threat-model test showed `sanitizeHtml` alone keeps a label's `<img>`).
- **Ids:** `$props.id()` makes the compare's ids unique per instance. Every shared cell's `headers` names three ids that exist, and the test proves it.
- **Edge cases:** both components skip repeated ids and ids that are not among the options. `EntityOpinions` passes both sides through `ensureValue`.
- **Context Destructuring Rule:** no new destructure; `appType` and `t` are stable.
- **Comment hygiene:** the diff adds no phase, spike, plan or decision reference (`git grep` of the forms over the touched files, and the `assert:comment-hygiene` gate).
- **Localization:** both new keys are in all seven locales and key parity holds. The only literal in the markup is the `&` of the both-sides form, which follows the Likert display's existing `{yourAnswer} & {otherLabel}` (D-04).
- **Tests:** each new behaviour has a case that was seen red. The matchState test asserts through the real algorithm, not a stub.

## Warnings

### WR-01: A stored voter ranking that ensures to no answer shows the entity's ranking with no notice

**File:** `apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte` (the `{@const voterAnswer = answers?.answers?.[id]}` line and the notice chain)

**Issue:** The notices are chosen from the raw stored voter answer (`voterAnswer == null`), but the ranking branch displays the *ensured* value (`question.ensureValue(voterAnswer?.value)`).

This goes wrong when the voter's stored ranking is non-null but ensures to missing. That happens when every id it ranks has since been removed from the question's choices, or when the value is malformed. The page then:

- shows no notice (both sides look answered);
- takes neither the compare branch nor the voter-display branch;
- renders the entity's ranking alone, with nothing saying whose it is or that the voter has not answered.

The same disagreement exists for every other type: an invalid stored Likert value reaches `OpinionQuestionInput` as if answered. The question model's rule is that an answer `ensureAnswer` rejects is no answer (`Question.isAnswered`).

**Fix:** Derive `voterAnswer` through `question.ensureAnswer(...)`, as the entity's side already is through `getAnswer`. The notices and the displays then agree on what counts as answered. Add an `EntityDetails` case with a voter ranking of no current choice beside a ranked candidate: the notice must read `questions.answers.youHaventAnswered`, and the candidate's ranking must show as `ranking-display`.

## Info

### IN-01: InfoAnswer's docstring misstates the elements it renders

**File:** `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte:2`

**Issue:** The docstring says the answer "is rendered as a `<span>`, `<a>` or `<figure>` element, or, for a ranking, as a `RankingDisplay`". In the `tag` format a multiple-choice or multiple-text answer, and now a ranking, is a `<div>` of tag `<span>`s, and a link list is a run of `<a>`s with no wrapper. The generated docs page repeats the claim.

**Fix:** Name the `<div>` of tags in the docstring, and regenerate the docs page.

---

_Reviewed: 2026-12-11_
_Depth: standard_
