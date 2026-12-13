---
created: 2026-12-02T00:00:00.000Z
due: 2026-12-06
title: End the cross-spawn 7.1.2 release-age waiver once the version is 7 days old
area: tooling / dependencies
severity: minor
milestone: current
source: plan 190.1.1-28 (workstream deployment), decision D-A2
files:
  - yarn.lock
tags: [security, dependencies, dependency-audit, waiver]
keywords: [cross-spawn, release-age, npmMinimalAgeGate, waiver]
resolves_phase: 251
triage:
  date: 2026-12-13
  package: "dependencies"
  app: "-"
  type: "security"
  type2: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Due date passed (2026-12-06); run the four checks and close"
---

## Problem

`cross-spawn` 7.1.2 was taken on 2026-12-01 under the operator's release-age waiver for `cross-spawn` 7.1.x only (phase
190.1 plan 13, commit `e15f288f29ea7ada42891b3e3079e16a7077bcf2`, attempt `190.1-13-2`). It was published
2026-11-29T03:57:00.653Z, so it passes `npmMinimalAgeGate: 7d` on **2026-12-06T03:57:00.653Z**. Phase 190.1.1's last plan
ran on 2026-12-02, before that date, so the waiver still stands.

On 2026-12-02 the `cross-spawn` block of `yarn.lock` at HEAD equalled the block at that commit (version, resolution,
checksum).

## Solution

On or after 2026-12-06T03:57Z:

1. `npm view cross-spawn time --json` still gives 7.1.2's publish time above.
2. The `"cross-spawn@npm:^7.0.6"` block of `yarn.lock` at HEAD equals the block at `e15f288f2`. If it differs, the
   version moved after the waiver: stop and find the commit that moved it.
3. `yarn audit:deps` exits 0 with `security/audit-baseline.json` still `accepted: []`.
4. Mark the waiver resolved, with the date, in each live record:
   - `.planning/workstreams/deployment/v2.17-MILESTONE-AUDIT.md`, the `cross-spawn 7.1.2` line of phase 190.1's debt;
   - `.planning/workstreams/deployment/STATE.md`, the decision line of 190.1-13 (a GSD state command writes it).

   The 190.1 evidence files and SUMMARYs are history and are not edited.

No file but these records changes. The `tar` waiver has its own re-check, `2026-12-02-tar-resolution-re-check.md`, due
2026-12-09.

## Resolution (phase 251, 2026-12-13)

Checks 1-3 re-run on 2026-12-13: publish time 2026-11-29T03:57:00.653Z unchanged; the `cross-spawn@npm:^7.0.6` block at HEAD equals the block at `e15f288f2`; `yarn audit:deps` exits 0 with `accepted: []`. Check 4: both deployment records marked resolved in fe014db21.
