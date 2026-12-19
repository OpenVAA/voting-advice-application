---
created: 2026-12-18
title: CI e2e-tests job uses about 62 of its 70-minute timeout
area: .github/workflows/main.yaml (e2e-tests)
severity: follow-up
source: Phase 222 plan 222-16, CI run 50210216491
related_phase: 222
files:
  - .github/workflows/main.yaml (e2e-tests, timeout-minutes 70)
tags: [ci, e2e, performance, follow-up]
keywords: [timeout-minutes, e2e-tests, runner-speed, sharding, workers]
---

## Problem

In run 50210216491 the `e2e-tests` job took 62 minutes against a 70-minute limit: the Playwright suite itself 56.8 min (1110 tests), plus setup and the 7-test analytics run. Runs earlier the same night took about 44 minutes, so runner speed varies a lot. A slower runner, or about 10% more tests, will hit the timeout and cancel the job.

## Suggested direction

- Shard the suite across two or more jobs (Playwright `--shard`), or move a slow, self-contained group of projects into its own job, as `webkit-video` already is.
- At minimum, track the job's duration per run and raise `timeout-minutes` only with a measured reason (the ciJobTimeoutsGate guard pins each job's timeout).
