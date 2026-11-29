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

### Task 2: evidence batch

All eight runs were made by one runner script, serially. Before each run it waited for a 1-minute load below 1.0 with the stack up, then ran the idle check, the code-tree pin (`git diff --quiet "$EVIDENCE_HEAD" HEAD -- . ':!.planning'`) and the tree-state check (`git status --porcelain -- apps packages tests`). After each run it compared the run's `head` file with EVIDENCE_HEAD the same way. It ran both verdict scripts, the cold-burst extraction (burst runs) and `node tests/scripts/e2e-timing.mjs <dir> [--reference tests/e2e-runs/197-baseline]`. The overhead pair ran before the baseline existed and was re-analysed against it afterwards. The locked shell also echoes `git status --porcelain -- apps packages tests` and HEAD as its first step (`in-lock porcelain=[] head=6acf1eed8` in every run).

During the two full runs the idle check was repeated about every 10 minutes: every check printed `NO-FOREIGN-PROCESS`. The box stayed free of sibling work throughout. No run was void, so none was remade.

Pre-run state of every run: idle check `own-root: 103 claude`, one `stack: <pid> node` line, `stack-processes: 1`, `NO-FOREIGN-PROCESS`; `pin-pre: 0`; `porcelain-pre: []`; `pin-post: 0`, each run's `head` = 6acf1eed88643746e60a8cb63ec5c3aaa2628fef. Per run:

| Run dir | Idle check (load1 / stack line) | wrapper-exit | void | executed / failed / didNotRun | started → ended (UTC) |
| --- | --- | --- | --- | --- | --- |
| tests/e2e-runs/197-04-overhead-off | 0.95 / `stack: 14107 node` | 0 | no | 4 / 0 / 0 | 08:27:51 → 08:30:24 |
| tests/e2e-runs/197-04-overhead-on | 0.99 / `stack: 32160 node` | 0 | no | 4 / 0 / 0 | 08:32:34 → 08:34:50 |
| tests/e2e-runs/197-baseline | 0.96 / `stack: 16877 node` | 0 | no | 750 / 0 / 0 (gate listing 750) | 08:37:22 → 09:21:01 |
| tests/e2e-runs/197-04-burst-k3-1 | 0.95 / `stack: 15381 node` | 0 | no | 1 / 0 / 0 | 09:22:50 → 09:24:06 |
| tests/e2e-runs/197-04-burst-k3-2 | 0.95 / `stack: 30257 node` | 0 | no | 1 / 0 / 0 | 09:26:14 → 09:27:28 |
| tests/e2e-runs/197-04-burst-k5-1 | 0.97 / `stack: 13058 node` | 0 | no | 1 / 0 / 0 | 09:29:27 → 09:30:42 |
| tests/e2e-runs/197-04-burst-k5-2 | 0.94 / `stack: 28118 node` | 0 | no | 1 / 0 / 0 | 09:33:13 → 09:34:29 |
| tests/e2e-runs/197-04-w6-1 | 0.94 / `stack: 11559 node` | 0 | no | 750 / 0 / 0 (gate listing 750) | 09:36:28 → 10:18:16 |

Both verdict scripts agreed on every run (`e2e-evidence.mjs` exit 0, `e2e-spec-verdict.mjs` `VERDICT OK`).

