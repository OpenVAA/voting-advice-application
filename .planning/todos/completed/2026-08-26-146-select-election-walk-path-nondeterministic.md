---
created: 2026-08-26T19:30:00.000Z
title: selectElection.ts's landing election is non-deterministic by its own docblock
area: testing
severity: minor
source: Phase 146 (146-07 Task 0; .planning/debug/seed-determinism-across-resets.md)
files:
  - tests/tests/utils/selectElection.ts
tags: [voter, tests, improvement]
keywords: [determinism, select-election, focus, visual-regression, walk]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "e2e"
  app: "voter"
  type: "test"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Flake source under the no-flaky hard rule; fix proactively"
resolves_phase: 250
---

## Problem

`tests/tests/utils/selectElection.ts:64` states in its own docblock that **the walk's landing
election is non-deterministic**. Whether `selectElectionByName` has to perform a real click-and-
navigate, or finds the target already selected and changes nothing, therefore varies run to run.

That divergence had a visible consequence: on the extra-navigation path,
`apps/frontend/src/routes/+layout.svelte:172-182`'s `afterNavigate` schedules a
`requestAnimationFrame` focus reset onto `[data-focus-on-nav]` / `h1`, stealing focus from the
just-clicked `AccordionSelect` option button, whose `focus:text-primary`
(`AccordionSelect.svelte:89`) then stops applying. Result: a 291x17 focus-state band on the
election chip that flips between exactly two variants across otherwise identical runs.

`2df2d0b28` made the **capture** stable — it blurs/normalises the focus state before the
screenshot, test-only, leaving the product's NAVA11Y-02 focus reset alone as correct a11y
behaviour. It did **not** make the walk's path deterministic. The underlying non-determinism is
still there, and the next assertion that happens to be sensitive to which path was taken will meet
it fresh.

## Solution

Make the walk's landing election deterministic — pin it explicitly at the start of the walk rather
than accepting whatever the app lands on, so both callers and captures see one path. Until then,
any spec that depends on post-walk UI state must normalise it the way `2df2d0b28` does, and should
say why.

## Note

The band scored **0 px at the shipped `threshold: 0.2`**, so it never threatened the visual gate.
It is filed because a latent two-path walk under a stable capture is exactly the shape that gets
rediscovered as a "flake" later.

## Resolved in phase 250 (2026-12-13)

The answer walk's results step now expands the election accordion if it is collapsed, waits until every option is listed, clicks the first listed election and asserts that the collapsed accordion shows it, so every run lands on the dataset's first listed election by one path; `selectElection.ts`'s docblock says so and no longer calls the landing non-deterministic (plan 250-04, c400d4cbd). Proven by plan 04's eight targeted runs (`tests/e2e-runs/250-04-*`, including the 854-test `250-04-chain`) and the phase's full run `tests/e2e-runs/250-final` (1030/1030, titles identical to `250-baseline`).
