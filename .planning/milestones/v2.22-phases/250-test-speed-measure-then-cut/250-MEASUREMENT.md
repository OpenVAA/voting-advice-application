# Phase 250: E2E Measurement of the Baseline

The full E2E run `tests/e2e-runs/250-baseline`, attributed by Playwright scheduling phase, and the disposition of every speed-up candidate the research listed. The unit-suite numbers are in `250-MEASUREMENT-UNIT.md` (plan 02).

## How to reproduce

The run directory is `tests/e2e-runs/250-baseline` (gitignored, on this host). It was made at commit `30234d9c70b0b66a1d27fb0479e90a341faa0930` (`cat tests/e2e-runs/250-baseline/head`). `git diff --stat 30234d9c7 HEAD -- tests/` was empty when the graph below was emitted, so the configuration loaded is the one that ran.

```bash
# The run itself (already made; not repeated by this plan)
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/250-baseline --no-db-reset --no-watch --vite-debug

# The project graph, from the configuration, in this shell's environment (E2E_SLOW_HOST=1)
node tests/scripts/e2e-project-graph.mjs --out tests/e2e-runs/250-baseline/project-graph.json

# The analysis: writes tests/e2e-runs/250-baseline/timing.json and prints the tables
node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-baseline \
  --graph tests/e2e-runs/250-baseline/project-graph.json --schedule

# Group sums used below (phase ranges by index)
node -e 'const s=JSON.parse(require("fs").readFileSync("tests/e2e-runs/250-baseline/timing.json","utf8")).schedule;
  const sum=(lo,hi,f)=>s.phases.filter(p=>p.index>=lo&&p.index<=hi).reduce((a,p)=>a+p[f],0);
  for (const [n,lo,hi] of [["p1",1,1],["p2",2,2],["p3",3,3],["perm",4,59],["analytics",60,61],["idp",62,63],["closed",64,65],["teardowns",66,98]])
    console.log(n, sum(lo,hi,"makespanS").toFixed(1), sum(lo,hi,"lowerBoundS").toFixed(1), sum(lo,hi,"slackS").toFixed(1));'

# Wrapper stamps and posture
cat tests/e2e-runs/250-baseline/{started,ended,restore.txt}
grep -E 'expected_workers|observed_workers|vite_debug|db_reset|package_watcher|cpu_count' tests/e2e-runs/250-baseline/env-posture.txt
```

Definitions (from `e2e-timing.mjs`): a phase's makespan is its first result start to its last result end; its lower bound is max(longest serial group, busy / slots), where a serial group is a whole `workers: 1` project, one spec file of a project that is not `fullyParallel`, or else one test; slack is makespan minus lower bound. The lower bound does not see `test.describe.configure({ mode: 'serial' | 'default' })`, at file or describe level, nor the grouping Playwright applies to tests under `beforeAll`/`afterAll` hooks in a `fullyParallel` project: `results.json` records neither a describe's mode nor its hooks. For a phase holding such a describe the lower bound is therefore optimistic and the slack overstated. That covers phase 63 below, every describe of `contestant-identity-provider` after plan 06 (each in `mode: 'default'`), and the perm specs in `mode: 'serial'` such as `perm-show-feedback-survey`.

### Phase count: 98, not 66

The research counted 66 phases, with all 36 teardowns in one last phase. The baseline shows 98: phases 66-98 are 33 teardown phases that ran one after another, in reverse chain order, from 3136 s to 3162 s. The cause is in Playwright 1.63's `buildDependentProjects`: the closure a teardown waits for includes the teardown of every project in it, so `data-teardown-perm-1e1cg1co` waits for `data-teardown-perm-2e-shared`, and so on down the chain. The research's prototype built the closure without that edge. The emitter and `phasesOf` mirror the source, and the run's own timestamps confirm the 98 (`schedule.phases` of timing.json). `_probes` is in the graph (139 projects) but has no results, so it adds no phase.

## Baseline posture

