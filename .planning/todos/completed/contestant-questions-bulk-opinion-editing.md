---
created: 2026-10-25T00:00:00.000Z
title: Edit all opinion answers at once in the contestant questions view
area: Contestant app
severity: minor
milestone: v2.18 (the milestone after v2.17 Full Deployment)
source: Operator request during Phase 179 UAT, 2026-10-25
files:
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions
tags: [contestant, frontend, feat]
keywords: [questions, bulk-edit, opinion-answers, contestant-app]
status: completed
completed: 2026-12-01
completed_by: Phase 205 plan 205-03
completion_note: "Done as a page at questions/all that lists every opinion question under its category heading with its answering input and stores them with one Save; open answers stay on each question's own page."
---

## The request

Enable editing of all opinions en masse in the `contestant/questions` view: the contestant changes the
answers to many opinion questions in one view, instead of opening each question on its own page.

## Scope

Planned for the milestone after the infrastructure milestone (v2.17, workstream `deployment`). Not part of
Phase 179 or its review-fix phases.
