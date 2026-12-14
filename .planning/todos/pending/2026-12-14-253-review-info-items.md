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
resolves_phase: null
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

The phase 253 review (`.planning/workstreams/test-speed-debt/phases/253-tech-debt-test-hardening-and-close/253-REVIEW.md`) found no critical or warning issue, and four info items:

1. **IN-01:** `ClosedReasonKey` is exported but never used, and `ClosedReasonEntityType` repeats `ServedEntityType`.
2. **IN-02:** `getEntityUserData` maps `sort_order`, `first_name` and `last_name` by hand instead of through the column map (code review checklist, Supabase adapter).
3. **IN-03:** the `contestantReachUrl` path patterns are unanchored, so `/api/contestant/...` counts as inside the Contestant App.
4. **IN-04:** the only `listedElections` test that filters by both constituencies and given elections expects `[]`, so an implementation that always returns `[]` would pass it.

## Solution

Fix all four with unit tests red first. IN-02 and IN-03 need targeted E2E runs (a chain covering the contestant projects; `perm-closed-project` covers all 139).