| Item | Value |
|------|-------|
| Host | 4 CPUs (`cpu_count=4`) |
| Worker count | `E2E_SLOW_HOST=1`, so the configuration resolves 3 workers; slots used 3 (max `parallelIndex` + 1), `observed_workers=3` |
| Worker processes started | 152 (max `workerIndex` + 1) over 98 phases |
| Flags | `--vite-debug` on (`vite_debug=true`), `--no-watch` (`package_watcher=false`), `--no-db-reset` (`db_reset=false`) |
| Outcome | 1030 / 1030 passed, 0 failed, 0 flaky, 0 skipped; wrapper exit 0, not void |
| Durations | Playwright 52.9 min (`observed_duration_ms` 3 173 316); test wall (first start to last end) 3162.0 s = 52.7 min; wrapper wall 12:24:28 to 13:18:00 = 3212 s = 53.5 min |
| Posture defect | `env-posture.txt` records `expected_workers=6` although 3 slots ran: the wrapper ignores `E2E_SLOW_HOST` (research Q7). Plan 03 fixes it (C6) |

## Where the wall time goes

| Span | Phases | Seconds | Detail |
|------|--------|---------|--------|
| Wrapper start (started stamp to first test) | - | 32.2 | Supabase check, IdP preparation, dev-server start, preflight |
| Phase 1 | 1 | 2.7 | data-setup-base, storage-cleanup, auth-service-contract |
| Phase 2 | 2 | 997.3 | 28 projects, busy 2728.3 worker-s; lower bound 909.4 (busy / 3), slack 87.9. Stragglers admin-nomination-review (start offset 515.6 s, span 481.7 s, ended last) and admin-contestants (start 490.2 s run offset, span 507.2 s, longest serial group 504.0 s). Everything else ends by 777 s |
| Phase 3 | 3 | 405.9 | 7 projects, busy 956.0; lower bound 318.7 (busy / 3), slack 87.2. Straggler contestant-entity-selection (start offset 98.3 s, span 307.6 s, serial group 306.9 s) |
| Perm chain, small stages | 4-59 less the big four | 257.4 | 28 perm setups (44.1 s) and 24 small perm specs, one phase each |
| Perm chain, big four | 53, 55, 57, 59 | 1023.3 | perm-organization-editing 177.0, perm-unnominated-entities 150.8, perm-contestant-nominations 534.9, perm-candidate-editing 160.5; each one serial group on one slot (slack 0.4-1.8 s) |
| Analytics | 60-61 | 75.8 | voter-prefs-tracking 75.5 (lower bound 53.3, slack 22.2) |
| IdP and admin access | 62-63 | 287.6 | contestant-identity-provider 285.1 s on one slot (spec 181 s plus its themed scans 103 s, one file in `mode: 'default'`); admin-access 79.1 s beside it; lower bound with per-test parallelism 121.1, slack 164.2 |
| Closed project | 64-65 | 39.8 | perm-closed-project 39.5 |
| Teardowns | 66-98 | 6.8 | 33 sequential phases; makespans only, their gaps are in the next row |
| Gaps between phases | 97 gaps | 65.5 | test wall 3162.0 minus the sum of phase makespans 3096.5; mean 0.7 s, max 2.3 s per barrier (worker stop and start). 19 s of it falls in the teardown window 3136-3162 s |
| After the last test | - | 17.9 | of which restore 16 (yarn db:stop 5 s, yarn db:start 11 s, `restore.txt`); 1.9 s report writing and posture |
| **Sum** | | **3212.2** | against the wrapper wall of 3212 s (53.5 min): remainder 0.2 s, within the one-second resolution of the `started` and `ended` stamps |

The perm window as a whole runs 1409.8 s to 2727.2 s (1317 s, 22.0 min). The sum of all phase lower bounds is 2729.4 s; the sum of slack is 367.1 s, of which phases 2, 3 and 63 hold 339.3 s.

## Concurrency and utilisation

| Results running (k) | Wall seconds | Minutes |
|---|---|---|
| 0 | 71.8 | 1.2 |
| 1 | 1689.7 | 28.2 |
| 2 | 387.1 | 6.5 |
| 3 | 1013.3 | 16.9 |

Busy 5503.8 worker-s (91.7 worker-min) over a test wall of 3162.0 s on 3 slots: utilisation 58 %. Concurrency 1 holds 53 % of the wall, almost all of it the perm chain (1280.7 s), the identity-provider tail and the phase stragglers. The 71.8 s at concurrency 0 are the 97 phase barriers (65.5 s) plus the gaps inside phases between a worker's last result and the next one's first.

Worker processes: 152 started for 98 phases. Playwright stops the dispatcher at the end of every phase, so every phase starts at least one new worker process and browser; worker-scoped fixtures do not survive a barrier.

