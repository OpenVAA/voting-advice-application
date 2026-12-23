---
created: 2026-12-14
title: "Parallel perm datasets (D1), parallel perm projects inside their stages (D2), and several test projects run in parallel"
area: e2e / harness
severity: minor
source: "250-MEASUREMENT.md disposition rows D1 and D2 (deferred in phase 250); the operator's option of 2026-12-14, filed by phase 254 plan 13"
files:
  - tests/playwright.config.ts
  - tests/scripts/e2e-run.sh
  - tests/tests/setup/
  - packages/dev-seed/src/templates/
resolves_phase: null
tags: [e2e, tests, harness, performance, multi-tenant]
keywords: [perm-projects, parallel, project-id, test-speed, full-run, preflight, vite]
triage:
  date: 2026-12-14
  package: "e2e"
  app: "all"
  type: "performance"
  size: L
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  re_check_trigger: "the multi-tenant milestone on feat/multi-tenant-foundations (phases 260-267) has completed"
  worked_on_elsewhere: "feat/multi-tenant-foundations decides how projects are created and isolated"
  note: "Deferred by the operator on 2026-12-14 (phase 254 CONTEXT D-04): evaluate after the multi-tenant milestone completes, not before"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

## Where this comes from

Phase 250 measured the full E2E run and recorded every speed-up candidate in the disposition table of [`250-MEASUREMENT.md`](../../milestones/v2.22-phases/250-test-speed-measure-then-cut/250-MEASUREMENT.md) (rows D1 and D2). Both were deferred there, and no todo carried them until this one. The 250 deferred items list them too: [`deferred-items.md`](../../milestones/v2.22-phases/250-test-speed-measure-then-cut/deferred-items.md).

## The two deferred candidates

- **D1: perm datasets in parallel, a project per dataset.** The perm window ran from 1410 to 2727 s of the baseline run (1317 s; 1298.4 s in `250-final`, unchanged within noise). Two lanes would save at most about half of it, less on a 4-CPU host with a second Vite. Deferred because it needs a second Vite process per project, a preflight per server, the project id threaded through about 72 setups and teardowns, and it still shares one edge runtime.
- **D2: the four large perm projects parallelised inside their stages.** The big four took 1023.3 s on one slot each; at 3 slots at most about 682 s comes off. Deferred because they share project-wide locks and the settings flag (config and spec headers); a spike was recommended to partition them by entity.

## The operator's option (2026-12-14)

Generate several test projects and run them in parallel, each with its own project id, instead of (or as the mechanism for) D1 and D2. Evaluate it properly after the multi-tenant milestone (`feat/multi-tenant-foundations`, phases 260-267) is complete: its tenancy model decides how a test project is created and isolated, which is what the option depends on.

## When re-checked

1. Read how the multi-tenant milestone creates a project and scopes the dev server and the edge runtime to it.
2. Measure the perm window again on the then-current `--project`-free full run (`e2e-timing.mjs --schedule`).
3. Decide between D1, D2 and several generated test projects by measured saving against the cost (Vite processes, preflight, edge runtime, CPU count), and plan the chosen one.
