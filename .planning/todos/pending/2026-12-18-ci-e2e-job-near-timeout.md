---
created: 2026-12-18
title: Shard the CI e2e-tests job, which takes over an hour
area: .github/workflows/main.yaml (e2e-tests)
severity: follow-up
source: Phase 222 plan 222-16, CI run 50210216491
related_phase: 222
files:
  - .github/workflows/main.yaml (e2e-tests)
tags: [ci, e2e, performance, follow-up]
keywords: [timeout-minutes, e2e-tests, runner-speed, sharding, workers]
---

## Problem

The `e2e-tests` job runs the whole suite on one runner with four workers. Runs so far, from GitHub's job times:

| Run | Tests | Job |
| --- | --- | --- |
| 50210216491 | 1110 | 62 min 15 s |
| 51137965200 | 1199 | 63 min 39 s |
| 51146962610 | 1199 | 73 min 35 s |
| 51180746655 | 1199 | 73 min 42 s |

The suite of the Voter App branch has 1337 tests, for which the slowest of these runs scales to about 82 minutes. Runner speed varies: other runs of the same 1199 tests were ten minutes faster.

## Done

The limit was 70 minutes. It is now 125: 1.5 times the scaled 82 minutes, rounded up to a multiple of 5, the workflow's own rule.

## Remaining

A verdict that takes 80 minutes is late, and the limit has to grow with every added test (`ciJobTimeoutsGate` accepts at most 180). Shard the suite across two or more jobs (Playwright `--shard`), or move a slow, self-contained group of projects into its own job, as `e2e-video-webkit` already is. The permutation projects are one serial chain, so `--shard` alone may not divide them evenly; measure first.
