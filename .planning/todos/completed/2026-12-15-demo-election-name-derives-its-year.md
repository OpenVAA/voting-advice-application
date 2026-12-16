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
resolves_phase: 256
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

## Resolution (phase 256, 2026-12-15)

Plan 256-03. `packages/dev-seed/src/templates/default.ts` derives `ELECTION_YEAR = SEED_ELECTION_DATE.slice(0, 4)` and
ends both names with it: `OpenVAA Demo Parliamentary Election ${ELECTION_YEAR}` and `Demo ${ELECTION_YEAR}` (2027 today).
`packages/dev-seed/tests/templates/defaultElectionName.test.ts` pins the year in the template row and in every locale of the
pipeline output after `fanOutLocales`; red on 2026 (`8908e4adb`), green with the fix (`19e82ad14`). The default pipeline's
output differs from the base only in the election row's `name.en`/`fi`/`sv` and `short_name.en`.

Reach: `git grep "Demo Parliamentary\|Demo 20" -- ':!.planning'` lists only `default.ts`; no gate E2E project seeds
`default` (only the excluded `@probe` spec `defaultTemplateResults.probe.spec.ts` measures it, and it quotes no election
name); the docs site quotes no name. So no E2E run was made, and the plan's E2E test delta is 0.

- **Full run.** `tests/e2e-runs/256-final` (plan 256-05, no `--project`, head `cf5ea00d1`): 1034/1034 in 139 projects, identities equal to `255-final`'s, in 55.2 min.