Exact command lines, as run (each prefixed in the runner by the pre-checks above):

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-overhead-off --no-db-reset --no-watch --project voter-journey'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-overhead-on --no-db-reset --no-watch --vite-debug --project voter-journey'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-baseline --no-db-reset --no-watch --vite-debug'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && COLD_BURST_CONTEXTS=3 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-burst-k3-1 --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && COLD_BURST_CONTEXTS=3 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-burst-k3-2 --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && COLD_BURST_CONTEXTS=5 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-burst-k5-1 --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && COLD_BURST_CONTEXTS=5 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-burst-k5-2 --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-04-w6-1 --no-db-reset --no-watch --vite-debug --workers 6'
```

#### timing.json figures

Ratios are medians of per-test duration over the same test in 197-baseline (n tests per phase in brackets). Heartbeat is p95 lateness in ms. Host figures are from host-state.log (5 s samples): load1 and PSI `cpu some` avg10, p50 / max. The reload/rerun counts are the same in every run: depsChanged 0, newDepsOptimized 0, reloading 0, forcedReoptimization 1. coldReopens.count is 0 in every run, and no run has a failed window.

| Run | viteTimeLines | crawlEndedOffsetMs | ratio 0-150 s | ratio 300 s+ | heartbeat p95 0-150 / 150-300 / 300+ | load1 p50 / max | PSI cpu some p50 / max |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 197-04-overhead-off | 0 (no --vite-debug) | n/a | 1.43 (4) | n/a | 21 / - / - | 2.6 / 3.2 | 12.2 / 30.1 |
| 197-04-overhead-on | 5705 | 61 | 0.80 (4) | n/a | 18 / - / - | 1.79 / 3.54 | 13.3 / 25.6 |
| 197-baseline | 576654 | 89 | reference | reference | 121 / 155 / 52 | 5.52 / 15.2 | 26.8 / 77.1 |
| 197-04-burst-k3-1 | 4749 | 74 | n/a (probe not in baseline) | n/a | 63 / - / - | 3.01 / 3.89 | 18.0 / 43.0 |
| 197-04-burst-k3-2 | 4685 | 59 | n/a | n/a | 86 / - / - | 3.0 / 4.01 | 16.0 / 46.8 |
| 197-04-burst-k5-1 | 5113 | 69 | n/a | n/a | 102 / - / - | 3.38 / 4.63 | 15.7 / 43.1 |
| 197-04-burst-k5-2 | 5242 | 58 | n/a | n/a | 24 / - / - | 3.24 / 4.23 | 14.0 / 41.1 |
| 197-04-w6-1 | 568731 | 57 | 1.75 (54) | 1.01 (662); 150-300 s 1.87 (34) | 212 / 234 / 65 | 5.05 / 28.99 | 26.9 / 94.2 |

PSI `memory some` was 0 throughout every run. PSI `io some` peaked at 22.3 only in 197-04-overhead-off, the first run after the reboot (a cold page cache), and stayed at 11 or below everywhere else.

#### Overhead pair (Pitfall 4)

- voter-journey summed test duration: off 79 283 ms, on 76 284 ms. Ratio on/off = **0.96**: the debug logging costs nothing measurable at this size. The difference is in the noise, and the off run was the first run after the reboot.
- devserver.log size: off 24 852 bytes, on 524 026 bytes (21x). In a full run with `--vite-debug` it reaches 51 012 818 bytes (197-baseline).

#### Baseline (197-baseline)

- Green: 750 of 750, the same as the gate listing at EVIDENCE_HEAD's code tree, didNotRun 0, wrapper-exit 0. It is the reference for every ratio in the phase.
- host-state.log: 515 lines over 2619 s of run time (`started` to `ended`), 524 expected at 5 s, within ± 20 %.
- Slowest first requests (timing.json, path only, UUIDs elided): `/` 5470 ms at +7.8 s (the preflight's first load); `/contestant/candidate/<uuid>/profile` 3254 ms at +303 s; `/admin/argument-condensation` 1802 ms; `/contestant/login/email` 1523 ms at +17 s; `/questions/<uuid>` 1455 ms at +23 s; `/contestant` 1096 ms at +20 s. Slowest client node: `nodes/49.js` 358 ms.
- Later loads of the same document are fast. `/contestant/login/email`: first five loads 1523, 1636, 861, 1028 and 85 ms (n = 189). `/`: 5470, 508, 113, 109 and 226 ms.

#### Burst runs (plan 03's per-leg rule)

**197-04-burst-k3-1** (K = 3, started 2026-11-29T09:23:16.162Z)

| Route | Leg | Wave | First readyMs (firstResponse) | Second readyMs | budgetMs | overBudget |
| --- | --- | --- | --- | --- | --- | --- |
| contestant-sign-in | ready | 1 | 1757 (1330) | 1147 | 10000 | false |
| sign-in-then-home | form | 1 | 1696 (1329) | 1234 | 10000 | false |
| sign-in-then-home | redirect | 1 | 1961 | 1259 | 30000 | false |
| sign-in-then-home | home-ready | 1 | 1774 | 2404 | 10000 | false |
| voter-front | ready | 1 | 232 (101) | 1100 | 10000 | false |
| voter-intro | ready | 2 | 239 (121) | 395 | 10000 | false |
| admin-login | ready | 2 | 469 (259) | 476 | 10000 | false |

Per-leg verdict: green

**197-04-burst-k3-2** (K = 3, started 2026-11-29T09:26:38.967Z)

| Route | Leg | Wave | First readyMs (firstResponse) | Second readyMs | budgetMs | overBudget |
| --- | --- | --- | --- | --- | --- | --- |
| contestant-sign-in | ready | 1 | 2247 (1810) | 622 | 10000 | false |
| sign-in-then-home | form | 1 | 2203 (1824) | 642 | 10000 | false |
| sign-in-then-home | redirect | 1 | 2096 | 1991 | 30000 | false |
| sign-in-then-home | home-ready | 1 | 1208 | 2961 | 10000 | false |
| voter-front | ready | 1 | 277 (117) | 600 | 10000 | false |
| voter-intro | ready | 2 | 219 (118) | 226 | 10000 | false |
| admin-login | ready | 2 | 530 (337) | 340 | 10000 | false |

Per-leg verdict: green

**197-04-burst-k5-1** (K = 5, started 2026-11-29T09:29:51.489Z)

| Route | Leg | Wave | First readyMs (firstResponse) | Second readyMs | budgetMs | overBudget |
| --- | --- | --- | --- | --- | --- | --- |
| contestant-sign-in | ready | 1 | 2093 (1848) | 353 | 10000 | false |
| sign-in-then-home | form | 1 | 2107 (1861) | 539 | 10000 | false |
| sign-in-then-home | redirect | 1 | 3788 | 1759 | 30000 | false |
| sign-in-then-home | home-ready | 1 | 1122 | 4200 | 10000 | false |
| voter-front | ready | 1 | 277 (137) | 617 | 10000 | false |
| voter-intro | ready | 1 | 500 (228) | 660 | 10000 | false |
| admin-login | ready | 1 | 1707 (1525) | 633 | 10000 | false |

Per-leg verdict: green

**197-04-burst-k5-2** (K = 5, started 2026-11-29T09:33:38.339Z)

| Route | Leg | Wave | First readyMs (firstResponse) | Second readyMs | budgetMs | overBudget |
| --- | --- | --- | --- | --- | --- | --- |
| contestant-sign-in | ready | 1 | 2852 (2381) | 322 | 10000 | false |
| sign-in-then-home | form | 1 | 2754 (2379) | 947 | 10000 | false |
| sign-in-then-home | redirect | 1 | 2811 | 2190 | 30000 | false |
| sign-in-then-home | home-ready | 1 | 1167 | 2254 | 10000 | false |
| voter-front | ready | 1 | 396 (206) | 615 | 10000 | false |
| voter-intro | ready | 1 | 392 (233) | 608 | 10000 | false |
| admin-login | ready | 1 | 2706 (2121) | 289 | 10000 | false |

Per-leg verdict: green

Slowest first requests in the burst runs: `/` 4.5 to 5.3 s (the preflight's load, before the probe starts); `/contestant/login/email` 1.3 to 2.2 s; `/admin/login` 0.2 to 2.0 s; `/contestant/candidate/<uuid>` 0.9 to 1.4 s.

#### 6-worker stressor (197-04-w6-1)

- env-posture: `workers_override=6`, `observed_workers=6` (197-baseline: 3). Green, 750 of 750, didNotRun 0, coldReopens 0.
- The load reached what PR #909 measured: load1 max 28.99, PSI `cpu some` max 94.2. Even so, no 10 s readiness wait ran out.
- First loads stretched far more than later ones (vite:time, `devserver.log`):

| Document | 197-baseline first loads (ms) | 197-04-w6-1 first loads (ms) | w6 / baseline, first load |
| --- | --- | --- | --- |
| `/contestant/login/email` | 1523, 1636, then 861, 1028, 85 | **7168, 6780**, then 933, 850, 317 | 4.7 |
| `/contestant` | 1096, 2909, then 244, 433, 455 | 4203, **9075**, then 540, 2033, 1399 | 3.8 / 3.1 |
| `/questions/<uuid>` | 1455 | **7412** | 5.1 |
| `/contestant/candidate/<uuid>` | 1087 | 4463 | 4.1 |
| `/` (preflight) | 5470 | 4687 | 0.86 |

- The two first `/contestant/login/email` loads (finished at 09:37:01.84Z) and the two first `/contestant` loads (finished at 09:37:07.60Z and 09:37:12.61Z) belong to the two `auth-setup` tests. Those tests took 20.75 s and 19.67 s in w6, against 7.46 s and 7.47 s in 197-baseline. Request starts are derived from the end time minus the duration.
  - The `/contestant` load of 9075 ms ran inside the `SIGN_IN_REDIRECT_TIMEOUT` (30 s) wait in `registerAndStoreSession.ts:67`. Under the wait's former 10 s budget it would have had 0.93 s to spare.
  - The 7.2 s login-form load ran inside `signInFromCold`'s 10 s form wait, with 2.8 s to spare and no reopen.
  - Host samples in that window (09:36:54 to 09:37:10): load1 3.9 to 6.6 (lagging), PSI `cpu some` 15 to 61, and top-CPU executables `MainThread` at 73 to 92 % plus `chrome-headless`. Names only; the samples do not say which process `MainThread` belongs to.
- The stretch is confined to the start of the run: ratio 1.75 for 0-150 s and 1.87 for 150-300 s, against 1.01 for the remaining 662 tests. That is the shape of a cold start, not of a host slow from start to end.

#### RESEARCH open question 4 and assumption A1 (measured)

- "Forced re-optimization of dependencies" prints once in every run, `--vite-debug` or not (197-baseline devserver.log line 7: `8:37:34 AM [vite] (client) Forced re-optimization of dependencies`). The cause is that `yarn dev:clean` deletes `apps/frontend/node_modules/.vite`, and with it vite-plugin-svelte's Svelte metadata. Its `buildStart` then finds the metadata changed and sets `viteConfig.optimizeDeps.force = true` (`node_modules/@sveltejs/vite-plugin-svelte/src/plugins/setup-optimizer.js:61-66`). Vite logs exactly that line when `force` is set (`node_modules/vite/dist/node/chunks/node.js:28247`). It is the expected cold optimize of a wiped cache, not a mid-run re-optimization. The vite:deps lines around it (197-baseline, paths only):
  - `08:37:34.124Z vite:deps (client) removing old cache dir apps/frontend/node_modules/.vite/deps`
  - `08:37:34.154Z vite:deps scanning for dependencies...`
  - `08:37:34.213Z vite:deps static imports crawl ended`
  - `08:37:34.748Z vite:deps Dependencies bundled in 613.79ms`
  - `08:37:34.819Z vite:deps Scan completed in 665.17ms:`
  - `08:37:34.978Z vite:deps using post-scan optimizer result, the scanner found every used dependency`
  - `08:37:34.979Z vite:deps dependencies optimized`

  All of this ran before the first page request (first vite:time line 08:37:41.966Z).
- A1 is confirmed. `apps/frontend/node_modules/.vite/deps/_metadata.json` survived 197-baseline (8464 bytes, written at 08:37 and never rewritten; copied to the scratchpad before the next run's clean). It lists 34 optimized dependencies: `@openvaa/app-shared, @openvaa/core, @openvaa/data, @openvaa/filters, @openvaa/matching, @openvaa/supabase-types, @supabase/ssr, @supabase/supabase-js, clsx, devalue, esm-env, intl-messageformat, isomorphic-dompurify, qs, svelte` (plus 17 `svelte/*` entries and `svelte > clsx`), `tailwind-merge` and `zod`. `discovered` is empty, so the workspace `@openvaa/*` packages are pre-bundled deps and no dependency was discovered late. There is no root `node_modules/.vite/deps/_metadata.json`.
