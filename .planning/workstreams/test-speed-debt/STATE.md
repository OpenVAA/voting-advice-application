---
workstream: test-speed-debt
milestone: v2.22
created: 2026-12-13
---

# Project State

## Current Position
**Status:** Phase 250 complete; phase 251 ready to plan
**Current Phase:** 251 (CI Speed and Tooling), context gathered
**Last Activity:** 2026-12-13
**Last Activity Description:** Workstream created; roadmap of phases 250-253 written

## Branch and Base
**Branch:** `feat/test-speed-and-debt`
**Base:** `akita-ship-wip` at `b300f161f` (contains `feat/v2.18-contestant-production` at `c70cfd001`, v2.19 and deployment)
**Restack note:** v2.20 (`feat/voter-production-readiness`) and v2.21 (`feat/admin-content-editing`) branch from `e74373e8` and will restack onto the akita tip; rebase this branch with `git rebase --onto <new-base> b300f161f` when akita moves, and record the new base here.

## Coordination
- Claimed elsewhere, not taken here: the 12 todos v2.20 and v2.21 claim, and the 7 the akita review claims or partly covers (see the prioritisation Sheet's "Worked on elsewhere" column).
- No migration is planned; any that becomes necessary re-checks its number against v2.20, v2.21 and akita.

## Base update (done 2026-12-13)
Merged `akita-ship-wip` at `42560169a` as `db7eefe31` (a merge, not a rebase, so the published branch was not rewritten; the tree equals the rebased one). Reference full run: `tests/e2e-runs/250-rebased-ref`, 1029/1029, 49.9 min.

### Before the merge
`akita-ship-wip` moved to `42560169a` (48 commits, the retro review's fixes, 767 files) while plan 250-04 was mid-verification. Phase 250 stays on `b300f161f` so its final full run is judged against `250-baseline` on the same base. Right after phase 250 closes, rebase onto the then-current `akita-ship-wip` and make a full run there; that run is the reference for phases 251-253. A trial merge shows one conflict, `tests/tests/fixtures/voter/voter-journey.fixture.ts`: akita's A11Y fix turned the election accordion's `option` roles into `button`, which plan 250-04's walk pin must follow.

## Progress
**Phases Complete:** 1/4
**Current Plan:** N/A

## Roadmap Evolution
- 2026-12-13: Workstream created by `/gsd-progress --do` (new workstream route) with phases 250 (test speed), 251 (CI speed and tooling), 252 (bug fixes), 253 (debt, test hardening, close).

## Session Continuity
**Stopped At:** Roadmap written
**Resume File:** None

- 2026-12-13: Phase 250 complete. Full E2E 53.5 → 50.9 min wall on the same base and posture (queue order, identity-provider split); frontend unit suite −12.6 %; admin session reuse measured and reverted.
