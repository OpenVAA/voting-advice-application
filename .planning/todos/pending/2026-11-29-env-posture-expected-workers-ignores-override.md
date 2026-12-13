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
---

# Make env-posture.txt's expected_workers honour --workers and E2E_SLOW_HOST

## Origin

Finding IN-07 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

`e2e-run.sh` (around line 1282) writes `expected_workers` as 4 or 6 even when `--workers` overrides it, or when `E2E_SLOW_HOST` sets 3. `workers_override` is written beside it, but anyone auditing the observed-versus-expected posture sees a false mismatch.

## Solution

Write `expected_workers=${WORKERS:-<config default>}`, where the default is the value `tests/playwright.config.ts` resolves, `E2E_SLOW_HOST` included.
