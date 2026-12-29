---
created: 2026-12-13T00:00:00.000Z
title: Check multiple-choice answers against the question's selection bounds at write time
area: database
files:
  - apps/supabase/supabase/schema/011-validation-functions.sql:219
  - apps/supabase/supabase/schema/105-answers.sql
  - packages/dev-seed/src/emitters/answers.ts:125
  - packages/dev-seed/src/emitters/latent/project.ts:168
tags: [database, dev-seed, answers, operator-decision]
keywords: [multipleChoiceCategorical, minSelections, maxSelections, validate_answer_value, bounds, OV012]
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## Problem

`validate_answer_value`'s `multipleChoiceCategorical` branch (`schema/011-validation-functions.sql`) checks that the value is an array of valid choice ids but checks no selection count. So `bulk_import`, dev-seed and any direct write can store a multiple-choice answer outside the question's `custom_data.minSelections` / `maxSelections`: after `yarn db:seed --template default`, 16 of 327 answers on `seed_q_025` (min 2, max 3, 4 choices) are outside the bounds (243-RESEARCH; re-measured in 243-01's preflight).

Phase 243 deliberately refuses only a question edit that newly breaks a stored answer (`validate_question_type_change`, OV012: an answer that fitted the old effective bounds and does not fit the new ones). It did not add the write-time check, so the ranking (`preferenceOrder`) branch, which does enforce its bounds at write, and the multiple-choice branch differ.

## Solution

Operator decision first: whether a multiple-choice answer is refused at write time when its selection count lies outside the effective bounds (`public.multiple_choice_selection_fits`, the data model's `getEffectiveSelectionBounds` with the multiple-choice defaults).

If yes:

1. Make dev-seed respect the bounds first: `pickMultipleChoiceIds` in `packages/dev-seed/src/emitters/answers.ts` (random non-empty subset) and `mapMultiCategorical` in `packages/dev-seed/src/emitters/latent/project.ts` (every positive dot product, argmax fallback) must pick between the effective min and max, or every seeded project with bounded multiple-choice questions fails to seed.
2. Add the count check to `validate_answer_value`'s `multipleChoiceCategorical` branch by asking `multiple_choice_selection_fits` (an appended migration, `schema/` edit, manifest line), mirroring the ranking branch; decide what an empty array means (today it is accepted at write).
3. Decide what happens to stored out-of-bounds answers: an unchanged stored answer is skipped by `validate_answers_jsonb`, so they would stay until edited; a one-time report or clean-up may be wanted.
4. This changes every answer writer's contract (`upsert_answers`, `bulk_import`, the admin act-as path, the Contestant App's answer form): the frontend must map the new refusal and the forms must enforce the same bounds before saving.
