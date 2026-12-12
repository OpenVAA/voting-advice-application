---
created: 2026-11-30T00:00:00.000Z
title: Diagnose the two intermittent gate tests, tcpForward.test.ts "BOUNDED time" and workflow-errexit.test.ts
area: tooling / tests
severity: major
milestone: current
source: v2.17-MILESTONE-AUDIT.md § Tech debt (phases 189.1.1 and 189.1.2), carried out of phase 190.1 by its decision D-14
files:
  - tests/tests/utils/tcpForward.test.ts
  - tests/scripts/tcp-forward.mjs
  - infra/scripts/workflow-errexit.test.ts
tags: [tests, ci, tooling, defect]
keywords: [intermittent, flaky, tcpForward, bounded-time, workflow-errexit, unit-gate, d-14]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
---

## Problem

Two unit-gate tests have each been seen red on an unchanged tree and green on the next run. Under the project's E2E
and gate rules there is no acceptable intermittent test: each one is a defect, in the test or in the code, to
diagnose and fix, never to retry until green.

What the v2.17 milestone audit recorded (`.planning/workstreams/deployment/v2.17-MILESTONE-AUDIT.md`, § Tech debt):

- **`tests/tests/utils/tcpForward.test.ts` (cited as `tests/utils/tcpForward.test.ts` by the audit), "BOUNDED time"** fails on some hosts: 463 of 464 once (phase 189.1.1); 475 of 475
  in the audit's own run. The case asserts an upper bound on wall-clock time, so host load is the first suspect, and
  is UNCONFIRMED.
- **`infra/scripts/workflow-errexit.test.ts`** was seen intermittent twice during phase 189.1.2, and green in that
  phase's final run. No error text was kept.

Phase 190.1 kept both out of its scope (D-14) and recorded them here. Its closing gates ran both (the `UNIT_EXIT` of
`.planning/workstreams/deployment/phases/190.1-address-tech-debt-key-rotation-security-advisories/evidence/190.1-14-closing.md`).

**A red in either still blocks the plan it occurs in.** Until this todo is closed, a plan that sees either red stops
and diagnoses it; it does not rerun the gate hoping for green.

## Solution

1. Reproduce each under load: loop the single test file (`yarn vitest run <file>`) a few hundred times, alone and
   beside a CPU-heavy job, and keep every failing run's full output.
2. For "BOUNDED time": read what the bound measures, and whether it measures the forwarder or the scheduler. A bound on
   wall-clock time under an uncontrolled host is the likely defect; replace it with a measure the code controls (an
   event order, a byte count, a fake clock) or justify the bound with a measurement.
3. For `workflow-errexit`: capture the failing assertion first; nothing about it is known yet.
4. Each fix is proven red first (the failing condition forced) and then green, as any test change in this project.
