---
phase: 253-tech-debt-test-hardening-and-close
plan: 05
subsystem: frontend voter context (measurement only)
tags: [voter, svelte5, reactivity, cold-entry, measurement, e2e]
requires: [253-04]
provides:
  - a dated measurement on the selectable-flags todo showing the flags update after a document load
affects: [2026-12-14-voter-context-selectable-flags-stale-after-document-load]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - .planning/todos/pending/2026-12-14-voter-context-selectable-flags-stale-after-document-load.md
decisions:
  - No case went red for the flags at HEAD, so no E2E case and no code change were committed (D-10); Tasks 2 and 3 were skipped
  - The intro gate stays; its comment is accurate (without it a document load shows the server render's steps, then the data's)
  - The todo stays pending with the measurement and a suggested close-as-not-reproducible for the milestone ledger
metrics:
  duration: ~45 min
  completed: 2026-12-14
  tasks: 1 of 3 (2 and 3 skipped by the plan's no-red branch)
requirements-completed: [SC-2]
---

# Phase 253 Plan 05: Voter selectable flags after a document load — Summary

Measured, not fixed: after a document load of `/intro` the voter context's `electionsSelectable` and `constituenciesSelectable` do update when the root layout fills the data root; the "stale" observation of phase 252 was a test settle window read before hydration, so nothing was committed but the measurement.

## Task 1: measurement at HEAD (`04fd7ad3d`)

Branch check first (D-01): `git log --cherry-pick --right-only HEAD...origin/<b>` over the spec, `voterContext.svelte.ts`, the intro page, `VoterNav.svelte`, `dataContext.svelte.ts` and `appContext.svelte.ts` is empty for v2.20, v2.21, akita and v2.18 (fetched today).

| Run | Tree | Result |
|-----|------|--------|
| `tests/e2e-runs/253-05-menu-red` | HEAD + new menu case | wrapper-exit 0, 8 passed. The menu case (document load of `/intro`, hydration wait, open the menu, wait for `Select an election` and `Select your constituency`) was **green** |
| `tests/e2e-runs/253-05-intro-ungated` | intro gate removed + a variant asserting the document-load list ends with the constituency step | wrapper-exit 1: 252-05's intro case and the variant red, each reading only the server render's list |
| `tests/e2e-runs/x-253-05-diag-1` | as above + temporary `console.log` in the derived and an intro `$effect` | the browser listener filtered too narrowly; only the server's evaluations (`0 false`) logged |
| `tests/e2e-runs/x-253-05-diag-2` | listener widened | browser: derived `0 false`, intro effect `0 false`, then derived `2 true` (constituency counts 2 and 4), intro effect `2 true`, all after the test had read its record |
| `tests/e2e-runs/x-253-05-diag-3` | variant waits for hydration before settling again | variant **green**: record holds the server list, then the full list; 252-05's case (no hydration wait) red with the server list only |

Cause of the ungated red: the cases settle after one unchanged second, and on a document load in the dev server the server-rendered list can sit unchanged for over a second before hydration. The `#version` bump reaches `#constituenciesSelectable` and every reader; the derived reads the data root through the live accessor each time. The 252 diagnostic (`x-252-05-intro-diag-2`) observed the same pre-hydration window. The intro gate is still right: without it a document load shows two lists (server, then data), the flicker 252-05's case forbids.

The menu case was green at HEAD, so it was not committed (commit only on red). Every temporary edit was reverted with `git checkout -- <path>`; `git status` was clean before the planning commit.

## Tasks 2 and 3

Skipped per the plan: Task 1 committed no case, so no fix was made and no targeted run is due. E2E deltas of this plan against `252-final-2`: 0 in every project (running sum unchanged: invitation-landing +1).

## Deviations from Plan

- The plan's no-red branch was taken although the ungated runs were red: their red was traced to the test's settle window, not to the flags, so it is no red for D-10. Recorded on the todo.
- Three extra diagnostic run directories (`x-253-05-diag-1..3`) under `tests/e2e-runs/` (not committed).

## Known Stubs

None.

## Self-Check: PASSED

- 253-05-menu-red/wrapper-exit and 253-05-intro-ungated/wrapper-exit exist (0 and 1)
- the todo carries the dated measurement
