---
phase: 211-ranking-answers-in-the-data-model-and-matching
plan: 04
subsystem: frontend matching
tags: [preference-order, ranking, borda, imputation, e2e-full-run]
requires:
  - "PreferenceOrderQuestion with ensureValue / effectiveMax in @openvaa/data (211-02)"
  - "pairwise encoding (211-01) and the all-missing reference filter (211-03)"
provides:
  - "borda() in apps/frontend/src/lib/utils/matching"
  - "imputeParentAnswers ranking branch (MATCH-05)"
  - "the phase's closing full run 211-full, 1018/1018"
affects: [matchStore party / alliance matching, Phase 212+]
tech-stack:
  added: []
  patterns: ["bucket-average Borda count with Map-keyed totals", "child values ensured through the question before aggregation"]
key-files:
  created:
    - apps/frontend/src/lib/utils/matching/borda.ts
    - apps/frontend/src/lib/utils/matching/borda.test.ts
    - .planning/workstreams/preference-order/phases/211-ranking-answers-in-the-data-model-and-matching/evidence/211-04-full-run.md
  modified:
    - apps/frontend/src/lib/utils/matching/index.ts
    - apps/frontend/src/lib/utils/matching/imputeParentAnswers.ts
    - apps/frontend/src/lib/utils/matching/imputeParentAnswers.test.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/routes/spike/preference-order/* (lint and format only)
decisions:
  - "Party ranking imputation is a bucket-average Borda count: unranked choices share the mean of the remaining positions, ties break by choice order, the output is truncated to the question's effectiveMax"
  - "The spike route /spike/preference-order is listed in PAGES_WITHOUT_PAGEVIEW (it belongs to no app); the entry goes when the route is removed"
metrics:
  duration: "~75 min (incl. 48 min full E2E run)"
  completed: 2026-12-10
  tasks: 3
  files: 15
requirements-completed: [MATCH-05]
---

# Phase 211 Plan 04: Borda-count party imputation and the phase's closing run Summary

A party with no ranking of its own is now matched on the bucket-average Borda ranking of its candidates' rankings (pure `borda.ts`, called from a new `PreferenceOrderQuestion` branch of `imputeParentAnswers.ts` that replaces the Borda TODO), and the phase closes on a green full run, `211-full`, 1018/1018 at `c858ae1cd`, +0 against `206-full`.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Tracer: unanswered party matched on its candidates' Borda ranking (red first) | 9b200cd8a | borda.ts, index.ts, imputeParentAnswers.ts, imputeParentAnswers.test.ts |
| 2 | Borda imputation contract pinned; M1–M3 | 978e287e4 | borda.test.ts, imputeParentAnswers.test.ts |
| 3 | Gates and the closing full run | a5ffa4f35, c858ae1cd (gate fixes), fd9264dbb (evidence) | spike route files, pageviewRoutes.ts, evidence/211-04-full-run.md |

## Red-first evidence (Task 1)

Before the branch existed, `npx vitest run src/lib/utils/matching/imputeParentAnswers.test.ts`:

```
AssertionError: expected undefined to deeply equal [ 'A', 'B', 'C', 'D' ]
 ❯ expect(proxy.answers['rank-q']?.value).toEqual(['A', 'B', 'C', 'D'])
Test Files  1 failed (1)   Tests  1 failed | 6 passed (7)
```

After: `src/lib/utils/matching` 5 files, 28 tests passed; the proxy carries `A>B>C>D` and matches the voter through `MatchingAlgorithm` (Manhattan, Neutral) at distance 0. The TODO is gone (`grep -c 'TODO: For preference order'` = 0).

## Mutation results (Task 2)

Suite after Task 2: 6 files, 42 tests. Each mutation of `borda.ts` was run and restored with `git checkout --`; `git diff --exit-code HEAD -- borda.ts` clean afterwards.

- **M1** (unranked score 0): red, 2 failed — the borda worked case `A>B>C>D, B>A>C>D, D` and the tracer.
- **M2** (plain object instead of `Map`): red, 1 failed — the `'__proto__'` case.
- **M3** (ties by reverse choice order): red, 10 failed — every tie-dependent borda and imputation case.

## Gates and the full run (Task 3)

All seven gates exit 0 on `c858ae1cd` (build, test:unit, lint:check, format:check, comment-hygiene, e2e-coverage-tags, a11y-scan-wiring). `tests/e2e-runs/211-full`: wrapper exit 0, no void marker, preflight 1/0, restore ok, 1018 passed of 1018, 0 failed / flaky / skipped / didNotRun, 138 projects all green, `perm-org-matching` 3/3. Full record: `evidence/211-04-full-run.md`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Spike route failed the frontend lint and format gates**
- **Found during:** Task 2 (`yarn workspace @openvaa/frontend lint`) and Task 3's first gate pass
- **Issue:** 21 `func-style` errors, one `import()` type annotation and nine unformatted files in `apps/frontend/src/routes/spike/preference-order/`, committed after `206-full`; `lint:check` and `format:check` could not exit 0
- **Fix:** arrow consts to function declarations, `import type { Attachment }`, `prettier --write`; spike unit tests 7/7
- **Commit:** a5ffa4f35

**2. [Rule 3 - Blocking] pageviewRoutes route-tree test red on the spike route**
- **Found during:** Task 3 first gate pass (`yarn test:unit`, 3 failed in `pageviewRoutes.test.ts`)
- **Issue:** `/spike/preference-order` was in neither `PAGEVIEW_ROUTES` nor `PAGES_WITHOUT_PAGEVIEW`
- **Fix:** listed in `PAGES_WITHOUT_PAGEVIEW` (no app owns it); the test forces removing it with the route
- **Commit:** c858ae1cd

Task 2's verify command `yarn workspace @openvaa/frontend lint` was red at commit `978e287e4` only because of deviation 1 (this plan's files linted clean); it is green from `a5ffa4f35`.

## Threat model

T-211-11 mitigated (Map totals, M2 red). T-211-12 mitigated (every child value through `question.ensureValue`, only arrays aggregated, `borda` called only when one survives, inside the existing try/catch). T-211-13 mitigated (verdict read from `summary.json` by the plan's verify command: passed). No new surface.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/utils/matching/borda.ts, borda.test.ts, evidence/211-04-full-run.md
- FOUND: commits 9b200cd8a, 978e287e4, a5ffa4f35, c858ae1cd, fd9264dbb
