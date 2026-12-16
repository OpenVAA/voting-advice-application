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

## Classification

No run in the batch was red, and none was void. There is no failed test, so no trace exists to open (`html/data` of 197-04-w6-1 holds no test trace; `trace: 'retain-on-failure'`). The table classifies what each provoked run showed against the five classes. The slowest first-round wait each run produced is its "nearest miss".

| Run | Failed tests | Nearest miss (wait / budget) | Signature evidence | Matched class | Rejected classes, with the reason |
| --- | --- | --- | --- | --- | --- |
| 197-baseline (3 workers) | none | `/contestant` first-load pair 1096 / 2909 ms inside the 30 s redirect wait; login form 1523 ms of 10 s | first loads 1.5 to 5.5 s, later loads of the same document 0.1 to 1 s; crawl end at +89 ms; reloads 0 | none (green) | all: no failure to classify |
| 197-04-burst-k3-1, -k3-2 | none | redirect 1961 / 2096 ms of 30 s; contestant-sign-in 1757 / 2247 ms of 10 s | first round 1.4 to 2.0x the second on the contestant sign-in screen; load1 max 4.0 | none (green) | all: no over-budget leg |
| 197-04-burst-k5-1, -k5-2 | none | redirect 3788 ms of 30 s; contestant-sign-in 2852 ms of 10 s; admin-login 2706 ms of 10 s | contestant-sign-in first/second 2852/322 ms (8.9x) and 2093/353 ms (5.9x); admin-login 2706/289 ms (9.4x); load1 max 4.6 | none (green); class-4 shape below threshold | 1: no route toggle in the probe; 3: load1 at most 4.6, PSI cpu some at most 43; 4b: reloads 0, no 504, no "Failed to fetch dynamically imported module" |
| 197-04-w6-1 (6 workers) | none | `/contestant` 9075 ms inside the 30 s redirect wait (`registerAndStoreSession.ts:67`); login form 7168 ms of 10 s (`signInFromCold`, no reopen); `/questions/<uuid>` first document 7412 ms | first loads 3.1 to 5.1x the baseline's while later loads of the same documents stay under about 2 s; ratio 1.75 / 1.87 in the first 300 s against 1.01 after; crawl end +57 ms; reloads 0 | none (green); class-4 shape (cold first SSR/transform under concurrency), 0.93 s from what the former 10 s redirect budget would have failed | 1: no `page.route`/`routeUntilEnded` in `registerAndStoreSession.ts` or `signInFromCold`, and Vite answered every one of these requests (each has a vite:time line); 2: not applicable without a failure, but the 9075 ms load is exactly what `SIGN_IN_REDIRECT_TIMEOUT` = 30 s now absorbs (the masking RESEARCH warns of); 3 as sole cause: the stretch is confined to the first 300 s (ratio 1.01 for the other 662 tests), PSI memory 0, no foreign process; 4 (optimizer hold): the scanner found every dependency and the optimizer finished at 08:37:34.979Z / crawl end +57 ms, before the first page request; 4b: depsChanged 0, reloading 0, no 504 "Outdated Optimize Dep"; 5: no failure, and the slow part is server time (vite:time), not client drawing |

Route-window check (class 1) for the near misses: neither `tests/tests/setup/shared/registerAndStoreSession.ts` nor `signInFromCold` in `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts` calls `page.route`, `routeUntilEnded` or `unroute`. The cold-burst probe opens no route. Every slow request in the table has a `vite:time` line, so Vite answered it; it was neither held by the browser nor left unanswered.

## Named cause

**No stressor reproduced the signature.** On EVIDENCE_HEAD's code tree, on an idle box, none of the following produced a first-load readiness wait over its budget:

- the baseline full run at 3 workers (750 of 750);
- the cold-burst control at K = 3 twice and at K = 5 twice (every first-round leg within budget; the worst was 3788 ms of 30 000 for the redirect, and 2852 ms of 10 000 for a 10 s leg);
- the PR #909 posture of 6 workers (750 of 750 at load1 up to 28.99 and PSI `cpu some` up to 94.2).

Criterion 1's "evidence sampled during a failing run" does not exist yet. No cause is named.

What each attempt showed, without inventing a cause from it:

