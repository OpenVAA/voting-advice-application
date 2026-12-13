---
phase: 197-slow-first-route-load-fixed
plan: 01
subsystem: e2e-harness
tags: [e2e, harness, instrumentation, psi, vite-debug]
requires: []
provides:
  - host-state.log in every wrapper run directory (key=value line contract below)
  - e2e-run.sh --vite-debug, --grep <pattern>, --workers <n>
affects: [197-02, 197-04, 197-06, 197-07]
tech-stack:
  added: []
  patterns: [verdict-neutral background sampler beside the heartbeat]
key-files:
  created: []
  modified: [tests/scripts/e2e-run.sh]
decisions:
  - "host-state.log samples every 5 s (HOST_STATE_INTERVAL_S) from before DB prep to after the stack restore; the sampler decides nothing"
  - "--vite-debug is opt-in (not always on); DEBUG reaches only the dev-server subshell"
  - "--workers rejects anything but a positive whole number (0 and leading zeros included) with exit 2"
metrics:
  duration: ~45 min wall (most of it waiting for the shared E2E lock)
  completed: 2026-11-28
requirements: [PERF-05]
---

# Phase 197 Plan 01: E2E wrapper instrumentation Summary

The E2E wrapper now runs an in-run host sampler that writes `host-state.log`: load, MemAvailable, used swap, Linux PSI avg10 and the top-10 CPU executables, every 5 s from before database preparation to the end of teardown. It also has an opt-in `--vite-debug` flag (Vite request and optimizer timings in devserver.log), and `--grep` / `--workers` pass straight through to Playwright.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | In-run host sampler (host-state.log with PSI) and its self-test cases | 26ae37cd0 |
| 2 | --vite-debug, --grep and --workers pass-throughs; targeted proof run | 387f6d829 |

## What was built

- `host_state_line`, `host_state_stop` and `host_state_sampler` (after `host_sleep_log_in_gap`). The sampler is shaped like the heartbeat: a `while kill -0 owner` loop, a backgrounded sleep plus `wait`, and a TERM trap that kills its sleeper, writes one last line and exits 0. It never signals the owner and never writes the void marker. The top field comes from `ps -Ao pcpu=,pid=,comm=` only (`grep -v '^\s*#' | grep -c cmdline` = 0).
- Start: step 3, right after `HEARTBEAT_PID`. The log is truncated, the sampler started, and `host_state_pid=` appended to env-posture.txt. Stop: in `cleanup()`, after the restore and the heartbeat summary and void handling, immediately before the sleep-assertion release.
- New env-posture fields: `host_state_interval_s`, `host_state_log`, `vite_debug`, `grep`, `workers_override` and `host_state_pid`. Header step 3 and step 9 mention the sampler, and the header usage documents the three flags.
- The `--self-test` exclusivity check also refuses `--vite-debug`, `--grep` and `--workers`.
- Self-test, now 12 cases: case 6 checks contract-shaped lines at a 1 s interval, that the sampler is gone after TERM and wait, and that a second sampler ends within 2 intervals of its owner's death. Case 7 runs the SIGSTOP void leg with a mini-owner that tears down as the wrapper does: it exits 8 with the marker written, and neither sampler nor heartbeat is left behind. `st_cleanup` also removes `host-state.log` and `pids` by name.

### host-state.log line contract (as implemented)

