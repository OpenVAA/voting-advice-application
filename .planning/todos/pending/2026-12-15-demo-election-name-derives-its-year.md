---
created: 2026-12-15T00:00:00.000Z
title: The default template's demo election name takes its year from the derived election date
area: dev-seed
severity: minor
source: operator ruling, 2026-12-15 (phase 254 plan 06 left the name at 2026 while the date became 2027)
files:
  - packages/dev-seed/src/templates/default.ts
  - packages/dev-seed/src/ctx.ts
tags: [dev-seed, seed-data]
triage:
  date: 2026-12-15
  package: "dev-seed"
  app: "none"
  type: "bug"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "check feat/voter-production-readiness (v2.20), which edits dev-seed templates"
  note: "Operator ruled 2026-12-15: derive the year from SEED_ELECTION_DATE"
---

## What

`packages/dev-seed/src/templates/default.ts` names the election `OpenVAA Demo Parliamentary Election 2026` /
`Demo 2026`, but its `election_date` is `SEED_ELECTION_DATE`, which is `2027-06-15`. Build both names from the
year of `SEED_ELECTION_DATE` (for example `SEED_ELECTION_DATE.slice(0, 4)`), so they cannot disagree again.

## Test

A dev-seed unit case that the default election's `name.en` and `short_name.en` end with the year of its
`election_date`, red first. Check whether any E2E spec or the docs site quotes the old name (none did on
2026-12-15) and run the projects that seed `default`, if any.