- The slowest requests of every run are **first** loads of a route's document, and later loads of the same document are an order of magnitude faster. Examples: `/contestant/login/email` first 1523 ms, fifth 85 ms (197-baseline); contestant-sign-in first 2852 ms, second 322 ms (197-04-burst-k5-2).
- The cost of a first load grows with concurrency. At 6 workers the first `/contestant/login/email` took 7168 ms, 4.7x the baseline's 1523 ms. The first `/questions/<uuid>` took 7412 ms (5.1x), and a first-pair `/contestant` 9075 ms (3.1x), while the run's later 662 tests ran at a median ratio of 1.01 (197-04-w6-1, timing.json and devserver.log).
- The optimizer is not involved: the scanner found every dependency, the optimizer finished before the first request, and there were no reloads (open question 4, A1).
- So the leading candidate, **not reproduced**, is class 4 in its transform form: cold SSR and client transforms of each route's module graph, serialised in the dev server while several workers make their first loads at once. Its worst measured instance is 0.93 s inside what the redirect wait's former 10 s budget allowed, and 2.8 s inside the login form's live 10 s budget.
- The cold-burst probe at K = 5 loads five entry routes. That is lighter than the suite's real cold start: two auth-setup sign-ins, a11y-smoke, performance and voter projects all making first loads of different routes within the same 20 s. This is why the probe stays at 2 to 3 s where the 6-worker suite reaches 7 to 9 s.

## Proposed fix

No fix is proposed as a cure, because no cause is named (Pitfall 1: do not invent one). The decision goes to the operator at plan 05's checkpoint, with the record above.

If the operator accepts the class-4 near miss as the target, the catalogue entry that addresses it is the **warm step before the first spec** (RESEARCH § Fix catalogue, row "4: cold SSR/client transforms"). It belongs in `tests/tests/support/warmRoutes.ts`, called from `tests/global-setup.ts` after both preflight gates. It would import every `.svelte-kit/generated/client/nodes/*.js` sequentially and fetch the session-less entry documents (`/contestant/login/email`, `/`, `/intro`, `/admin/login`, a `/questions/...` document if reachable without a session), optionally with `server.warmup` in `apps/frontend/vite.config.ts`.

- It is neither a timeout raise nor a retry. It changes no budget in `TIMEOUTS`, `SIGN_IN_REDIRECT_TIMEOUT` or `COLD_SIGN_IN_*`, adds no attempt, and changes no worker default. It removes the cold transform work from inside the tests' timed waits.
- The optimizer rows of the catalogue (`optimizeDeps.include`, `holdUntilCrawlEnd`) are **not** indicated: the log shows the scanner found every dependency and no reload happened.
- Class 3 (outside load) is not indicated: no foreign process was sampled, and the stretch is confined to the cold start. So no harness gate is proposed.

## Control for criterion 2

No control that is red on the unfixed tree exists yet on this box. The defined candidates, in the order this batch suggests, each judged the same way:

1. **Command** (6-worker posture, the tightest margins measured):
   ```
   flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --vite-debug --workers 6'
   ```
   Red criterion: a named failing test, or any readiness wait over its suite budget. Its measurable surrogate is the first-load latency of `/contestant/login/email` and `/contestant` in devserver.log against the 10 s budget. Measured unfixed values were 7168 and 9075 ms.
2. **Cold-burst probe** (`COLD_BURST_CONTEXTS=5 ... --project _probes --grep @cold-burst`). Red is plan 03's per-leg rule: a round-`first` leg in cold-burst.json with overBudget true. At K = 5 it was green twice, with margins of 7 s or more, so as it stands it cannot be the red arm.
   - Making it red needs a heavier probe, for example the cold routes the 6-worker run loaded in its first 20 s, which is a probe change for the planner.
   - Or a defined outside load (RESEARCH § Negative control, class-3 form), which would then test a different class.
3. **Runs per arm:** at least 2 with the fix reverted and 2 with it applied, alternated, as in the unroute precedent. That only becomes possible once arm 1 or 2 is red at least once unfixed.

## Notes

