---
created: 2026-12-14
title: "The prospective task state is built twice, in the profile page and in the question page"
area: Contestant app / cleanup
severity: minor
source: "Split from 2026-10-09-176-rules-and-helpers-written-twice (item 2) by phase 253"
files:
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte
  - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/+page.svelte
  - apps/frontend/src/lib/contestant/tasks/taskState.ts
  - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.ts
resolves_phase: 254
tags: [contestant, frontend, contexts, improvement]
keywords: [duplication, task-state, prospective-state, contestant-context, saving-button]
triage:
  date: 2026-12-14
  package: "frontend"
  app: "contestant"
  type: "tech-debt"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "v2.20 changes the question page and taskState.ts"
  note: "Pure refactor; take it after the v2.20 restack"
---

## Problem

Each saving page builds "the state as it will be once my draft is saved" for its button's label by calling `taskStateOf` with inputs it infers, because the context exposes the state and not the state's input (no `entityKnown`, no combined `questionsReady`, no `requiredNameMissing`). At the phase base `e6d79ebb2` the block is in the profile page (`:275`) and the question page (`:191`). The nomination editor does not add a third copy: it asks `nominationsSaveAction(state, draft)`.

## What to do

Give the context an accessor that hands out the `TaskStateInput`, or a method `taskStateWith(overrides)`, and let both pages ask it, so neither infers the input. Covered today by `taskState.test.ts`, the two pages' component tests and `perm-no-nomination`; the change is browser-observable, so it needs a targeted E2E run over the contestant projects. Related loose end: `nominationsEditable` is optional in `TaskStateInput` so that those two pages need not write the condition out.

## Why it waits (phase 253, 2026-12-14)

v2.20 (`origin/feat/voter-production-readiness`, `de78d93bf`) changes the question page and `taskState.ts` with its tests. Take this after the v2.20 restack, on the restacked files.

## Resolution (phase 254, 2026-12-15)

Resolved by plan 254-10 (`034300def` red, `832629660` the context, `f1e55291d` the pages, `8c2a299ff` Prettier's wrap of the profile page's call). The context keeps the task state's input in one private derived, `#taskStateInput`; `taskState` is `taskStateOf` over it, and the new method `taskStateWith(overrides)` answers `taskStateOf` over the same input with the members a draft changes (`TaskStateOverrides`: `unansweredRequiredInfoCount`, `requiredNameMissing`, `unansweredOpinionCount`, `firstUnansweredOpinionId`). The profile page passes the required info count and the name flag it shows; the question page passes the opinion count and first unanswered question without the question on the page, and reads the context's own name flag, which agrees with the old inference because the profile is not edited on that page. Neither page infers `entityKnown`, `questionsReady`, `hasNomination`, `nominationEntryOffered` or `requiredNameMissing` now, and neither imports `taskStateOf`. `taskState.ts` is unchanged (v2.20 changes it). The loose end about an optional `nominationsEditable` in `TaskStateInput` is left as it is: that type lives in `taskState.ts`, and at this checkout it carries `nominationEntryOffered` as a required member and no `nominationsEditable` at all. No project is named `perm-no-nomination`: the entity without a nomination is `perm-unnominated-entities` (76 tests), beside `perm-contestant-nominations`, `perm-candidate-editing`, `perm-organization-editing`, `contestant-journey` and the contestant entry projects. Browser proof: `tests/e2e-runs/254-10-perm-closed-project-4` at `8c2a299ff`, whose chain holds all 139 projects, 1034/1034 with zero deltas and the same test identities as `253-final`.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
