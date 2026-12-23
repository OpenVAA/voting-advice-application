---
phase: 275-admin-flows-across-hosts
plan: 01
requirements: [RES-07, ACC-08]
completed: 2026-12-23
---

# Phase 275 Plan 01: The host-mode spec, red first Summary

Commits: `b1fb054e09`

The opt-in project `admin-across-hosts` holds 9 tests (11 with its two setup tests). It needs `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`, and no full-suite run collects it.

| Run | Tree | Result |
|---|---|---|
| `275-red` | before any fix, 7 tests, host load 30-40 | the central sign-in button, the no-contestant redirect and both invitation tests red for their reason; the two act-as tests red from load and no evidence |
| `275-red-2` | after plans 02 and 03, max load 8.6 | the three invitation tests green, the six link tests red for their reason |
| `275-green` | after plan 04 | 11 of 11 |
