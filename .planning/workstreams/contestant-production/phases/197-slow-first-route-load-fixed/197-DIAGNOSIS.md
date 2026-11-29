# Phase 197: Diagnosis of the slow first route load

Evidence batch of plan 197-04. Every run below was made from `/home/user/vaa-wt/p197` on the 4-CPU cloud box (`E2E_SLOW_HOST=1`: 3 workers, 180 s per-test ceiling). Idle checks record PIDs and executable names only (`197-idle-check.sh`, `comm` only); no argument-bearing listing appears in this file (T-197-01, T-197-11).

**Lock form.** The plan writes every lock as `flock "$HOME/.openvaa-e2e.lock"`. That lock file was held by dockerd (inherited fd) when the phase began, so by the orchestrator's user-approved ruling every run here uses `flock -o "$HOME/.openvaa-e2e-v2.lock"`, and each locked shell first re-points the shared stack at this checkout (`(yarn db:stop ... || true) && openvaa-stack-up`). The commands are quoted exactly as run.

## Runs

### Task 1: checkpoint resolution and pin

- Resume signal (operator, in the orchestrating session, 2026-11-29 ~07:40Z), verbatim: **"Box idle, start 197-04"**. The orchestrator had checked before relaying it: no e2e-run.sh, Playwright or Vite process; the sibling phases 198, 199 and 200 paused with clean worktrees and no agents running; load average 0.34 on 4 CPUs.
- The box was rebooted shortly before this executor began (`uptime` at 08:22:00Z: up 3 min). Docker was not running, so no Supabase stack was up at the first check.
- Idle check at 2026-11-29T08:22:13Z (before any stack start):

```
$ cat /proc/loadavg
0.15 0.04 0.01 1/113 495
$ LC_ALL=C ps -Ao pcpu=,comm= | sort -rn | head -5
 2.4 claude
 0.2 process_api
 0.2 migration/3
 0.2 migration/2
 0.2 migration/1
$ bash .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-idle-check.sh
own-root: 103 claude
stack-processes: 0
NO-FOREIGN-PROCESS
```

EVIDENCE_HEAD=6da709bd04ba9b7fe31e35b8580bd1e5b0dff0d8

(recorded at 2026-11-29T08:22:13Z as `git rev-parse HEAD`; `git status --porcelain -- apps packages tests` printed nothing.)

- Calibration (stack up, no sibling active). The first locked `openvaa-stack-up` after the reboot failed (`HealthCheckTimeoutError: supabase_storage_openvaa-local container is not ready: unhealthy`, from `/tmp/openvaa-db-start.log`); the same locked command was made again and succeeded. Exact command and output of the successful one:

```
$ flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up; echo stackup-rc=$?; bash .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-idle-check.sh'
openvaa-stack-up: account-access OPTIONS 200
openvaa-stack-up: identity-callback OPTIONS 200
openvaa-stack-up: send-email OPTIONS 200
stackup-rc=0
own-root: 103 claude
stack: 14107 node
stack-processes: 1
NO-FOREIGN-PROCESS
```

- Gate listing at EVIDENCE_HEAD's code tree (`npx playwright test -c tests/playwright.config.ts tests --grep-invert @probe --list`): `Total: 750 tests in 140 files`.