```
ms=1795889889795 load1=2.46 load5=0.91 load15=0.61 mem_avail_kb=13467068 swap_used_kb=0 psi_cpu_some_avg10=17.85 psi_cpu_full_avg10=0.00 psi_mem_some_avg10=0.00 psi_mem_full_avg10=0.00 psi_io_some_avg10=1.16 psi_io_full_avg10=0.92 top=100:npm_exec_playwr,60.0:MainThread,60.0:MainThread,56.3:edge-runtime,33.0:beam.smp,24.4:next-server_(v1,20.9:MainThread,16.2:node,14.1:beam.smp,6.2:python3
```
(The first line of the proof run. `comm` is the kernel's 15-character name, so `npm_exec_playwr` is truncated by the kernel; spaces in it become `_`.)

### Real Vite debug line formats (proof run devserver.log, paths only)

```
2026-11-28T18:18:44.129Z vite:time 8207.27ms /
2026-11-28T18:18:44.197Z vite:time 54.33ms src/routes/+layout.svelte
2026-11-28T18:18:32.148Z vite:deps scanning for dependencies...
2026-11-28T18:18:32.199Z vite:deps static imports crawl ended
2026-11-28T18:18:32.014Z vite:deps (client) removing old cache dir /home/user/vaa-wt/p197/apps/frontend/node_modules/.vite/deps
```
Shape: `<ISO-8601 UTC with ms>Z vite:time <float>ms <path>` and `<ISO>Z vite:deps <free text>`. There are no ANSI codes (checked with `cat -A`), because stdout is not a TTY. The first cold `/` took 8207 ms.

## Verification

- `bash -n tests/scripts/e2e-run.sh`: 0. `tests/scripts/e2e-run.sh --self-test`: exit 0, 12 cases passed, including the two sampler cases ("the host sampler at a 1 s interval, stopped by SIGTERM", "the host sampler whose owner dies", "the void path with a host sampler alongside ..."). No scratch directory is left behind.
- Exit 2 for `--self-test --vite-debug`, `--self-test --grep x`, `--self-test --workers 3`, `--run-dir /tmp/x --workers abc`, `--run-dir /tmp/x --workers 0` and `--run-dir /tmp/x --grep`. `/tmp/x` is not created.
- `export DEBUG='vite:time,vite:deps'` appears once, inside the dev-server subshell. `grep -v '^\s*#' | grep -c 'yarn dev$'` = 0.
- shellcheck is not installed on this host, so the shellcheck comparison was not run.

### Proof run (targeted, not evidence)

Exact command, as run:
```
cd /home/user/vaa-wt/p197 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-01-proof --no-db-reset --no-watch --vite-debug --project auth-service-contract'
```
Run dir `tests/e2e-runs/197-01-proof`:
- wrapper-exit 0, exit 0, 2 passed (auth-service-contract), no void marker, restore: ok. HEAD 387f6d829, dirty_files=0.
- env-posture: `vite_debug=true`, `grep=none`, `workers_override=none`, `host_state_interval_s=5`.
- host-state.log: 16 lines, all matching `^ms=[0-9]+ load1=`. The first sample (1795889889795) is earlier than the first heartbeat line (1795889891750) plus 5 s. The last sample (1795889961243) is within 1 s of `ended` (2026-11-28T18:19:21Z = 1795889961), so the samples cover teardown.
- devserver.log: 3 `vite:time` lines, 16 `vite:deps` lines, and 0 matches for `service_role|sb_secret|eyJhbGci`.
- `ps -p 4088` (recorded `host_state_pid`) exits 1: the sampler is gone.

Test-count delta against the last full run: 0 (no spec added or changed). Title pins: none.

## Deviations from Plan

1. **[Rule 3 - Blocking] Lock path substituted (orchestrator ruling, user-approved).** `$HOME/.openvaa-e2e.lock` is permanently held by dockerd, which inherited its fd. My first two queued attempts under it never started: the first was killed by the orchestrator, the second by me. Neither created a run dir. Following the orchestrator's ruling, the proof run used `flock -o "$HOME/.openvaa-e2e-v2.lock"`. The orchestrator's wrapper form (re-pointing the stack with `yarn db:stop` + `openvaa-stack-up` inside the locked shell) replaces the plan's bare `openvaa-stack-up && ...` command.
2. **[Rule 2] `--workers 0` and leading-zero values are rejected** as not positive, alongside non-numeric values.
3. **[Rule 1] Self-test case numbering.** The two new cases are numbered 6 and 7, so the existing key-server cases became 8-11 (comment labels only).

## Known Stubs

None.

## Threat Flags

None. T-197-01: comm only, no cmdline/args. T-197-02: DEBUG is scoped to the subshell, there is no root `yarn dev`, the key grep of the proof run = 0 and `tests/e2e-runs/` is git-ignored. T-197-03: the sampler has no USR1 and no void call, and the self-test shows no orphan.

## Orchestrator record

- REQUIREMENTS: PERF-05 is NOT complete with this plan (instrumentation only). Do not tick it.
- STATE: plan 197-01 complete (2 tasks, 1 file). Decisions to add: "e2e-run.sh writes host-state.log (5 s, PSI, verdict-neutral) on every run"; "--vite-debug / --grep / --workers exist on e2e-run.sh"; "E2E lock is `flock -o $HOME/.openvaa-e2e-v2.lock` (old lock held by dockerd)".
- ROADMAP: phase 197 plan progress 1/7.

## Self-Check: PASSED

- tests/scripts/e2e-run.sh: FOUND. Commits 26ae37cd0 and 387f6d829: FOUND (git log). Proof run dir tests/e2e-runs/197-01-proof: FOUND (git-ignored).
