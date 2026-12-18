---
created: 2026-12-18
title: Turbo cache hits hide unit tests that pass only with a developer's root .env or speed
area: turbo.json, CI validation job, packages/*/tests, scripts/tests, tests/tests
severity: follow-up
source: Phase 222 plan 222-16 CI evidence runs (222-WALK.md, findings C8-C12)
related_phase: 222
files:
  - turbo.json
  - .github/workflows/main.yaml (frontend-and-shared-module-validation)
tags: [ci, testing, turbo, follow-up]
keywords: [turbo-cache, cache-miss, SUPABASE_URL, root-env, vitest-timeout, validation-job]
---

## Problem

In the 222-16 evidence runs, five unit failures surfaced one at a time: dev-seed client tests, the account-access client test, the frontend modal timer, the hosted-settings parity test's 5 s timeout, and admin clients built at module load. Each was hidden by a Turbo cache hit until a change forced a cache miss for that package. Each test passed on a developer machine because the root `.env` supplied `SUPABASE_URL` and keys, or because the machine is about 10x faster than CI's runner. CI's validation job has no root `.env`. The base very likely holds more tests of the same kind.

## Suggested direction

- Run every unit task once uncached with the Supabase variables blank, e.g. `SUPABASE_URL='' SUPABASE_SECRET_KEY='' PUBLIC_SUPABASE_URL='' npx turbo run test:unit --force --continue`. This passed on daea6e89ea, but it doesn't reproduce CI's slower runner.
- Consider a scheduled or periodic CI run with `--force` (no Turbo cache), so a hidden failure surfaces without waiting for an unrelated change.
- Consider making the unit runners ignore the root `.env` (or load a fixed test env), so local and CI see the same environment.
