---
created: 2026-11-25T18:30:00.000Z
title: Job-level timeouts for every job of main.yaml
area: ci
severity: minor
source: Phase 189.1.1 code review IN-06
owner: the maintainer of the CI workflows
files:
  - .github/workflows/main.yaml
tags: [ci, improvement]
keywords: [github-actions, timeout-minutes, ci, runners]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
completed: 2026-12-02
status: completed
---

## Problem

No job of `.github/workflows/main.yaml` sets `timeout-minutes`: all thirteen run under GitHub's six-hour default, so a stuck step holds a runner for six hours before the job fails. Phase 189.1.1's review raised it on `frontend-and-shared-module-validation` (IN-06), the job that gained the shutdown check (`yarn check:shutdown-exit`), its first step that starts server processes. That script bounds each of its own waits and kills its children on every way out, so the new step is not itself the risk; the gap is the same on every job and predates the phase.

Deferred from phase 189.1.1, not fixed there: the condition is outside the phase's changed lines, and an edit of `main.yaml` then would have undone the phase's observed full `main.yaml` run (D-14i), needing a second operator-approved `ci-evidence/**` push and a CI run of about 35 minutes for an Info finding. The record is in `.planning/workstreams/deployment/phases/189.1.1-address-tech-debt-the-consent-prompt-covers-an-answer-choice/deferred-items.md` § From plan 18.

## Done when

- Each of the thirteen jobs of `main.yaml` carries `timeout-minutes`, set from its observed durations (read from CI runs, not local ones, since the CI runner is slower) with the margin over the slowest observed run stated beside it.
- One `main.yaml` run through the `ci-evidence/**` channel is green at job level after the change, and its run id and each job's duration are recorded.

## Resolution (2026-12-02, phase 190.1.1, workstream deployment)

Closed by plans 190.1.1-08 and 190.1.1-27 (decision D-B7).

- Each of the thirteen jobs has a `timeout-minutes`, with the slowest observed CI run and the rule (1.5 times that, rounded
  up to a multiple of 5, with a floor of 10) in a comment beside it. `scripts/tests/ciJobTimeoutsGate.test.ts` fails on a job
  without one; it was seen red on all thirteen first.
- CI run 46956838305 (`ci-evidence/190.1.1-final` at `87005c9b1`) is green at job level, 13 of 13, every job under its
  timeout (`TIMEOUTS_OBSERVED=yes`). Minutes taken / allowed: dependency-audit 1.0/10, dev-seed-integration 3.8/10,
  docker-image-build 3.7/10, e2e-tests 30.9/70, e2e-visual 9.1/10, frontend-and-shared-module-validation 8.8/15,
  infra-validate 2.0/10, node-engine-range-negative-control 0.3/10, secret-scan 0.5/10, skill-drift-check 0.3/10, sql-lint
  3.0/20, supabase-tests 1.9/10, supabase-types-drift 2.2/10.
- After that run, `6728e22bc` raised `e2e-visual` to 15 by the same rule, since its 9 min 6 s was its new slowest run. That
  line has not been run in CI: todo `2026-12-02-e2e-visual-timeout-line-not-yet-in-ci-or-staging`.

Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-08-ci-gates.md`, `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-27-ci-evidence.md`.
