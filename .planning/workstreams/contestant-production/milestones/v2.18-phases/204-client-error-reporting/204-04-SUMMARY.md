---
phase: 204-client-error-reporting
plan: 04
subsystem: docs + test docs
tags: [ops, docs, consent, e2e]
requires: ["204-01", "204-02", "204-03"]
provides:
  - "operations page § Client errors (fields, never-recorded, limits, Consent, PostHog, Reading them)"
  - "tests/README.md client-error-reporting row and E2E_DEVSERVER_LOG sentence"
  - "CLAUDE.md Testing sentence"
  - "evidence/204-04-full-run.md (premise check; full run green on waveB-final-full; log scan)"
affects: [210]
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/204-client-error-reporting/evidence/204-04-full-run.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/intro/+page.md
    - tests/README.md
    - CLAUDE.md
decisions:
  - "D8 no consent for the server-log record (four reasons written), residual risk named with Firefox's URL constructor example"
  - "D16 no consent for the PostHog leg; Sec-GPC requests not forwarded; analytics consent stays the deployer's determination"
metrics:
  completed: 2026-12-01
  tasks: 2
  files: 5
---

# Phase 204 Plan 04: Docs and phase close Summary

Operator docs for client error reporting (record fields, what is never recorded, limits, written consent position with residual risk, the PostHog `$exception` subsection and the Logs Insights query), the README/CLAUDE.md entries for the wrapper-only `client-error-reporting` project, and the deferral premise check — complete pending deferred E2E (the phase-close full run is the orchestrator's merged wave run).

## Commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 | dba8e4bb5 | docs(204-04): document client error reporting for operators |
| 2 | (this plan's docs commit) | evidence file, SUMMARY, ROADMAP tick of 204-01 |

## Task 1 checks

- `grep -c "## Client errors"` → 1; `filter msg = "Client error"` → 1; `### PostHog` → 1 (204-02 executed) and the page names `Sec-GPC`; `### Consent` and `### Reading them` present.
- Limits quoted in the docs equal the constants in `clientErrorReport.ts`: `MAX_REPORTS_PER_PAGE = 10`, `MAX_CLIENT_ERROR_REPORT_BYTES = 2048`, `MAX_CLIENT_ERROR_BODY_BYTES = 4096`, `CLIENT_ERROR_BUCKET_CAPACITY = 60`, `CLIENT_ERROR_REFILL_PER_SECOND = 1`, `MAX_MESSAGE_LENGTH = 300`, `MAX_FRAMES = 5`.
- `npx prettier --check` over the two docs pages, `tests/README.md` and `CLAUDE.md`: pass.
- No code in this plan: `git diff --stat e9ae2c8ed..dba8e4bb5 -- apps/frontend apps/supabase packages tests ':!tests/README.md'` → empty.
- Hygiene grep (`Phase N|D-NN|OPS-|T-204|.planning/`) over added lines in `apps tests CLAUDE.md`: no output.

## Task 2

Premise check recorded in `evidence/204-04-full-run.md`: `L = e9ae2c8ed`; after it only the two `apps/docs` pages changed (delta 0). `PHASE_E2E=deferred`. The todo `2026-11-28-client-runtime-error-reporting.md` stays in `.planning/todos/pending/` until the run is green (the plan moves it only on green).

## Deferred E2E

- Phase-close full run on the merged wave tree: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch`, against `196-full` (773/773, 760 titles) + `client-error-reporting` +5, every other project +0, plus siblings' deltas. It is the covering run of 204-02 and 204-03.
- The `client-error-reporting` targeted red/green runs of 204-03.
- The log scan, findings-as-todos, `PHASE_E2E=green`, ROADMAP ticks of 204-02/03/04 and the todo move: steps listed in the evidence file.

## Deviations from Plan

- The full run, the log scan and the todo move are deferred (wave B rules); ROADMAP ticks only 204-01, whose acceptance does not hinge on E2E.
- `tests/README.md` § Run sentence was appended to the existing paragraph naming `bank-auth` and `contestant-identity-provider` (one added sentence).

## Known Stubs

None.

## Self-Check: PASSED

## Wave B close (2026-12-02)

**Status: complete.** `PHASE_E2E=green` on `tests/e2e-runs/waveB-final-full` (872/872, 0 failed, 0 did not run, exit 0, no void marker; reconciled against `196-full` 773 with the summed wave B deltas, +99), the covering run of 204-02 and 204-03 (D14); `client-error-reporting` +5. Log scan: 7 `Client error` lines, all probes matched to their `client-error-probe` annotations, 0 non-probe findings (no todo filed), 0 dropped-count lines. Wave B fix commit on this phase's docs: `5e3a454c3`. The todo `2026-11-28-client-runtime-error-reporting.md` moved to `completed/`; 204-02, 204-03 and 204-04 ticked in ROADMAP; VALIDATION signed off. Details: `evidence/204-04-full-run.md` § Wave B final full run.
