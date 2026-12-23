---
created: 2026-12-15
title: "Make rule 3 (the planning-reference check) enforcing once the parallel branches have restacked and swept"
area: ci / repository gates
severity: minor
source: "phase 255 CONTEXT D-20, filed by plan 255-10; carries the chain-d-n1 todo's remaining step 4"
files:
  - scripts/report-planning-refs.mjs
  - scripts/tests/reportPlanningRefs.test.ts
  - scripts/assert-comment-hygiene.mjs
  - package.json
resolves_phase: null
tags: [ci, tooling, comment-hygiene]
keywords: [planning-references, report-planning-refs, lint-check, enforce, restack, chain-d-n1]
triage:
  date: 2026-12-15
  package: "ci"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  re_check_trigger: "feat/voter-production-readiness (v2.20), feat/admin-content-editing (v2.21) and feat/multi-tenant-foundations have restacked onto phase 255 and swept their own references, each shown by `yarn report:planning-refs` at 0 findings on its tip"
  note: "Report-only today so the parallel branches are not reddened over inherited references"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

# Make rule 3 enforcing

## Where it stands

Phase 255 swept every planning reference that the canonical rows find in comments under `apps/`, `packages/`, `tests/` and `infra/`. It also added rule 3, `scripts/report-planning-refs.mjs` (`yarn report:planning-refs`). The script matches the fourteen `rule 3` rows inside comment spans only and **always exits 0**. It is not chained into `lint:check`. On `feat/test-speed-and-debt` it reports `planning-reference report: 0 findings`, with `UTF-16` ×2 allowlisted.

It stays report-only because the three parallel branches still carry the references they inherited or wrote themselves. An enforcing check would turn each of them red at its restack.

## Trigger

All three of these have restacked onto phase 255 and run the restack recipe of `255-10-SUMMARY.md`:
- `feat/voter-production-readiness` (v2.20)
- `feat/admin-content-editing` (v2.21)
- `feat/multi-tenant-foundations`

The recipe is: `ledger.mjs resolve` at each conflict stop, `replay --apply`, `comments-only.mjs`, the census for the branch's own references. Each tip must then show `yarn report:planning-refs` at 0 findings.

## Shapes (choose one)

1. An `--enforce` mode in `scripts/report-planning-refs.mjs`, exiting 1 on any finding, chained into `lint:check` as `report:planning-refs --enforce`. The unit test today asserts that `--enforce` exits 2 (usage error), so that case changes with it.
2. The rule moved into `scripts/assert-comment-hygiene.mjs` as a third rule. The guard's header rules out a flag-gated or warn-only tier, so this works only when the rule is unconditional.

## Proof

- Red first: a planted comment reference (for example `// decided in D-08` on a comment line) makes the enforcing command exit exactly 1. The same id in a string literal must not.
- The chain: `yarn lint:check` is red on the planted violation, and green after it is restored.
- Record the new `lint:check` membership count.
