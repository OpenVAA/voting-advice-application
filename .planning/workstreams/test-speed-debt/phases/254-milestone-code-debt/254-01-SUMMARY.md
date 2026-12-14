---
phase: 254-milestone-code-debt
plan: 01
subsystem: e2e-timing
tags: [e2e, performance, diagnosis, host]
requires: []
provides:
  - "Verdict on the full-run slowdown (49.0 → ~61 min): host"
  - "A-B-A timings of contestant-journey, voter-journey and admin-access (872-test chain) on head and 6b3445e76"
  - "The per-test ratio to read the phase's final full run by, and the host check to repeat before it"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["A-B-A --project runs on one host in one session, judged on project busy time from e2e-timing.mjs"]
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/254-milestone-code-debt/254-01-SUMMARY.md
  modified: []
decisions:
  - "Slowdown verdict: host. The tree 252-final-2 ran (6b3445e76) is as slow today as the head, within 10 % on every comparison project; the same tree runs 1.09-1.19x slower per test today than it did in 252-final-2"
  - "admin-access kept in the comparison set although its --project chain is 872 tests: it is the set's one near-full-contention run"
requirements-completed: [SC-5]
metrics:
  duration: "~2h45m (16:19-19:05 UTC), almost all of it E2E wall time"
  completed: 2026-12-14
---

# Phase 254 Plan 01: Full-run slowdown diagnosis Summary

**Verdict: host.** The old tree (`6b3445e76`, which `252-final-2` ran in 49.0 min) and the head (code tree equal to `bf51269ff`, which `253-final` ran in 60.4 min) run within 10 % of each other on every comparison project today, A-B-A on one host in one session; and today the old tree itself runs 1.09-1.19x slower per test than it did in `252-final-2`. No code change.

## Host snapshot (Task 1, no E2E run going)

Taken 2026-12-14T16:19Z.

| Item | Value |
|------|-------|
| `nproc` | 4 |
| `lscpu` | Intel Xeon Processor @ 2.30GHz, KVM, 4 cores, 1 thread per core (no MHz line exposed) |
| `/proc/loadavg` | 0.23 0.28 0.40 |
| `/proc/stat` over 60 s | user 1.99 %, sys 1.05 %, idle 96.62 %, iowait 0.02 %, steal 0.19 % |
| steal since boot | 90658 of about 11.27 M jiffies, 0.8 % |
| `free -m` | 16087 total, 2446 used, 13640 available, no swap |
| containers | 13, all `supabase_*_openvaa-local`, up about an hour (since `253-final`'s closing restore) |
| `docker stats` | busiest kong 6.8 %, studio 5.5 %, storage 2.3 %; the rest under 1 % |
| `ps` top | the `ps` sampler itself, then beam.smp 2.3 %, dockerd 1.5 %; nothing else above 1 % |

No process or container is absent from `252-final-2`'s `host_start_top_cpu`: no second stack, no leftover dev server, no Playwright, no busy Erlang process (beam.smp 2.3 % idle, against 10.6 % at `252-final-2`'s start, which was taken right after a stack start). Steal and iowait are negligible, so the host's slowness is not visible as stolen time from inside the guest.

### Boots and full runs (from each run's `env-posture.txt`, boot time = start minus uptime)

| Boot (UTC) | Full runs in it | Playwright duration |
|------------|-----------------|---------------------|
| 2026-12-13 ~12:19 | 250-rebased-ref, 251-final | 49.9, 48.2 min |
| 2026-12-13 ~23:30 | 252-final-2 | 49.0 min |
| 2026-12-14 ~08:24 (the container restart STATE.md records for phase 252) | 253-rebased-ref, 253-final, and every run of this plan | 60.7, 60.4 min |

Both slow full runs fall in the boot that followed the container restart; every earlier boot ran about 49 min.

## Comparison set

`contestant-journey`, `voter-journey`, `admin-access`, each run as `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-01-<A1|B|A2>-<project> --no-db-reset --no-watch --vite-debug --project <project>`, one at a time.

`admin-access` is not a modest chain: it hangs off `data-setup-admin-auth` → `voter-prefs-tracking` → `data-setup-perm-analytics-tracking` → the perm serial chain's tail, so its `--project` run runs 872 of the suite's 1034 tests in about 47 min. It was kept: it is the set's one run under near-full-run contention (mean load1 8.36-8.54 and psi_cpu_some 44.0-44.9, against 8.51 / 44.4 in `252-final-2` and 9.21 / 48.7 in `253-final`), and it carries `contestant-journey` and `voter-journey` as contended members, so the set measures both the solo and the contended case.

## Runs

All nine green under D-16a (wrapper-exit 0; failed, flaky, skipped, didNotRun 0); none void. Order: A1 on head `6dad5a4d5`, then B on a detached `6b3445e76` (yarn install, yarn build, openvaa-stack-up), then A2 back on the branch at the recorded SHA `6896a4cbf`. The old wrapper accepted the stack without complaint.