- **RESEARCH open question 4 (answered, measured):** "Forced re-optimization of dependencies" prints once per run because `dev:clean` deletes vite-plugin-svelte's metadata with `node_modules/.vite`, so `buildStart` sets `optimizeDeps.force = true`. It is the cold optimize of an empty cache, finished before the first page request ("the scanner found every used dependency"). It is not a mid-run re-optimization. See § Runs for the quoted lines.
- **Assumption A1 (confirmed, measured):** `apps/frontend/node_modules/.vite/deps/_metadata.json` lists `@openvaa/app-shared`, `@openvaa/core`, `@openvaa/data`, `@openvaa/filters`, `@openvaa/matching` and `@openvaa/supabase-types` among its 34 optimized dependencies, with `discovered` empty.
- **Assumption A3:** no provoked run reproduced the signature, so there is no provoked evidence for the operator to accept or reject as criterion-1 evidence. The question goes to plan 05's checkpoint unchanged.
- **Box state:** the box was rebooted about 3 minutes before the batch began. The first run after it (197-04-overhead-off) shows PSI `io some` up to 22.3 from a cold page cache, and the first stack start after it failed once on the storage container's health check.
- **Sign-in-then-home `home-ready`:** in all four burst runs this leg was slower in the warm round than in the cold one (2254 to 4200 ms against 1122 to 1774 ms). This is recorded as observed. It is within budget and not investigated here.

## Operator decision (2026-11-29)

Plan 197-04 made eight green, non-void runs on one pinned code tree, including a 6-worker full run at load1 up to 29. None reproduced the signature (§ Named cause). At plan 05 Task 1 the operator was asked how to proceed and chose **"Close 197 on evidence"**. As a result:

- **Plans 197-05 and 197-06 do not run.** There is no fix commit (no `FIX_SHAS`, no `FIX_FILES`), no negative control and no `CONTROL_HEAD`.
- **Criterion 1 (cause named from sampled evidence)** is closed as: not reproducible on this box at the suite's 3 workers. The leading candidate is class 4, cold transforms during the concurrent first loads. The closest miss is the 6-worker figure: a cold first `/contestant` load of 9075 ms inside the 30 s redirect wait, and a cold first sign-in form of 7168 ms inside its 10 s budget (197-04-w6-1).
- **Criterion 2 (the alternated negative control)** is waived, because there is no fix and so no red arm.
- **Plan 197-07** still runs: three consecutive green full runs (criterion 3), the criterion-4 record, and the todo closed on this decision. Criterion 4 (c) covers only the probe file and the plan 02 and 03 commits, because no fix commit exists. The CONTROL_HEAD comparison has no control to compare with, so no re-check arm applies.

## Closing runs

Plan 197-07. N = 3, fixed before the first run. Counting rule: a void run (exit 8 with VOID-host-suspend.txt) is made again under the next number and neither counts nor breaks the streak. A red or interrupted run resets the streak to 0 and is diagnosed before any further run. A red run with no void marker is a failure.

### Task 1: checkpoint resolution and pin

- The operator's resume signal, relayed by the orchestrating session on 2026-11-29 at about 10:26Z, verbatim: **"Box idle"**. The operator gave it in answer to: "Its first step needs your confirmation, recorded word for word, that the box is idle and phases 198, 199 and 200 are paused." The orchestrator confirmed that no agent is running for phases 198, 199 or 200, and that none will start until Task 2 reports done.
- Idle check at 2026-11-29T10:27:02Z:

```
$ cat /proc/loadavg
0.18 0.99 3.48 1/566 22361
$ LC_ALL=C ps -Ao pcpu=,comm= | sort -rn | head -5
 2.7 beam.smp
 1.8 dockerd
 0.9 node
 0.8 containerd
 0.8 claude
$ bash .planning/workstreams/contestant-production/phases/197-slow-first-route-load-fixed/197-idle-check.sh
own-root: 103 claude
stack: 6607 node
stack-processes: 1
NO-FOREIGN-PROCESS
```

CLOSING_HEAD=8d843c8e7ed1b6d5e18bf8c799a9ca1f96acded5

- `CLOSING_HEAD` was recorded at 2026-11-29T10:27:02Z as `git rev-parse HEAD`. At that moment `git status --porcelain -- apps packages tests` printed nothing.
- `CONTROL_HEAD` does not exist, because plan 06 was not executed (§ Operator decision). Its code tree is compared with EVIDENCE_HEAD (6da709bd0) instead: `git log --format='%h %s' 6da709bd0..8d843c8e7 -- . ':!.planning'` is empty, so the closing runs serve the same code tree as the 197-04 batch. With no fix and no control, no re-check arm applies.
- Gate listing at CLOSING_HEAD's code tree (`npx playwright test -c tests/playwright.config.ts tests --grep-invert @probe --list`): `Total: 750 tests in 140 files`. That gives EXPECTED_EXECUTED=750.

