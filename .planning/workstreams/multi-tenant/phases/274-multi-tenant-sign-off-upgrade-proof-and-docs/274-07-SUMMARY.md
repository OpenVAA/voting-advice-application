---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 07
subsystem: close
tags: [e2e, opt-in, plants, records]
requires: [274-06]
requirements: [CLOSE-01, CLOSE-02, CLOSE-03]
---

# Phase 274 Plan 07: opt-in runs, plants, SC4 re-check and records Summary

## Failure texts that count as a plant's own reach, fixed before the first plant run (plan check W8)

- Test (7), `lands in its own project`: `lands in its own project` as the assertion's text (a ticket in the wrong project), or `the page did not hydrate`, the text read from `tests/e2e-runs/273-05-p5-page-project-cache-red/results.json` for a page that cannot load its project's data.
- Test (6), `admits each admin to their own projects only`: `bare 404`, or a text naming the foreign project.
- A `Test timeout of` text, or any other, never counts.
