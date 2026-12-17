# Phase 250: Test Speed — Measure, Then Cut - Context

**Gathered:** 2026-12-13
**Status:** Ready for planning
**Mode:** Smart discuss, auto-answered. The operator asked for work that needs little of their attention, so every grey area takes the recommended answer below; anything that would need a product decision is deferred, not decided.

<domain>
## Phase Boundary

Measure where the full E2E run and the unit suites spend their wall-clock time, on this 4-CPU cloud host (`E2E_SLOW_HOST=1`: 3 workers, 180 s per-test ceiling, ~42 min full run) and, from the CI logs, on GitHub Actions (4 workers, measured at 1382-1415 s). Then make the speed-ups the measurement supports without weakening, skipping or retrying any test, and close the test-speed todos named in the roadmap's success criteria.

Out of scope: CI workflow changes (phase 251), product bug fixes (phase 252), anything a parallel workstream claims.
</domain>

<decisions>
## Implementation Decisions

### Measurement
- The baseline is one complete full run at this branch's base (`b300f161f` plus planning commits only) under `tests/e2e-runs/250-baseline`, with `--vite-debug`, analysed with the existing `tests/scripts/e2e-timing.mjs` and `results.json`. No new timing tool unless those cannot answer a question; extend `e2e-timing.mjs` if so.
- The analysis computes, from `results.json`: wall time per project and per scheduling phase, the critical path through the project dependency graph (the serial perm chain is the suspected dominant term, because every perm setup replaces the one project's `app_settings` row), worker utilisation (busy worker-seconds over 3 x wall), the slowest 30 tests, and the time before the first test (wrapper start, Supabase, dev-server warm-up) and after the last (the closing stack restart).
- Unit suites: `yarn test:unit` timed per workspace with Turbo's summary, plus the pgTAP run; the frontend Vitest config's pool, isolation and environment settings are part of what is examined.
- The measurement is written to `250-MEASUREMENT.md` with the commands that produced it, so a later run can repeat it.

### What may change
- Allowed: the project dependency graph where two projects provably share no state; worker count per host posture, if measured faster and green; replacing fixed waits with awaited conditions; sharing seeding or sign-in work that several projects repeat; dev-server warm-up before the first spec; the wrapper's own start and closing steps; Vitest pool and isolation settings, where the suites stay green and isolated.
- Not allowed: removing or skipping a test, loosening an assertion, adding retries, raising a timeout to hide slowness, or merging two tests into one that asserts less. Each test keeps its title; test-count deltas are recorded.
- Parallelising the perm chain across datasets is in scope only if the research shows a way that keeps each dataset's `app_settings` row its own (e.g. a project per dataset with a server able to serve it); otherwise it is recorded with the measured cost and deferred.
- A change that turns out to need a schema migration is deferred to a later phase, not made here.

### Proof
- Every change is followed by targeted `--project` runs of the projects it touches, then one full run at the phase's end, which must be green, hold the baseline's test titles plus recorded deltas, and be faster. The saving is stated in minutes, same host, same posture.
- A void run (exit 8) is re-run, never counted.

### Claude's Discretion
- How plans are split, the order of the speed-ups, and whether a candidate is worth its risk given the measured saving (one under ~1 minute on the full run need not be taken).
</decisions>

<code_context>
## Existing Code Insights

### Reusable Assets
- `tests/scripts/e2e-run.sh`: the wrapper, with `--run-dir`, `--project` (the last one wins), `--workers`, `--vite-debug`, `--no-db-reset`, `--no-watch`; writes `results.json`, `env-posture.txt`, `devserver.log`, `heartbeat.log`, `host-state.log`.
- `tests/scripts/e2e-timing.mjs`: per-phase timing, dev-server first-request latencies, heartbeat lateness, a `--reference` ratio against another run.
- `tests/scripts/e2e-report.mjs`, `e2e-spec-verdict.mjs`, `e2e-evidence.mjs`: report readers.

### Established Patterns
- `tests/playwright.config.ts` (1211 lines, 87 named projects): the perm family is one linear chain (`PERM_CHAIN_ANCHOR` → each perm setup waits on the previous spec project), because each perm setup REPLACEs the single project's `app_settings` row; base and perm datasets have mutually destructive pre-clears.
- Workers: `CI ? 1 : GITHUB_ACTIONS ? 4 : ON_SLOW_HOST ? 3 : 6`; the comment beside it records the measurements behind each value.
- `tests/tests/helpers/timeouts.ts`: `TIMEOUTS.testMax` 90 s / 180 s; per-test budgets above it are named `// reason:` exceptions.
- `env-posture.txt`'s `expected_workers` ignores `--workers` and `E2E_SLOW_HOST` (todo `2026-11-29-env-posture-expected-workers-ignores-override`).

### Integration Points
- `app_settings` is keyed by `project_id` (`apps/supabase/supabase/schema/106-app-settings.sql`); the dev server serves one `PUBLIC_PROJECT_ID`, which is why datasets sharing it must serialise.
</code_context>

<specifics>
## Specific Ideas

- Todos this phase closes or checks: `2026-11-29-env-posture-expected-workers-ignores-override`, `select-election-walk-path-nondeterministic`, `e2e-steps-that-work-around-a-missing-shared-step`, `2026-10-09-175-local-storage-volume-holds-gigabytes-no-row-accounts-for`, `2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server` (a cold-server effect the warm-up may remove). Each closed todo moves to `.planning/todos/completed/` with `resolves_phase: 250`.
- Before touching a file, check it against `origin/feat/voter-production-readiness`, `origin/feat/admin-content-editing` and `origin/akita-ship-wip` (`git log <base>..<branch> -- <file>`); a file those branches change is avoided or the change kept minimal.
</specifics>

<deferred>
## Deferred Ideas

- CI-side speed (Yarn cache, consolidating the Supabase-hosting jobs): phase 251.
- A Docker-free local Supabase: needs an operator decision.
</deferred>
