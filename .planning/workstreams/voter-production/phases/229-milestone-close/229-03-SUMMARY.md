---
phase: 229-milestone-close
plan: 03
subsystem: E2E page load budgets of the Contestant App
tags: [e2e, timeouts, performance, D-08, CLOSE-01]
requires: [229-01, 229-02]
provides:
  - "the evidence for the two contestant page budgets and the journey's ceiling, beside them"
affects: [229-10, 229-11]
key-files:
  created:
    - .planning/todos/pending/2026-12-22-serve-paraglide-without-source-maps-in-dev.md
    - .planning/todos/pending/2026-12-22-voters-download-every-locales-messages.md
  modified:
    - tests/tests/helpers/timeouts.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
decisions:
  - "D-08 is answered by the host together with the unbundled dev server: the waits stay, and the app needs no fix"
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 03: The Slow Contestant App Load Summary

Branch: B (host)

The cause is this 4-CPU host together with the unbundled dev server the suite runs against, not the Contestant App (229-D08-SLOW-LOAD.md). The waits keep their values and now state their evidence. Nothing changes for a voter.

The measurements that decide it, time to the first data request at three workers with the trace on:

| Served by | Median | Slowest page shown |
| --- | --- | --- |
| Dev server | 4.0 and 4.7 s | 7.3 and 8.4 s |
| Production build, same host and data | 0.7 s | 2.0 s |

A load fetches about 425 modules (47 MB) from the dev server, voter and admin pages are as slow, and loading the CPUs with unrelated work alone doubles the time. The report's confidence is medium that this is the whole of the 9.5 s case: loads at three workers reached 7.0 s, and the case itself was not replayed.

## Commits

| Commit | What |
| --- | --- |
| 2679cfeaf | test: the reasons of `CONTESTANT_HOME_SHOWN_TIMEOUT`, `CONTESTANT_PAGE_SHOWN_TIMEOUT` and `JOURNEY_TEST_MAX`; comments only |
| f24a7d7d7 | docs: the two todos |

## Values kept

| Budget | Value | Measured |
| --- | --- | --- |
| `CONTESTANT_HOME_SHOWN_TIMEOUT` | 20 s | 9.5 s to the first data request, then up to 3.5 s to the content |
| `CONTESTANT_PAGE_SHOWN_TIMEOUT` | 20 s | 8.2 s on a question page, 9.8 s on the questions list |
| `JOURNEY_TEST_MAX` | 360 s | walks of 178-250 s beside the perm chain |

## Run of record

`229-03-contestant-journey` on f24a7d7d7: 7 of 7 passed, the project's 3 equal to `229-01-admin-access-4`, not void. It is the one project the plan asks for in this branch and the lightest that loads both changed files: only comments changed, so no other project can behave differently. No red run, as no behaviour changed. Expected E2E count change: 0.

The journey's walk took 104 s alone in this run; its comment says about 85 s. The ceiling rests on the loaded figure, so the comment was left.

Gates: Prettier and ESLint, `yarn typecheck:tests`, `yarn assert:comment-hygiene`, the frontend check.

## Todos filed

- `2026-12-22-serve-paraglide-without-source-maps-in-dev.md`: 20-32 % off loaded page loads in development and E2E runs.
- `2026-12-22-voters-download-every-locales-messages.md`: in production a first visit downloads all seven locales' messages, the Admin App's included: 343 of about 650 KB compressed, 244 KB at the merge base.

Neither is implemented.

## Deviations from Plan

- The plan files a todo only when the cause is not established. These two were asked for by the orchestrator and are the report's follow-ups, not open questions about the cause.
- `helpers/index.ts` and the two fixtures of the plan's file list are unchanged: they only use the constants.

## Self-Check: PASSED
