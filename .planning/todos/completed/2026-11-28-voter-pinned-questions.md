---
created: 2026-11-28
title: Let voters pin questions to the top of comparisons
area: frontend
tags: [voter, frontend, ui, contexts, feat]
keywords: [sticky-questions, pin, entity-card, entity-opinions, results]
source: "GitHub issue #547"
github_issues: [547]
files:
  - apps/frontend/src/lib/dynamic-components/entityDetails/EntityOpinions.svelte
  - apps/frontend/src/lib/dynamic-components/entityCard
  - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter"
  type: "feature"
  size: M
  prod_risk: L
  user_visible: yes
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:WEIGHT-06"
  note: "Must stay distinct from v2.20 weights; design TBD"
completed: 2026-12-31
resolved_by: "v2.27, workstream voter-compare (COMP-03: opinions, answer editor and comparison; not info questions or result cards), PR #1041"
---

# Let voters pin questions to the top of comparisons

## Origin

Converted from GitHub issue [#547 feat: sticky questions](https://github.com/openvaa/voting-advice-application/issues/547) on 2026-11-28.

## Problem

Voters cannot mark questions they care about so that those answers are shown first in `EntityOpinions` or on the results `EntityCard`s. Could cover info questions too.

## Solution

TBD: add a pin toggle in `EntityOpinions`/`EntityInfo` (and maybe the results page), store pinned ids in the voter context (localStorage), render pinned answers first and optionally in the card footer. Keep it distinct from 'mark as important' weighting.