### Task 2: three closing full runs (N = 3)

**Control re-check.** There is no CONTROL_HEAD, because plan 06 was not executed and so there is no control and no fix. The equivalent drift check, made against EVIDENCE_HEAD over the whole code tree, is `git log --format='%h %s' 6da709bd0..8d843c8e7 -- . ':!.planning'`. Its output is empty. Control HEAD carried: no commit in between touches the protected first load, and no fix exists. No re-check arm was run.

**Before each run** the runner waited for load1 below 1.0, because the previous run's stack restore leaves the load high for a minute or two. It then checked:

- the idle check;
- the code-tree pin, `git diff --quiet 8d843c8e7 HEAD -- . ':!.planning'`;
- the tree-state rule, `porcelain-pre` echoed inside the locked shell.

No sibling phase had an open red window: phases 198, 199 and 200 were paused for the whole streak, per the orchestrator.

**Exact command of each run** (`<n>` = 1, 2, 3; each run was its own command, made serially):

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "porcelain-pre: [$(git status --porcelain -- apps packages tests)]" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-07-full-<n> --no-db-reset --no-watch --vite-debug'
```

| | 197-07-full-1 | 197-07-full-2 | 197-07-full-3 | 197-baseline |
| --- | --- | --- | --- | --- |
| Idle check before the run | 10:27:22Z, load1 0.20, `NO-FOREIGN-PROCESS`, pin-pre 0, `porcelain-pre: []` | 11:11:18Z, load1 0.97, `NO-FOREIGN-PROCESS` (`stack: 14071 node`), pin-pre 0, `porcelain-pre: []` | 11:55:47Z, load1 0.96, `NO-FOREIGN-PROCESS` (`stack: 9981 node`), pin-pre 0, `porcelain-pre: []` | |
| Started / ended (UTC) | 10:28:03 / 11:09:54 | 11:12:06 / 11:54:33 | 11:56:26 / 12:39:37 | |
| head (pin-post) | ca550e967 (0) | ca550e967 (0) | ca550e967 (0) | |
| wrapper-exit, void | 0, no | 0, no | 0, no | 0, no |
| executed / EXPECTED_EXECUTED | 750 / 750 | 750 / 750 | 750 / 750 | 750 |
| failed, flaky, didNotRun | 0, 0, 0 | 0, 0, 0 | 0, 0, 0 | 0, 0, 0 |
| e2e-evidence.mjs, e2e-spec-verdict.mjs | exit 0, exit 0 | exit 0, exit 0 | exit 0, exit 0 | |
| observed_workers | 3 | 3 | 3 | 3 |
| coldReopens.count | 0 | 0 | 0 | 0 |
| counts.depsChanged / 'optimized dependencies changed' lines / reloading | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| crawl end after optimizer start | +74 ms | +65 ms | +70 ms | +89 ms |
| median ratio vs baseline, 0-150 s / 150-300 s / 300 s+ | 0.82 / 0.93 / 0.97 | 0.91 / 0.92 / 0.98 | 0.87 / 0.96 / 1.00 | 1 |
| heartbeat p95 late (ms), 0-150 s / 150-300 s / 300 s+ | 69 / 186 / 48 | 151 / 110 / 50 | 86 / 121 / 47 | 121 / 155 / 52 |
| host-state load1 max / PSI cpu some max | 15.94 / 75.9 | 18.08 / 78.6 | 16.89 / 77.5 | 15.20 / 77.1 |
| first document `/contestant/login/email` / `/contestant` (ms) | 1150 / 1247 | 1400 / 1796 | 1247 / 1398 | 1523 / 1096 |
| test-title difference vs 197-baseline | none (750 = 750) | none | none | |

- **Streak:** three consecutive non-void green runs, numbers 1 to 3. No void, red or interrupted run happened in between, so no run was remade.
- **Hidden slow first loads:** none. Across the three runs the cold-reopen count is 0. No devserver.log holds 'optimized dependencies changed', and there were no reloads. The slowest first document loads stayed between 1.1 and 1.8 s, under the baseline's figures or close to them, far inside the 10 s and 30 s waits.
- **Test-count delta against 197-baseline: 0** in every project. The title sets are identical. This phase's plans add nothing to the gate suite (the probe is `@probe`), and no sibling test landed before CLOSING_HEAD.

## Criterion 4

No commit of this phase raised a timeout or added a retry, reopen or worker change. No commit between the phase base `ba862d9d5` and CLOSING_HEAD `8d843c8e7` changed a budget file without the explanation below. Budget files: `tests/tests/helpers/timeouts.ts`, `tests/playwright.config.ts`, `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts`, `tests/tests/setup/shared/registerAndStoreSession.ts` (written as `$B` below).

**(a) The phase's commits.** `git log --format='%h %s' ba862d9d5..HEAD | grep '(197-'` lists 19 commits at `c0342a4ab` (the 197-07 docs commits included). Twelve are docs-only (`docs(197-...)`, `docs(197-200)`). The seven code commits are `26ae37cd0`, `387f6d829` (197-01), `c91fcca5d`, `620ff72fd`, `b5b3c0d2e`, `67d454fd3` (197-02) and `c0f6f9107` (197-03). The loop `for s in <phase commits>; do git show --format= $s -- $B; done` prints diffs for two commits only:

- `c0f6f9107` changes `tests/playwright.config.ts` in one line: `PROBE_TEST_MATCH` goes from `/(defaultTemplateResults)\.probe\.spec\.ts$/` to `/(defaultTemplateResults|coldStartBurst)\.probe\.spec\.ts$/`. That is the `_probes` project's file match, not a budget.
- `67d454fd3` changes `tests/tests/fixtures/contestant/contestantLoginPage.fixture.ts`: it imports `test` and, when a cold opening's form wait has already run out, pushes a `cold-reopen` annotation, then edits the TSDoc to say so. `COLD_SIGN_IN_ATTEMPTS`, `COLD_SIGN_IN_FORM_WAIT_MS` and `SIGN_IN_REDIRECT_TIMEOUT` are referenced but unchanged. No opening is added and none is removed.

No added or changed line in either diff touches a timeout value, `retries`, `workers` or the reopen loop's bounds.

**(b) All commits over the budget files.** `git log --format='%h %s' ba862d9d5..8d843c8e7 -- $B` prints exactly the two phase commits above, `c0f6f9107` and `67d454fd3`. `git diff --stat ba862d9d5..8d843c8e7 -- $B` shows `tests/playwright.config.ts | 2 +-` and `contestantLoginPage.fixture.ts | 10 ++++++++--`, which is the same content. No commit without `(197-` in its subject touched a budget file, so there is nothing further to explain. Sibling phases' commits are not on this branch.

**(c) The fix and probe diffs.** There are no `FIX_SHAS`: plans 05 and 06 were not executed (§ Operator decision). The grep covers the phase's code commits, the probe file included: `git show --format= <sha> | grep -nE '^\+.*(setTimeout\(|timeout:|retries|retry|ATTEMPTS|workers)'`. It finds:

- `c0f6f9107` (`tests/tests/specs/_probes/coldStartBurst.probe.spec.ts`):
  - `page.goto(..., { waitUntil: 'commit', timeout: capMs })`, `waitFor({ state: 'visible', timeout: remainingMs })` and `waitForURL(..., { timeout: remainingMs })` are the probe's own per-leg timers. They are capped by the suite budgets the probe measures against, and the probe neither raises nor uses them as a suite budget.
  - `test.setTimeout(PROBE_TEST_MAX)` is the probe's own derived test ceiling. It sits outside the gate suite (`@probe`, excluded by `--grep-invert @probe`).
- `387f6d829` (`tests/scripts/e2e-run.sh`): an opt-in `--workers <n>` flag, passed to Playwright only when given and recorded as `workers_override`. The config's worker count is unchanged. The three closing runs did not pass it: `env-posture.txt` reads `workers_override=none`, `observed_workers=3`.
- `67d454fd3`, `b5b3c0d2e`, `c91fcca5d`, `26ae37cd0`: no hit.

None of these is a suite budget raise, a retry or a reopen.
