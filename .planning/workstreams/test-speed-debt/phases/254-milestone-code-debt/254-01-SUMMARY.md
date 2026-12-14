---
phase: 254-milestone-code-debt
plan: 01
status: in-progress
---

# Phase 254 Plan 01: Full-run slowdown diagnosis (in progress)

Task 1 is recorded below. Task 2 (B on `6b3445e76`, A2 on the head) and the verdict follow.

## Host snapshot (Task 1, no E2E run going)

Taken 2026-12-14T16:19Z, uptime 7:55 (the same boot as `253-final`, which started at uptime 5:52; `252-final-2` ran in the boot before, at uptime 5:23, before the container restart).

| Item | Value |
|------|-------|
| `nproc` | 4 |
| `lscpu` | Intel Xeon Processor @ 2.30GHz, KVM, 4 cores, 1 thread per core |
| `/proc/loadavg` | 0.23 0.28 0.40 |
| `/proc/stat` over 60 s | user 1.99 %, sys 1.05 %, idle 96.62 %, iowait 0.02 %, steal 0.19 % |
| steal since boot | 90658 of about 11.27 M jiffies, 0.8 % |
| `free -m` | 16087 total, 2446 used, 13640 available, no swap |
| containers | 13, all `supabase_*_openvaa-local`, up about an hour (the stack was restarted after `253-final`) |
| `docker stats` | busiest kong 6.8 %, studio 5.5 %, storage 2.3 %; the rest under 1 % |
| `ps` top | the `ps` sampler itself, then beam.smp 2.3 %, dockerd 1.5 %; nothing else above 1 % |

No process or container is absent from `252-final-2`'s `host_start_top_cpu`: no second stack, no leftover dev server, no Playwright, no busy Erlang process (beam.smp 2.3 % idle against 10.6 % at `252-final-2`'s start, which was taken right after a stack start).

## Comparison set

`contestant-journey`, `admin-access`, `voter-journey`, each run as `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/254-01-<X>-<project> --no-db-reset --no-watch --vite-debug --project <project>`.

`admin-access` is not a modest chain: it hangs off `data-setup-admin-auth` → `voter-prefs-tracking` → `data-setup-perm-analytics-tracking` → the perm serial chain's tail, so its `--project` run runs 872 of the suite's 1034 tests in 48 min. It was kept: it is the one run of the set under near-full-run contention (mean load1 8.36 and psi_cpu_some 44.9 against 8.51 / 44.4 in `252-final-2`), and it carries `contestant-journey` and `voter-journey` as contended members, so the set measures both the solo and the contended case.

## A1 (head `6dad5a4d5`, code tree equal to `bf51269ff`)

All three green under D-16a (wrapper-exit 0; failed, flaky, skipped and didNotRun 0).

| Run | Tests | Playwright wall | Wrapper wall | mean load1 / psi_cpu_some |
|-----|-------|-----------------|--------------|----------------------------|
| A1-contestant-journey | 7 | 110.3 s | 157 s | 2.60 / 20.2 |
| A1-admin-access | 872 | 2871.0 s (48.0 min) | 2915 s | 8.36 / 44.9 |
| A1-voter-journey | 5 | 138.4 s | 179 s | 2.62 / 15.2 |

Busy seconds of the project and its chain:

| Project | A1 solo run | A1 inside the admin-access run | 252-final-2 (context) | 253-final (context) |
|---------|-------------|--------------------------------|-----------------------|---------------------|
| contestant-journey | 103.6 | 203.3 | 157.3 | 217.3 |
| data-setup-base (cj run) | 2.18 | 2.19 | 2.11 | 2.26 |
| data-setup-contestant-journey | 0.06 | 0.16 | 0.07 | 0.16 |
| admin-access | — | 65.9 | 104.5 | 145.2 |
| voter-prefs-tracking | — | 152.1 | 123.5 | 145.8 |
| data-setup-admin-auth | — | 2.98 | 2.21 | 3.00 |
| voter-journey | 133.2 | 207.1 | 165.5 | 211.4 |
| data-setup-base (vj run) | 2.36 | — | 2.11 | 2.26 |

Context only (the targeted runs meet less contention than a full run, so these never decide the verdict): the A1-admin-access run's median per-test ratio by run phase is 0.96 / 1.03 / 0.95 against `253-final` and 1.18 / 1.26 / 1.15 against `252-final-2` (0-150 s / 150-300 s / 300 s+), at the same host load as `252-final-2`.
