---
phase: 254-milestone-code-debt
plan: 02
subsystem: e2e-voter-journey
tags: [e2e, voter, diagnosis, load, vite]
requires: [254-01]
provides:
  - "Ruling on the voter-journey category-intro red: not reproducible under induced load on a cold dev server on this host"
  - "The todo's open operator questions as a todo of their own, needs_decision: yes"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["loaded cold-server runs: N busy loops started by recorded pid, 60 s prewarm, one wrapper run, stopped by pid"]
key-files:
  created:
    - .planning/todos/pending/2026-12-14-voter-journey-reload-operator-questions.md
    - .planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/254-02-SUMMARY.md
  modified:
    - .planning/todos/pending/2026-10-10-voter-journey-category-intro-red-under-load-on-a-cold-server.md
decisions:
  - "voter-journey red ruled not reproducible under load on a cold server: 5 of 5 loaded runs green, 0 socket losses in 15 page consoles, load1 above 2 x nproc throughout; consistent with the 2026-10-11 host-sleep diagnosis. No code change."
  - "The todo's open items 1-4 (lid-close void marker, serving without Vite's socket, category selection across a reload, which end closes the socket) split into 2026-12-14-voter-journey-reload-operator-questions.md for the operator"
requirements-completed: [SC-5]
metrics:
  duration: "~40 min (19:00-19:40 UTC), almost all of it E2E wall time"
  completed: 2026-12-14
---

# Phase 254 Plan 02: voter-journey category-intro red under load Summary

**Ruled, not fixed: five voter-journey runs on a cold dev server under a held load of about 3 x nproc are green, with no Vite socket loss and no reload in any page console. That is consistent with the 2026-10-11 diagnosis, where a host sleep transition closed the dev socket. No code change.**

## Method

- Tree: `5859c7f20` (head at plan start; no served-code change in the phase yet). `yarn build` fully cached.
- Load: eight `node -e 'for(;;){}'` busy loops on the 4-CPU host, started 60 s before the wrapper. Their pids were recorded in the driver log and they were stopped by pid after the wrapper exited. `pgrep` found none left after any run. Driver script: `/tmp/claude-0/s/265529498115/scratchpad/loaded-vj.sh` (scratch, not kept in the tree).
- Each run: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-02-load-<n> --no-db-reset --no-watch --vite-debug --project voter-journey`, then `node tests/scripts/e2e-evidence.mjs <dir>`. Each wrapper starts its own dev server, so every run is on a cold server.
- Console search: every `console.log` page-console attachment in each run's `results.json`, searched for `server connection lost` (the 2026-10-11 method). `[vite] connecting` lines were counted as a reload indicator, and each `devserver.log` was searched for `page reload`, `server restarted` and `optimized dependencies changed`.
- Load figures are the `host-state.log` samples taken inside the voter-journey project's window (first test start to last test end).
- **Slice:** the red run's slice (`--project perm-no-nomination`, beside four cold sign-ins) no longer exists in `tests/playwright.config.ts`, so only the project chain was used.

## Runs (Task 1)

None was void, and all five are green under D-16a (wrapper-exit 0; failed, flaky, skipped and didNotRun all 0). `sleep_assertion=none` (Linux) and `vite_debug=true` in every run.

| Run | Verdict | Journey start (s into Playwright) | Full journey (s) | voter-journey window (s) | load1 min/mean/max | psi_cpu_some min/mean/max | Heartbeat max late (ms) | Page consoles | `connection lost` | `[vite] connecting` |
|-----|---------|------|------|------|------|------|-----|---|---|----|
| 254-02-load-1 | 5/5 green | 21.4 | 78.5 | 185.7 | 10.25 / 11.83 / 13.21 | 81.6 / 84.1 / 88.9 | 85 | 3 | 0 | 24 |
| 254-02-load-2 | 5/5 green | 22.9 | 79.4 | 193.0 | 11.10 / 11.79 / 12.60 | 82.0 / 84.7 / 89.3 | 122 | 3 | 0 | 24 |
| 254-02-load-3 | 5/5 green | 21.7 | 78.4 | 180.6 | 10.71 / 11.87 / 12.98 | 80.9 / 84.1 / 88.4 | 94 | 3 | 0 | 24 |
| 254-02-load-4 | 5/5 green | 22.7 | 81.5 | 189.1 | 10.89 / 12.12 / 14.14 | 82.0 / 84.8 / 88.1 | 107 | 3 | 0 | 24 |
| 254-02-load-5 | 5/5 green | 22.0 | 83.5 | 198.8 | 10.17 / 11.77 / 13.32 | 82.5 / 85.0 / 89.9 | 103 | 3 | 0 | 24 |
| ref: 254-01-A1-voter-journey (unloaded) | 5/5 green | – | 52.4 | 133.3 | 1.72 / 2.44 / 3.45 | 9.9 / 14.7 / 20.6 | 29 | 3 | 0 | 24 |

- In every sample, load1 stayed above 2 x nproc = 8, and psi_cpu_some was saturated (above 80 %).
- The walk was 50-60 % slower than unloaded, but no step failed.
- `[vite] connecting` appeared 24 times per run, the same count as the unloaded reference, so there was no reconnect beyond the navigations the spec makes.
- No `devserver.log` held a reload or restart line.
- **Total: 0 socket losses in 15 page consoles.**

## Verdict (Task 2)

No run was red, so nothing needed classifying and the overload-artefact path was not used.

- The source todo received `## Resolution (phase 254, 2026-12-14)` with the runs, the load figures and the console counts. It records the result as not reproducible under induced load on a cold dev server, consistent with the host-sleep diagnosis. The wrapper's sleep assertion covers an idle sleep on macOS; this host has none to take, and the heartbeat voids a paused VM.
- The todo's open items 1-4 are filed as `.planning/todos/pending/2026-12-14-voter-journey-reload-operator-questions.md` with `needs_decision: yes` and a link back:
  1. a void marker for a closed lid;
  2. serving the suite without Vite's socket;
  3. the category selection across a reload (a product question);
  4. which end closes the socket.
- Plan 13 closes the source todo.

## Test-count deltas (D-16)

Per-project counts in every run equal `253-final`'s `byProject`: `data-setup-base` 1, `voter-journey` 3, `data-teardown-base` 1. **Delta 0; no title pins changed.** No code, spec or fixture changed, so the running expectation stays `253-final`'s with plan 01's zero deltas.

## Deviations from Plan

- The plan's two extra slice runs were not made, because the red run's slice project (`perm-no-nomination`) no longer exists. As the plan provides, the record says that only the project chain was used.

Otherwise the plan executed as written. No stubs and no threat flags; T-254-03 was met (burners started and stopped by recorded pid, nothing else stopped).

## Commits

- `edfbaf640` docs(254-02): rule the voter-journey red not reproducible under load; split the operator questions
- the plan-close commit with this SUMMARY, STATE.md and ROADMAP.md

## Self-Check: PASSED

- Run directories `tests/e2e-runs/254-02-load-{1..5}` exist (git-ignored, kept on disk), each with `wrapper-exit` 0 and `summary.json`; none holds `VOID-host-suspend.txt`.
- Both todo files exist; commit `edfbaf640` is on `feat/test-speed-and-debt`.
