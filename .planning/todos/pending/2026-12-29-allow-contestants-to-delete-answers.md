---
created: 2026-12-29
title: Allow contestants to delete answers
area: frontend
tags: [contestant, frontend, ui, feat]
keywords: [delete-answer, opinion-questions, ranking, question-actions]
source: "Operator, on PR #1034"
files:
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
  - apps/frontend/src/lib/components/questions/QuestionActions.svelte
  - apps/frontend/src/lib/components/ranking/RankingInput.svelte
  - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
---

## Problem

A contestant cannot withdraw an answer to an opinion question. A voter has Delete answer among the question's actions (`QuestionActions`); the contestant's question page has none, and a chosen answer is stored at once. The one way today is to empty a partial ranking with Remove on each row. A ranking that needs every choice, a choice question and a number can be changed but not taken back.

Info questions on the profile page are partly covered: an optional ranking that needs every choice has its own Delete answer button (`RankingInput`'s `deletable`, set by `Input`). Opinion questions deliberately do not show that button (operator, 2026-12-29). Selects still cannot be cleared there.

## Solution

Offer one Delete answer on the contestant's question page, for every opinion question type, shown only while an answer is stored.

- The page already handles a deleted answer, for an emptied ranking: `deletedHere`, `deletesStoredAnswer`, and the open answer it then holds. Extend that path instead of adding a second one. `userData.deleteAnswer` drafts the deletion.
- Reuse the voter's text, `questions.remove`.

To decide:

- what happens to the open answer written with the deleted one;
- whether a required question's answer can be deleted, as the entity's tasks then become incomplete again;
- whether the answer is deleted at once, as answers are stored, or after a confirmation;
- whether the profile's selects get the same control.

No deletion while answers are locked.
