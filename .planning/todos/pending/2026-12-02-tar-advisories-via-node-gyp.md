---
created: 2026-12-02T00:00:00.000Z
title: yarn audit:deps red on 17 tar advisories through fsevents → node-gyp
area: tooling / dependencies
severity: major
milestone: current
source: /gsd-validate-phase 190.1 (2026-12-02), re-running `node scripts/assert-dependency-audit.mjs` at 5ca22d394
files:
  - yarn.lock
  - security/audit-baseline.json
tags: [security, dependencies, dependency-audit]
---

## Problem

`yarn audit:deps` exits 1 at HEAD: "17 new advisory(ies) at high+, 0 accepted", all on `tar` (ids 1251052, 1251100,
1251110–1251112, 1251114–1251118 and the others in the run's output). They were published on 2026-12-02, after phase
190.1 closed with `accepted: []` and CI run 46743429087's `dependency-audit` green. The only path is
`fsevents@2.3.3 → node-gyp@13.0.2 → tar@7.5.22` (dev-time native build tooling, macOS-optional).

The CI `dependency-audit` job will be red on the next CI evidence run.

## Solution

Upgrade the dependent, not by `resolutions`. The fixed line is `tar` 8.0.x (8.0.5 published 2026-12-02T00:05Z), which
is inside the 7-day `npmMinimalAgeGate`; node-gyp 13.1.0 still asks for `tar ^7.5.7`. Re-probe once the fixed release
is past the gate (around 2026-12-09): check whether a 7.5.x patch or a node-gyp release takes a fixed tar, and take it.
Accept in the baseline only with a written, dated re-check if no fixed path exists by then.
