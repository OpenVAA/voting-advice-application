---
created: 2026-12-15T00:00:00.000Z
title: The voter's category selection survives a page reload
area: voter app
severity: minor
source: operator ruling 3 on 2026-12-14-voter-journey-reload-operator-questions.md
files:
  - apps/frontend/src/lib/contexts/voter/voterContext.svelte.ts
  - tests/tests/specs/voter/voter-journey.spec.ts
tags: [voter, contexts, persistence]
triage:
  date: 2026-12-15
  package: "frontend"
  app: "voter"
  type: "feature"
  size: S
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none; not done on feat/voter-production-readiness, checked 2026-12-23"
  note: "Operator ruled yes on 2026-12-15"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## What

A voter who reloads in the middle of the questions keeps their answers, the first-question id and the election
scope, but the category selection comes back with every category, because it is plain `$state`. The operator
ruled that the selection survives a reload.

## Constraints

- Persist it the way the answers are persisted, but not by binding `bind:group` through a persisted store:
  that dropped writes before (see the comment in `voterContext.svelte.ts`). Persist from the `$state` with an
  explicit write, or use the `runeLocalStorage` helper pattern from the spike findings.
- A stored selection that names a category no longer present (data changed) is filtered to the current ones;
  an empty result falls back to all categories.
- Follow the context destructuring rule in `CLAUDE.md`.

## Test

An E2E case in the voter journey: deselect a category, answer a question, reload, and assert the selection is
unchanged and the question order still skips the deselected category. Red first against today's code.
