---
created: 2026-11-28
title: Add a setting to hide question numbering
area: frontend
tags: [voter, frontend, app-shared, improvement]
keywords: [question-numbering, question-heading, settings, category-tag]
source: "GitHub issue #539"
github_issues: [539]
files:
  - apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte
  - packages/app-shared/src/settings/dynamicSettings.type.ts
  - packages/app-shared/src/settings/dynamicSettings.ts
  - packages/app-shared/src/data/schemas/storedSettings.schema.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "app-shared"
  app: "voter"
  type: "feature"
  size: XS
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "questions.showQuestionNumber chooses which number is shown; none of its values hides the number"
---

# Add a setting to hide question numbering

## Origin

Converted from GitHub issue [#539 feat: add setting for showing index of question within the category on the questions route](https://github.com/openvaa/voting-advice-application/issues/539) on 2026-11-28.

## Problem

`QuestionHeading` (`apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte`) always shows the question's position (`n/total` within the category, or overall when categories are hidden). Operators cannot turn this off.

## Solution

Add e.g. `questions.showQuestionNumbers: boolean` (default `true`) to `DynamicSettings`, the stored settings schema and docs, and read it in `QuestionHeading`.

## Status (2026-12-23)

Still open. `questions.showQuestionNumber` now exists, but it chooses between two numbers and hides neither: with category tags on, `false` shows the number within the category and `true` the overall number; with category tags off, the overall number shows whatever the setting is. Hiding the number needs a third state, so give this setting one rather than adding a second, near-identical key.