## Seeding, teardown, fixed waits, cold dev server

- **Seeding:** the 36 `data-setup-*` projects are busy 63.4 s in total; the 28 perm setups take 44.1 s of the critical path.
- **Teardown:** the 36 `data-teardown-*` projects are busy 6.7 s, but run in 33 sequential phases, so their window is 26 s (3136-3162 s) once the barriers are counted.
- **Fixed waits:** under 30 s on a full run (research Q2: `uploadPortrait`'s 500 ms wait at 11 call sites about 5.5 s, `settleNetworkIdle` about 6 s, coarse `toPass` intervals under 10 s, one deliberate 1 s route delay). Not a lever.
- **Cold dev server** (timing.json `devserver`): the static-imports crawl ended 68 ms after the first debug line; 0 optimized-dependency changes, 0 reloads, 1 forced re-optimization (the start-up one after `dev:clean`). Slowest first requests: `/` 5326 ms at 8 s, a contestant candidate page 1732 ms at 22 s, `/contestant/login/email` 1640 ms at 19 s, `/admin/pending-tasks` 1505 ms at 542 s, then everything under 1.4 s. Heartbeat lateness p95 38 ms in 0-150 s, 45 ms in 150-300 s, 37 ms after: the first window is not stretched.

## Slowest 30 tests

| s | Project | Test |
|---|---|---|
| 145.6 | contestant-journey | contestant journey › full contestant journey end-to-end |
| 68.1 | voter-journey | voter journey › full voter journey end-to-end |
| 53.5 | voter-journey | ranking matching › re-ranking the ranking question lowers the scores ... |
| 42.6 | voter-journey | number-scale boundary matching › all-min ranks POLAR_MIN above POLAR_MAX ... |
| 42.0 | voter-portrait-cache | results portraits are renditions served from the browser cache on a second load |
| 40.6 | voter-results-redraw | every emitted URL shape resolves to the one page node › the picker, election, ... |
| 38.1 | voter-journey-mobile | interactive mobile walk: select → answer → /results → drawer + filter + nav ... |
| 37.2 | voter-results-redraw | the drawer host swap and teardown contract › an entity-to-entity navigation ... |
| 37.0 | voter-alliance | alliance section + card + clickable member children + member-orgs drawer ... |
| 37.0 | a11y-smoke | axe accessibility scan — results |
| 37.0 | a11y-smoke | axe accessibility scan — voter-detail-drawer-opinions (dark) |
| 36.9 | voter-results-redraw | the two view-transition invariants › overlay navigations run no document transition ... |
| 36.7 | a11y-smoke | axe accessibility scan — results-filter-drawer |
| 35.9 | voter-results-redraw | every emitted URL shape resolves to the one page node › switching from the IMPLIED default tab ... |
| 35.8 | a11y-smoke | axe accessibility scan — voter-detail-drawer |
| 35.8 | a11y-smoke | navigation-a11y — entity detail drawer tabs follow the arrow keys |
| 35.6 | a11y-smoke | axe accessibility scan — voter-detail-drawer-opinions |
| 35.6 | a11y-smoke | axe accessibility scan — voter-detail-drawer (dark) |
| 35.1 | a11y-smoke | axe accessibility scan — results-filter-drawer (dark) |
| 34.9 | voter-results-redraw | scroll survival and node identity › scroll survives entity open, entity close ... |
| 34.7 | a11y-smoke | axe accessibility scan — results (dark) |
| 34.4 | performance | Performance budgets › voter results page renders matches within budget |
| 33.0 | a11y-smoke | navigation-a11y — results entity tabs follow the arrow keys and keep focus |
| 27.3 | admin-contestants | the contestant page › fields: an admin renames the contestant ... |
| 26.4 | admin-nomination-review | queue: a party a contestant made is confirmed, merged and removed ... |
| 25.0 | admin-contestants | the contestant list › refusal: a candidate and another project's admin are refused ... |
| 22.5 | admin-nomination-review | queue: a project editor sees the queue read-only ... |
| 22.4 | admin-contestants | acting as a contestant › act-as: the contestant page's history lists ... |
| 21.9 | admin-account-flows | an account admin who forgot the password gets a recovery mail ... |
| 21.8 | admin-account-flows | a project admin who forgot the password resets it in the Admin App ... |

The full titles are in `schedule.slowest` of timing.json. The 33-68 s voter, a11y and performance tests all start between 3 s and 321 s, early in phase 2 where three slots are busy, and none is on a straggler's path. contestant-journey's 145.6 s test starts at 1101 s in phase 3; its project (172.6 s) ends 135 s before the phase-3 straggler.

## Candidate dispositions

Saving bounds are measured on this baseline: phase lower bounds and straggler data, not the CI scaling the research used. "Result" is filled by the phase's final plan.

| Id | Candidate | Baseline-measured saving bound | Disposition | Result |
|----|-----------|--------------------------------|-------------|--------|
| C1 | LPT order in phases 2 and 3 | at most 175 s (2.9 min): phase 2 slack 87.9 s (997.3 to the busy / 3 bound 909.4) and phase 3 slack 87.2 s (405.9 to 318.7). The stragglers started 490-519 s and 98 s into their phases | Plan 03 || Made (plan 03, 032c0bc64). Phase 2 997.3 -> 943.2 s (slack 87.9 -> 21.2 s), phase 3 405.9 -> 380.5 s (slack 87.2 -> 0.7 s): 79.5 s off the two phases. Both now start their long serial projects at offset 0 and sit near their lower bounds, which rose with three-way contention (admin-contestants busy 504 -> 534 s, contestant-entity-selection 307 -> 380 s) |
| C2 | Timing tooling (`e2e-timing.mjs --graph --schedule`, `e2e-project-graph.mjs`) | 0 (prerequisite) | This plan (made) || Made (plan 01); used for every judgement here |
| C3 | Admin session reuse in admin-contestants and admin-nomination-review | phase 2 is bound by busy / 3 after C1, so the critical-path saving is about the saved busy time / 3: 63 UI sign-ins at an assumed 2-3 s give 126-189 worker-s, about 42-63 s. The per-sign-in cost is not measured here | Plan 05, taken only if its measured critical-path saving is at least 30 s || Not taken (plan 05): measured projection 15.6 s < 30 s; made and reverted (b1ada5aef, b3449eee4) |
| C4 | Split the identity-provider tail | at most 164.2 s (phase 63 slack: 285.3 s on one slot against a 121.1 s per-test bound); the per-describe audit sets how much of it is reachable | Plan 06, taken only if the per-describe audit finds it safe || Made (plan 06, 3b1305405) on a SAFE per-describe audit (250-06-SUMMARY.md): IdP phases 287.6 -> 238.5 s (phase 63 179.5 s with slack 32.1 s, new matrix phase 56.9 s): 49.1 s |
| C5 | Frontend Vitest environment split | 0 on E2E; unit-suite numbers in `250-MEASUREMENT-UNIT.md` | Plan 02 || Made (plan 02, 42aa4473c): frontend unit suite 133.26 -> 116.44 s (-12.6 %), Turbo test:unit 158.9 -> 144.3 s; 0 on E2E |
| C6 | `expected_workers` fix | 0 (correctness: posture records 6, run used 3) | Plan 03 || Made (plan 03, ec74a4fc5): 250-final's env-posture records expected_workers=3, observed_workers=3 |
| C7 | Warm-up before the first spec | under 1 min: crawl ended at 68 ms, no mid-run reload, the slowest first request 5.3 s (`/`, preflight) and the next 1.7 s, heartbeat p95 38 ms in 0-150 s. The voter-journey cold-server todo is not a cold-server effect (research Q8) | Not taken || Not taken (under 1 min); the cold-server todo stays pending with the note |
| C8 | `--no-restore` where the stack is stopped next | 16 s per run here (db:stop 5 s, db:start 11 s) | Not taken here: the restore is the default's contract (exit 9); its CI use belongs to phase 251 || Not taken; restore 16 s in both runs |
| C9 | `uploadPortrait` hydration wait to `expectEntityLoaded()`, with the two test todos | about 5.5 worker-s (11 x 0.5 s), under 3 s of critical path | Plan 04 (with the select-election and entity-card todos) || Made (plan 04, 46d1e206e with c400d4cbd, fcbf7018b): under 3 s of critical path, not separable from noise; the two test todos closed |
| D1 | Perm datasets in parallel, a project per dataset | perm window 1410 to 2727 s (1317 s); two lanes would save at most about half, less on 4 CPUs with a second Vite | Deferred: needs a second Vite process per project, preflight per server, the project id threaded through about 72 setups and teardowns, one edge runtime (research Q1) || Deferred |
| D2 | Parallelise the four large perm projects inside their stages | big four 1023.3 s on one slot each; at 3 slots at most about 682 s off | Deferred: shared project-wide locks and the settings flag (config and spec headers); a spike is recommended to partition by entity || Deferred (the perm window was 1317.4 s in the baseline, 1298.4 s here, unchanged within noise) |
| D3 | Merge each perm setup into its spec project | 28 setup phases (44.1 s) and their barriers (about 0.7 s each) | Not allowed: changes setup-test titles and counts || Not allowed |
| D4 | More workers on this host | small: the run spends 28.2 of its 52.7 test-wall minutes at concurrency 1 | Not taken || Not taken |

## Unit suites

See `250-MEASUREMENT-UNIT.md` (plan 02). Result: the frontend Vitest suite runs as a jsdom and a node project with identical files and totals, 133.26 s -> 116.44 s (-12.6 %); Turbo `test:unit` 158.9 s -> 144.3 s.

## Final run

### Storage volume

Read-only, with no E2E run in flight and the stack up. The storage container is `supabase_storage_openvaa-local`; `FILE_STORAGE_BACKEND_PATH` is `/mnt`.

```bash
docker exec supabase_storage_openvaa-local du -sm /mnt
docker system df -v | grep -i storage          # the volume line
docker exec supabase_db_openvaa-local psql -U postgres -tAc \
  "select count(*), coalesce(sum((metadata->>'size')::bigint),0) from storage.objects"
```

| When | `du -sm /mnt` | Volume `supabase_storage_openvaa-local` | `storage.objects` rows | `storage.objects` bytes |
|---|---|---|---|---|
| Before the final run (2026-12-13 16:32Z, before plan 06's targeted runs) | 179 MB | 182.1 MB | 327 | 182 130 747 |

### --vite-debug

Information only: the baseline and the final run both use `--vite-debug`, so the comparison below needs no correction for it. One pair of runs of `contestant-entity-selection` (56 tests with its closure) on the tree of 3b1305405, one after the other, both green and non-void:

| Run | `--vite-debug` | Wrapper exit | Tests | Playwright (`observed_duration_ms`) | contestant-entity-selection busy |
|---|---|---|---|---|---|
| tests/e2e-runs/250-06-vd-on | on | 0 | 56 passed | 244.5 s | 222.5 s |
| tests/e2e-runs/250-06-vd-off | off | 0 | 56 passed | 241.5 s | 220.6 s |

The difference is 1.9 s of the project's 222.5 busy seconds (0.9 %), and 3.0 s of Playwright duration. Applied to the baseline's 5503.8 busy worker-seconds over 3 slots, that is about 16 s of a full run. This is an estimate from one pair of runs and lies within the run-to-run noise plan 05 measured for single-project busy times (4-12 s), so `--vite-debug` has no cost on this host that one pair of runs can separate from noise.

### The run

```bash
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/250-final --no-db-reset --no-watch --vite-debug
node tests/scripts/e2e-project-graph.mjs --out tests/e2e-runs/250-final/project-graph.json
node tests/scripts/e2e-timing.mjs tests/e2e-runs/250-final --graph tests/e2e-runs/250-final/project-graph.json \
  --reference tests/e2e-runs/250-baseline --schedule
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/250-final
```

The baseline's posture: same host (4 CPUs), `E2E_SLOW_HOST=1`, 3 slots, `--vite-debug`, `--no-watch`, `--no-db-reset`, no `--project`.

1. **Green and non-void.** Wrapper exit 0, no `VOID-host-suspend.txt`, restore ok. `env-posture.txt`: `vite_debug=true`, `expected_workers=3`, `observed_workers=3`, `observed_retries=0`, `observed_expected=1030`, `observed_unexpected=0`, `observed_flaky=0`, `observed_skipped=0`; `e2e-evidence.mjs`: total 1030, passed 1030, failed 0, flaky 0, skipped 0, didNotRun 0. `head` is 7fea5426e, which was HEAD when the run started and ended; the last code commit is 3b1305405.
2. **Count.** 1030 against 1030 plus the summed deltas of plans 03-06 (0). Per project, every count equals the baseline's except C4's move: `contestant-identity-provider` 48 -> 34 and `contestant-identity-provider-matrix` 0 -> 14 (34 + 14 = 48).
3. **Titles.** The multiset of `specFile › file › title` (`readReport`, `TITLE_SEPARATOR`) of 250-final against 250-baseline: symmetric difference empty.
4. **Schedule** (`schedule` of each run's timing.json; phase ranges 1, 2, 3, 4-59, 60-61, IdP 62-63 in the baseline and 62-64 here, closed project 64-65 / 65-66, teardowns 66-98 / 67-99):

| Span | Baseline makespan (lower bound, slack) | Final makespan (lower bound, slack) | Change |
|---|---|---|---|
| Wrapper start to first test | 32.2 | 20.2 | -12.0 |
| Phase 1 | 2.7 (2.4, 0.3) | 2.6 (2.4, 0.2) | -0.1 |
| Phase 2 | 997.3 (909.4, 87.9); stragglers admin-nomination-review and admin-contestants started at 490-519 s | 943.2 (922.0, 21.2); both start at 3.6 s and end at 540.9 s; the last project to start is invitation-landing at 904 s | -54.1 |
| Phase 3 | 405.9 (318.7, 87.2); contestant-entity-selection started at 98.3 s | 380.5 (379.9, 0.7); it starts at 0 s, busy 306.9 -> 379.9 s under contention | -25.4 |
| Perm chain (4-59) | 1280.7 (1275.8, 4.9) | 1262.2 (1257.4, 4.8) | -18.5 (no change was made here: run-to-run variation) |
| Analytics (60-61) | 75.8 (53.6, 22.1) | 77.6 (56.6, 21.0) | +1.8 |
| IdP and admin access | 287.6 (123.4, 164.2): contestant-identity-provider 285.1 s on one slot | 238.5 (206.1, 32.4): phase 63 179.5 s, contestant-identity-provider span 150.4 s over 3 slots (busy 373.8 s, up from 284.5 s under contention), admin-access queued behind it and started at 110.8 s, ending the phase; matrix phase 56.9 s | -49.1 |
| Closed project | 39.8 (39.5, 0.3) | 41.2 (41.0, 0.3) | +1.4 |
| Teardowns | 6.8 | 7.0 | +0.2 |
| Gaps between phases | 65.5 (97 gaps) | 65.1 (98 gaps) | -0.4 |
| After the last test | 17.9 (restore 16) | 17.8 | -0.1 |
| **Wrapper wall** | **3212** | **3056** | **-156** |

Utilisation 58 % -> 63 % (busy 5503.8 -> 5736.0 worker-s over test walls of 3162.0 -> 3018.0 s). Time at concurrency 1: 1689.7 -> 1487.5 s; at 3: 1013.3 -> 1329.1 s. Slack summed over all phases: 367.1 -> 80.8 s. Worker processes 152 -> 151.

5. **Saving.** Playwright duration 52.9 min (3173.3 s) -> 50.4 min (3025.0 s): **2.5 min** (148.3 s, 4.7 %). Wrapper wall 53.5 min (3212 s) -> 50.9 min (3056 s): **2.6 min** (156 s). Both runs use `--vite-debug`, so these are the saving directly; the vd-on/vd-off pair above puts the cost of `--vite-debug` itself at about 16 s of a full run, within noise. Of the 156 s, about 128.6 s come from the three phases the changes target (C1 in phases 2 and 3, 79.5 s; C4, 49.1 s); the perm chain's 18.5 s and the wrapper start's 12.0 s come from spans no change touched and are run-to-run variation. One run per arm (research Pitfall 4): the saving that a repeat could move is of the size of those two untouched spans, about 30 s.

What is left in the schedule: phase 63 now ends with admin-access, which queues behind the identity-provider describes and starts 110.8 s into the phase (32.1 s of slack); queuing it first would bring the phase to its lower bound. Phase 2 and 3 are within 21 s and 1 s of their bounds.

### Storage volume after the run

| When | `du -sm /mnt` | Volume | `storage.objects` rows | bytes |
|---|---|---|---|---|
| Before (16:32Z) | 179 MB | 182.1 MB | 327 | 182 130 747 |
| After the run and the wrapper's restore (17:33Z) | 179 MB | 182.1 MB | 327 | 182 130 747 |

The volume did not grow over plan 06's two targeted runs and the full run, and it holds what `storage.objects` names (182 MB against 182 MB): the 9.3 GB of unaccounted files the storage todo recorded are not on this host's volume, and a full run leaves no orphan file.
