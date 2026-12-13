---
created: 2026-11-29
title: Make env-posture.txt's expected_workers honour --workers and E2E_SLOW_HOST
area: tests
tags: [tests, tooling, improvement]
keywords: [e2e-run, env-posture, workers, e2e-slow-host, audit]
source: "Phases 197-200 code review, IN-07"
files:
  - tests/scripts/e2e-run.sh
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "e2e"
  app: "none"
  type: "ci-tooling"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win; e2e-run.sh still writes 4 or 6"
resolves_phase: 250
---

# Make env-posture.txt's expected_workers honour --workers and E2E_SLOW_HOST

## Origin

Finding IN-07 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

`e2e-run.sh` (around line 1282) writes `expected_workers` as 4 or 6 even when `--workers` overrides it, or when `E2E_SLOW_HOST` sets 3. `workers_override` is written beside it, but anyone auditing the observed-versus-expected posture sees a false mismatch.

## Solution

Write `expected_workers=${WORKERS:-<config default>}`, where the default is the value `tests/playwright.config.ts` resolves, `E2E_SLOW_HOST` included.

## Resolved in phase 250 (2026-12-13)

`tests/scripts/e2e-run.sh` now writes `expected_workers` from `config_workers`, which mirrors `playwright.config.ts`'s workers expression (`E2E_SLOW_HOST` included), with `--workers` winning; `tests/tests/utils/e2eRunPosture.test.ts` holds the mirror to the config's expression (plan 250-03, ec74a4fc5). Proven by `tests/e2e-runs/250-03-lpt` and by the phase's full run `tests/e2e-runs/250-final` (1030/1030), whose `env-posture.txt` records `expected_workers=3` and `observed_workers=3` on this `E2E_SLOW_HOST=1` host.