| Run | Tests | Playwright wall (s) | Wrapper wall (s) | Total busy (s) | mean load1 / psi_cpu_some |
|-----|-------|---------------------|------------------|----------------|----------------------------|
| A1-contestant-journey | 7 | 110.3 | 157 | 106.8 | 2.60 / 20.2 |
| B-contestant-journey | 7 | 111.8 | 156 | 108.6 | 3.09 / 20.8 |
| A2-contestant-journey | 7 | 105.8 | 151 | 102.5 | 4.02 / 19.7 |
| A1-voter-journey | 5 | 138.4 | 179 | 136.8 | 2.62 / 15.2 |
| B-voter-journey | 5 | 139.6 | 179 | 138.1 | 4.25 / 15.3 |
| A2-voter-journey | 5 | 136.1 | 176 | 134.6 | 2.99 / 14.3 |
| A1-admin-access | 872 | 2871.0 | 2915 | 5137.4 | 8.36 / 44.9 |
| B-admin-access | 872 | 2713.6 | 2759 | 4822.2 | 8.54 / 44.2 |
| A2-admin-access | 872 | 2792.5 | 2835 | 4901.7 | 8.46 / 44.0 |

### Verdict table (busy seconds of the project itself)

| Project | A1 | A2 | A1/A2 spread | A mean | B | B / A mean | Call |
|---------|----|----|--------------|--------|---|------------|------|
| contestant-journey | 103.56 | 98.72 | 4.8 % | 101.14 | 105.60 | 1.044 | same |
| voter-journey | 133.22 | 131.48 | 1.3 % | 132.35 | 135.22 | 1.022 | same |
| admin-access | 65.90 | 66.64 | 1.1 % | 66.27 | 62.07 | 0.937 | same |

No project is noisy (all spreads under 10 %), all three are "same": **Verdict: host.**

### Setup projects of the chains (reported separately, busy s, A1 / B / A2)

- `data-setup-base`: cj run 2.18 / 1.96 / 2.60; vj run 2.36 / 1.92 / 2.32; aa run 2.19 / 2.38 / 2.35
- `data-setup-contestant-journey`: 0.06 / 0.06 / 0.07 (solo); 0.16 / 0.11 / 0.13 (in the aa run)
- `data-setup-perm-analytics-tracking`: 0.30 / 0.33 / 0.35
- `data-setup-admin-auth`: 2.98 / 2.10 / 2.46
- Contended members of the aa run: `voter-prefs-tracking` 152.1 / 135.8 / 143.0 (B / A mean 0.921), `contestant-journey` 203.3 / 184.1 / 196.9 (0.920), `voter-journey` 207.1 / 190.3 / 192.6 (0.952); whole run wall B / A mean 0.958, busy 0.961.

The contended members run 5-8 % faster on B, all inside the 10 % band and inside the run's own A1-A2 spread on two of them (6.1 % and 7.3 %). It is recorded, not called: at most a few per cent, and nowhere near the 1.22-1.25x the full run grew by.

### Context ratios (never decide the verdict)

Median per-test duration ratio by run phase (0-150 s / 150-300 s / 300 s+) from `e2e-timing.mjs --reference`:

| Run | vs 252-final-2 | vs 253-final |
|-----|----------------|--------------|
| A1-admin-access (head) | 1.18 / 1.26 / 1.15 | 0.96 / 1.03 / 0.95 |
| B-admin-access (old tree, the one 252-final-2 ran) | **1.19 / 1.18 / 1.09** | 0.96 / 0.93 / 0.91 |
| A2-admin-access (head) | 1.11 / 1.08 / 1.14 | 0.89 / 0.86 / 0.95 |

The B row is the decisive context: the very tree `252-final-2` ran is 9-19 % slower per test today, at the same host load (load1 8.54 / psi 44.2 against 8.51 / 44.4). The stretch covers every run phase, which `e2e-timing.mjs` reads as the host's. The solo journeys (103 s, 133 s) are far below both full runs' (157-217 s, 166-211 s) because a targeted run meets little contention.

Per-project counts of every run match `253-final`'s `byProject` (118, 5 and 3 projects, deltas 0); the plan changes no code, so the running D-16 expectation stays `253-final`'s.

## Task 3: host evidence and what the phase's full run is read by

- No code change; no guarding test (the verdict is not the tree's).
- **Ratio to read the phase's final full run by:** on this host the per-test median runs about 1.1-1.25x `252-final-2`'s, so a full run near 1.2 x 49.0 ≈ 59-61 min is the host's speed, not a regression. Plan 13 reports durations; they are not criteria.
- **Host check for the next full run:** repeat Task 1's snapshot (`/proc/stat` steal and iowait over 60 s, `docker ps`, `ps` top, uptime for the boot), and compare the run's per-test medians with `tests/e2e-runs/254-01-B-admin-access` and `254-01-A2-admin-access` (`node tests/scripts/e2e-timing.mjs <dir> --reference tests/e2e-runs/254-01-A2-admin-access`). A ratio near 1.0 against these and about 1.2 against `252-final-2` means the host is unchanged; a fresh boot that brings `252-final-2`'s speed back confirms the verdict.

## Deviations from Plan

- **admin-access's chain is 872 tests, not a modest wall time.** The research notes proposed it as a modest project; its `--project` run pulls the perm serial chain. Kept (reason above) rather than substituted; each admin-access run took 45-48 min.

Otherwise the plan executed as written.

## Commits

- `6896a4cbf` docs(254-01): host snapshot and the A1 runs of the slowdown A/B
- the plan-close commit with this SUMMARY, STATE.md and ROADMAP.md

## Self-Check: PASSED

- Run directories `tests/e2e-runs/254-01-{A1,B,A2}-{contestant-journey,voter-journey,admin-access}` exist, each with `wrapper-exit` 0, `summary.json` and `timing.json` (git-ignored, kept on disk).
- Commit `6896a4cbf` exists on `feat/test-speed-and-debt`; the branch is at its recorded SHA and the tree outside `.planning` is clean.
