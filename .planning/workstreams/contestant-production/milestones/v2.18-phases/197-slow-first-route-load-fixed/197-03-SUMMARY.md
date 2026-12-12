---
phase: 197-slow-first-route-load-fixed
plan: 03
subsystem: e2e-harness
tags: [e2e, probe, negative-control, cold-start, perf]
requires:
  - 197-01 (--vite-debug, --grep on e2e-run.sh)
provides:
  - tests/tests/specs/_probes/coldStartBurst.probe.spec.ts (@probe @cold-burst), the PERF-05 cold-start burst control
  - cold-burst attachment inline in results.json, plus the extraction command that writes <run>/cold-burst.json
affects: [197-04, 197-05, 197-06, 197-07]
tech-stack:
  added: []
  patterns: [per-leg latency probe judged against the suite's own budgets, Promise.allSettled waves]
key-files:
  created:
    - tests/tests/specs/_probes/coldStartBurst.probe.spec.ts
  modified:
    - tests/playwright.config.ts
decisions:
  - "Red rule per first-round leg: readyMs > the suite's budget for that wait (slowPage 10 s; post-submit redirect SIGN_IN_REDIRECT_TIMEOUT 30 s), or errored / never ready. Second-round legs are recorded but never make the probe red"
  - "Each readiness wait is capped at 2 x budget (a measurement window only); the probe's own test.setTimeout is derived from those caps plus TIMEOUTS.testMax"
  - "Goto legs resolve at waitUntil 'commit' (firstResponseMs) and then wait for the readiness test id within the remaining cap"
  - "admin-login readiness id: testIds.admin.login.forgotPassword (the only always-rendered admin.login id)"
metrics:
  duration: ~35 min wall
  completed: 2026-11-28
requirements: [PERF-05]
---

# Phase 197 Plan 03: Cold-start burst control Summary

`coldStartBurst.probe.spec.ts` is a `@probe @cold-burst` spec. It seeds the base dataset and the sign-in account through the API, opening no page. It then fires `COLD_BURST_CONTEXTS=K` concurrent first loads of five entry routes, each from a fresh browser context, in waves of K, and does this twice: a cold round and a warm round. Every leg is measured from its own goto or click against the budget the suite gives that same wait. The record is attached inline as `cold-burst`. One wrapper command runs it alone on a freshly cleaned dev server.

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | coldStartBurst probe spec and its PROBE_TEST_MATCH entry | c0f6f9107 |
| 2 | One wrapper run of the probe at K = 3 (instrument check) | none: green, no fix needed; the run dir is git-ignored |

## What was built

- **Entry routes (ENTRY_ROUTES):**
  - contestant-sign-in (`ContestantAppLoginEmail` → `login-email`)
  - sign-in-then-home, with three legs:
    - `form`: goto until `login-email` is visible (slowPage)
    - `redirect`: from `submit()` until `waitForURL(contestantHomeUrlRe(), { waitUntil: 'commit' })` resolves (SIGN_IN_REDIRECT_TIMEOUT)
    - `home-ready`: from that commit until `contestant-home-status` is visible (slowPage)
    - Typing the address and password happens between `form` and `redirect`, outside every timer.
  - voter-front (`Home` → `voter-home`)
  - voter-intro (`Intro` → `voter-intro`)
  - admin-login (`AdminAppLogin` → `admin-login-forgot-password`)
  - No results route is in the list.
- **Locale:** `DEFAULT_LOCALE` comes from `staticSettings.supportedLocales`, using the single `isDefault` entry. If there are zero or several, it throws. There is no locale literal and no fallback.
- **K:** validated as an integer from 1 to 5. Anything else throws, naming `COLD_BURST_CONTEXTS`. The default is 3.
- **Leg bookkeeping (`RouteRun`):**
  - Each leg is recorded exactly once.
  - An errored leg is recorded with readyMs null, overBudget true, and error `after <ms> ms: <first line, colour codes and query strings removed>`.
  - A leg that comes ready but over budget stops its route. The remaining legs are recorded as `not started: previous leg failed`.
  - A route whose promise rejects outside a leg (typing, for example) has its unrecorded legs filled in by `finish()`.
  - Waves are awaited with `Promise.allSettled`.
- **Timer starts:** every leg timer starts at line 145 (`start: number = now()`, the default parameter of `measure`), evaluated at the call. Immediately after it, `act` runs the goto (`gotoAct`, line 224 measures firstResponseMs) or `submit()`. For `home-ready`, the call is made right after the redirect commit resolves. All contexts and pages are created before the round's `t0` (line 342).
- **Output:** in a `finally`:
  - `test.info().attach('cold-burst', { body: JSON.stringify(record, null, 2), contentType: 'application/json' })` (body only, no path)
  - one stdout line per leg
  - close every context
  - After the finally, `expect(overBudget, message).toEqual([])` over the first-round legs. The message names route, leg, readyMs, budget and the second-round readyMs.
- **Teardown:** afterAll unregisters `TEST_CANDIDATE_EMAIL` and calls the `cleanup()` that `setupFromTemplate` returned. base.teardown.ts is not touched, and no prefix literal is copied.
- **playwright.config.ts:** only the PROBE_TEST_MATCH line changed, to `/(defaultTemplateResults|coldStartBurst)\.probe\.spec\.ts$/`.

### cold-burst extraction (verbatim, for plans 04 to 06)

```bash
node -e "const fs=require('fs');const d=process.argv[1];const r=JSON.parse(fs.readFileSync(d+'/results.json','utf8'));const out=[];const walk=s=>{for(const sp of s.specs??[])for(const t of sp.tests)for(const x of t.results)for(const a of x.attachments??[])if(a.name==='cold-burst'&&a.body)out.push(Buffer.from(a.body,'base64').toString());for(const c of s.suites??[])walk(c)};for(const s of r.suites)walk(s);if(out.length!==1){console.error('cold-burst attachments: '+out.length);process.exit(1)}fs.writeFileSync(d+'/cold-burst.json',out[0]);console.log('wrote '+d+'/cold-burst.json')" tests/e2e-runs/<dir>
```

## Verification

- `npx playwright test -c tests/playwright.config.ts --list --project _probes --grep @cold-burst` lists one test: `[_probes] › specs/_probes/coldStartBurst.probe.spec.ts › @probe cold-start burst › first loads of the entry routes stay within their budgets @probe @cold-burst`.
- Gate listing `npx playwright test -c tests/playwright.config.ts tests --grep-invert @probe --list`:
  - before: `Total: 750 tests in 140 files`
  - after: `Total: 750 tests in 140 files`
- Greps:
  - TIMEOUTS.slowPage, SIGN_IN_REDIRECT_TIMEOUT, isDefault, allSettled, finally and `attach('cold-burst'` each match.
  - The `'(en|fi|sv|da)'` locale literal does not match.
  - There is no `Results` route.
- eslint and prettier are clean on the spec, and `yarn typecheck:tests` is clean. Of `yarn lint:check`:
  - turbo lint, `eslint tests`, `typecheck:tests` and every `assert:*` step pass (the assert chain was re-run on its own: exit 0).
  - `yarn typecheck` fails only in `@openvaa/supabase#typecheck`: Deno cannot fetch `@supabase/supabase-js` from registry.npmjs.org through the proxy (`invalid peer certificate: UnknownIssuer`). This is environmental, and no Deno file is touched. `turbo run typecheck --filter='!@openvaa/supabase'`: 24/24 successful.

### Instrument run (K = 3, not evidence)

Exact command, as run:
```
cd /home/user/vaa-wt/p197 && git status --porcelain -- apps packages tests; flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p197 && echo "in-lock porcelain=[$(git status --porcelain -- apps packages tests)] head=$(git rev-parse --short HEAD) $(date -u +%FT%TZ)" && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && COLD_BURST_CONTEXTS=3 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/197-03-instrument --no-db-reset --no-watch --vite-debug --project _probes --grep @cold-burst'
```
- In-lock porcelain empty, HEAD c0f6f9107, started 2026-11-28T19:38:47Z. env-posture: `dirty_files=0`, `vite_debug=true`, `grep=@cold-burst`.
- wrapper-exit **0**, exit 0, no void marker, restore ok. results.json stats: expected 1, unexpected 0, flaky 0, so 1 test executed (28.1 s). `data-setup-base` did not run.
- cold-burst.json was written by the extraction command: `k: 3`, 7 legs per round, every leg with a numeric readyMs and error null.
- The base dataset was removed afterwards. The DB has 0 `test-e2e-base-%` candidates, 0 such elections, and 0 auth users `test-e2e-base-ca-aa-1@…`.
- stdout.log has no seed, teardown or test-id error.
- `node tests/scripts/e2e-timing.mjs tests/e2e-runs/197-03-instrument`: not void, vite:time lines 4927, crawl ended at 74 ms, deps changed 0, reloading 0, forced re-optimization 1, cold-reopen 0.

| Route:leg | Wave | First readyMs (firstResponse) | Second readyMs | Budget |
| --- | --- | --- | --- | --- |
| contestant-sign-in:ready | 1 | 1469 (1321) | 657 | 10000 |
| sign-in-then-home:form | 1 | 1390 (1293) | 694 | 10000 |
| sign-in-then-home:redirect | 1 | 2696 | 2451 | 30000 |
| sign-in-then-home:home-ready | 1 | 1154 | 1956 | 10000 |
| voter-front:ready | 1 | 301 (168) | 653 | 10000 |
| voter-intro:ready | 2 | 254 (107) | 279 | 10000 |
| admin-login:ready | 2 | 437 (161) | 261 | 10000 |

First datum for plan 04: at K = 3 on an otherwise idle box, the cold burst is **green**. The slowest first-round leg is the redirect at 2.7 s of 30 s. The contestant entry's first load (≈1.4 s) is about 2x its warm load. K = 3 alone does not provoke the defect here.

Test-count delta against the last full run: gate suite **0** (750 tests in 140 files before and after). There is +1 probe test outside the gate (`_probes`: 2 → 3). Title pins: none.

## Deviations from Plan

1. **[Orchestrator ruling] Lock substitution and wrapper form.** Every `flock "$HOME/.openvaa-e2e.lock"` in the plan was run as `flock -o "$HOME/.openvaa-e2e-v2.lock"`, because the old lock is permanently held by dockerd. The run also re-points the stack at this checkout inside the lock. The probe's header documents the v2 lock form instead of the plan's old path.
2. **[Rule 3] Context options.** Contexts are created with `browser.newContext({ ...devices['Desktop Chrome'], baseURL })`, as analytics-privacy.spec.ts does. A context made from the `browser` fixture does not inherit the project's `use`.
3. **admin-login readiness id.** `testIds.admin.login` holds only `forgotPassword` and `noPasswordYet`. `forgotPassword` is used.
4. **Task 2 has no commit:** the run was green and needed no fix, and run dirs are git-ignored.

## Known Stubs

None.

## Threat Flags

None. T-197-08: same template, prefixes and cleanup as data-setup-base, and the DB check above shows the data was removed. T-197-09: no results route. T-197-10: `@probe` tag, and the gate listing is unchanged.

## Orchestrator record

- REQUIREMENTS: PERF-05 is NOT complete with this plan (control instrument only). Do not tick it.
- STATE: plan 197-03 complete (2 tasks, 2 files). Decisions to add:
  - "coldStartBurst probe (`--project _probes --grep @cold-burst`, COLD_BURST_CONTEXTS=K 1..5) is the PERF-05 control; red = any first-round leg over its suite budget (slowPage / SIGN_IN_REDIRECT_TIMEOUT) or errored"
  - "K=3 instrument run on an idle box was green (max first-round leg: redirect 2.7 s / 30 s)"
- Metric: 197-03, ~35 min, 2 tasks, 2 files.
- ROADMAP: phase 197 plan progress 3/7.

## Self-Check: PASSED

- tests/tests/specs/_probes/coldStartBurst.probe.spec.ts: FOUND. tests/playwright.config.ts PROBE_TEST_MATCH contains coldStartBurst: FOUND.
- Commit c0f6f9107: FOUND. Run dir tests/e2e-runs/197-03-instrument with results.json and cold-burst.json: FOUND (git-ignored).
