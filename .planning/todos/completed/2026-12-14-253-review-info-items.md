---
created: 2026-12-14
title: "Four small follow-ups from the phase 253 code review"
area: Frontend / tests
severity: minor
source: "Phase 253 code review (253-REVIEW.md, IN-01..IN-04), left unfixed so the milestone closes on the green full run 253-final"
files:
  - apps/frontend/src/lib/contestant/tasks/
  - apps/frontend/src/lib/api/adapters/supabase/supabaseDataWriter.ts
  - tests/tests/utils/contestantReachUrl.ts
  - apps/frontend/src/lib/routes/selectionOrder.ts
resolves_phase: 254
tags: [frontend, tests, cleanup]
keywords: [closedReasonOf, column-map, contestant-reach, listedElections]
triage:
  date: 2026-12-14
  package: "frontend"
  app: "voter, contestant"
  type: "tech-debt"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
---

## Problem

The phase 253 review (`.planning/milestones/v2.22-phases/253-tech-debt-test-hardening-and-close/253-REVIEW.md`) found no critical or warning issue, and four info items:

1. **IN-01:** `ClosedReasonKey` is exported but never used, and `ClosedReasonEntityType` repeats `ServedEntityType`.
2. **IN-02:** `getEntityUserData` maps `sort_order`, `first_name` and `last_name` by hand instead of through the column map (code review checklist, Supabase adapter).
3. **IN-03:** the `contestantReachUrl` path patterns are unanchored, so `/api/contestant/...` counts as inside the Contestant App.
4. **IN-04:** the only `listedElections` test that filters by both constituencies and given elections expects `[]`, so an implementation that always returns `[]` would pass it.

## Solution

Fix all four with unit tests red first. IN-02 and IN-03 need targeted E2E runs (a chain covering the contestant projects; `perm-closed-project` covers all 139).

## Resolution (phase 254, 2026-12-14)

Plan 254-04. Each item with its commit and its proof:

- **IN-01** (`5269442df`): `closedReason.ts` types the no-nomination key and `closedReasonOf`'s parameter through `ServedEntityType` from `@openvaa/app-shared`; `ClosedReasonKey` and `ClosedReasonEntityType` are gone (a grep of `apps/`, `packages/` and `tests/` found no reader of either). Type-only, so no red test is possible: proved by `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings) and the unchanged `closedReason.test.ts` green.
- **IN-02** (`dce28299a`): `getEntityUserData` takes `firstName`, `lastName` and `order` from `COLUMN_MAP` as computed keys (literal-typed, no cast), keeping `?? ''` and `order !== null`. A new case pins the entity's names to `mapRow`'s output for `first_name`, `last_name`, `sort_order` and `subtype`; red against a temporary expected map renaming `firstName` to `givenName` (`expected { … } to match object { givenName: 'Test', … }`, reverted, not committed), green on the real code.
- **IN-03** (`26dc49800`): both reach predicates anchored to the pathname's start after at most one locale segment (`/[a-z]{2}(?:-[A-Za-z]+)?`, admitting `en`, `fi`, `sv` and a region form). Negative cases `/api/contestant/identity-provider/x`, `/api/contestant/login` and `/fi/api/contestant/login` were red (3 failed of 599) before the change and are green; the positive cases, with `/contestant/`, `/en/contestant/x` and `/fi/contestant/login` added, keep their verdicts.
- **IN-04** (`d483da192`): a group-first `listedElections` case with `regional` and `municipal` given and `region-1` chosen expects `[regional]`. Red against a temporary `listedElections` returning `[]` whenever `elections` is given under a group-first setting (only the new case failed, 1 of 49; the old `[]` case passed, which is the gap the review named), reverted, green on the real code.

Served-project proof: `tests/e2e-runs/254-04-perm-closed-project` (its chain is the whole 1034-test suite).

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
