---
phase: 250
slug: test-speed-measure-then-cut
created: 2026-12-13
nyquist: true
---

# Phase 250 — Validation Strategy

Derived from `250-RESEARCH.md` § Validation Architecture.

| Check | Proves | Command | When |
|---|---|---|---|
| Timing-analysis unit tests over a fixture `results.json` | SC-1 report fields (phases, critical path, utilisation, concurrency, worker processes) | `yarn test:unit:tests` | plan 01, after each change |
| Report from the baseline | SC-1 on real data | `node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-baseline --graph --schedule` | plan 01 |
| Unit-suite timings and counts, before and after the Vitest split | SC-1 unit half; C5 keeps every test | `yarn test:unit` with Turbo `--summarize`; `yarn workspace @openvaa/frontend test:unit` | plan 02 |
| `expected_workers` test pinned to the config expression | SC-4 | `yarn test:unit:tests` | plan 03 |
| Queue-order guard and identical dependency map and phase sets | SC-2 (no test changes meaning) | config load (`--list`, only with no run in flight) | plan 03 |
| Targeted runs of every changed project, red-first where a test is new | SC-2, SC-5 | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` | plans 03-06 |
| One complete full run in the baseline's posture, titles diffed | SC-3 | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/250-final --no-db-reset --no-watch --vite-debug` | plan 06 |

Sampling: every code commit is followed by its plan's unit check; every plan ends on a green targeted run of each project it touches; the phase ends on the full run. A void run (exit 8) is re-run and not counted. A red or did-not-run test blocks.
