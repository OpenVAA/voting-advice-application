---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 14
subsystem: infra (load check)
tags: [load-check, k6, multi-project, host-mode, INFRA-05]
requires:
  - apps/supabase/supabase/tests/fixtures/frontend-host-mode.psql (272-05)
provides:
  - "infra/scripts/load-check.sh: repeated --journey <file>[@<weight>], --base-url, --confirm-target; local tenant bases http://<label>.localhost:<port> with --add-host <label>.localhost:host-gateway"
  - "infra/scripts/load-check/scenarios.js: journeyRates, multiJourneyScenarios, vusForJourney"
  - "infra/scripts/load-check/journey.js: journeySupabaseOrigin"
  - "figure.mjs: host=<h> step=<i> rate_per_min=<r> page_p95_ms=<x> error_rate=<e> lines after today's lines"
  - "local-multi-journey-a.json / -b.json: the multi-project scenario's local fixture"
affects: [272-15, 272-16]
tech-stack:
  added: []
  patterns: ["one constant-arrival-rate scenario per journey and step, so k6's scenario-only dropped_iterations tag stays per step", "a fractional per-journey rate kept exact with a timeUnit of several minutes"]
key-files:
  created:
    - infra/scripts/load-check/scenarios.js
    - infra/scripts/load-check/local-multi-journey-a.json
    - infra/scripts/load-check/local-multi-journey-b.json
  modified:
    - infra/scripts/load-check.sh
    - infra/scripts/load-check/common.sh
    - infra/scripts/load-check/journey.js
    - infra/scripts/load-check/voter-journey.js
    - infra/scripts/load-check/figure.mjs
    - infra/scripts/load-check/README.md
    - infra/scripts/load-check.test.ts
decisions:
  - "One constant-arrival-rate scenario per journey AND step (step_<i>_journey_<n>), not one ramping-arrival-rate per journey: k6 tags dropped_iterations with the scenario alone, so a scenario spanning steps would lose the per-step dropped count a step's met reads"
  - "The host tag is the base URL's host with its port (t-a.localhost:5173); k6 2.4.0 accepts the colon in a threshold tag value (probed)"
  - "Per-host thresholds are observe-only (page p95 < 3600000, error rate <= 1): they keep the sub-metrics in the summary and never fail a run; per-host values enter neither met nor the figure"
  - "The cross-journey one-Supabase-host rule is checked by the wrapper only; k6 re-checks each journey against its own admitted origin (voter-journey.js's pinned journey.js import line is unchanged)"
  - "LOCAL_TENANT_BASE_RE lives in common.sh but only load-check.sh admits it; candidate-load-check.sh is unchanged and still refuses *.localhost"
  - "The local journeys are rebased onto the two existing local projects (default ...0001 for t-a, the E2E suite's ...00e2 for t-b) rather than new seeded projects"
metrics:
  duration: ~50 min
  completed: 2026-12-21
  tasks: 3
  files: 10
---

# Phase 272 Plan 14: The multi-project load check Summary

The voter load check now takes several journeys on several hosts and runs them together as one multi-project scenario. `--journey <file>[@<weight>]`, `--base-url` and `--confirm-target` may each be repeated. Each step's rate is shared among the journeys by weight, and every request is tagged with its journey's host. `figure.mjs` prints today's lines over every journey, then one `host=… step=…` line per host and step. A local tenant base `http://<label>.localhost:<port>` is admitted, and k6 starts with `--add-host <label>.localhost:host-gateway` for each one. One local dry run against two tenants of a host-mode dev server is recorded below.

## Answers applied

All ★. Q13 ★ (repeated journeys, bases and confirms, one scenario per journey tagged `host`, per-host lines, one shared Supabase host, `candidate-load-check.sh` unchanged). Q20 ★: no hosted run was made; the hosted multi-project run is documented as an operator step.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | Repeated journeys and bases, and their refusals | `a82d44103` feat(272-14): the load check takes several journeys on several hosts |
| 2 | Scenarios per journey, per-host figures, local journeys, README | `12fad122a` feat(272-14): a multi-project load scenario with per-host figures |
| 3 | Local multi-project dry run (README correction) | `6a46785e3` docs(272-14): the multi-project load scenario's local run |

## What was built

**Arguments and refusals** (`load-check.sh`, `common.sh`):

- `--journey`, `--base-url` and `--confirm-target` are collected in order.
- With one base URL, its single confirm is paired as before. With several, the n-th confirm pairs with the n-th https base URL, and local bases take none.
- Each refusal below exits 2 with a message naming the argument:
  - a missing or mismatched confirm;
  - more confirms than https bases;
  - a base URL given twice;
  - a weight that is 0, fractional, empty or negative;
  - a journey whose base is not one of the base URLs (message: `--journey <spec>: the journey base is not one of the base URLs`);
  - journeys that ask two Supabase hosts between them;
  - every existing journey refusal, applied per journey with `--journey <spec>:` in front of the reason.
- A local tenant base is one lower-case label under `localhost` on any port. Two labels, upper case, a leading `-` and a missing port are refused.
- Its admitted Supabase origin is the local API, `http://host.docker.internal:54321`.
- The docker call is built as an array.
  - **One journey on one base:** the same arguments in the same order as before. A `*.localhost` base adds its own `--add-host`, and a weight on the single journey is ignored.
  - **Several journeys:** each journey file is mounted at `/journey/<n>.json`, and `-e JOURNEYS=<json>` is passed. That JSON holds `{file, weight, host, base, supabaseOrigin}` for each journey: paths and settings only, no journey content. `BASE_URL`, `JOURNEY` and `SUPABASE_ORIGIN` are not passed. The key is passed exactly as before.
- The header doc covers the usage, the refusals, the `*.localhost` base with its `--add-host` and the `0.0.0.0` rule.

**k6 side:**

- `scenarios.js` is new and pure (it imports nothing, so it runs in Node and in k6). It defines:
  - `journeyRates`, which gives each journey rate × weight ÷ (sum of weights) at each step;
  - `multiJourneyScenarios`, which builds the `step_<i>_journey_<n>` scenarios. Each is tagged `{step, host}` and carries `env: {JOURNEY_INDEX}`. Fractional rates stay exact: with weights 1,1 at step 1 the scenario runs 1 journey per `2m`. Each scenario gets a `count<1` dropped threshold, and each host and step gets observe-only thresholds;
  - `vusForJourney`, the single path's VU formula, now shared.
- `voter-journey.js` takes the multi path when `JOURNEYS` is set:
  - it reads each journey file and checks it with `journeyProblem` against its own base;
  - each journey posts its relay batches to its own base;
  - the per-step thresholds are today's;
  - `load_check.hosts` is written to the summary for a multi run only.

  The single path's code is kept as it was, and every existing text pin still passes.
- `figure.mjs`:
  - A step's `dropped` is now the sum over `step_<i>` and `step_<i>_journey_<n>`.
  - When the summary has `load_check.hosts`, host lines follow today's lines, in base-URL order. A rate prints with at most 3 decimals, and a missing value prints `none`.
  - A one-journey summary prints exactly today's output.
- `journey.js`: `journeySupabaseOrigin` (new).

**Fixtures and docs:**

- `local-multi-journey-a.json` (t-a.localhost:5173, project `…0001`) and `-b.json` (t-b.localhost:5173, project `…00e2`) were rebased from `local-journey.json`. Each holds `/` (page), `/api/health` (asset) and two data reads, `app_settings` and `elections`, both on `project_id=eq.<own id>`.
- `README.md` has a new section, "A multi-project run": the arguments, the weights, the per-host lines, the local dry run's setup and restore, and the hosted run as an operator step. The refusal paragraph now names the `*.localhost` base.

## Verification

**Red first:**

- **Task 1:**
  - Self-test: 16 of the 61 cases FAIL before the change (`self_test summary cases=61 failed=16`).
  - Unit: 5 failed / 101 passed. They were the existing self-test case (it now saw FAIL lines), the new multi case and 3 weight cases.
  - Not red, because the old code refused every `*.localhost` base anyway: the 4 `refuses the local tenant base` unit cases and the self-test cases `two-label-localhost-base-is-refused` and `upper-case-localhost-base-is-refused`. They guard against admitting too much and were not tightened.
- **Task 2:** the suite could not load at all, because `./load-check/scenarios.js` did not exist ("no tests", 1 failed file). After the implementation, 2 cases were still red: the existing pin on the `journey.js` import line and the README section. I fixed the cause in each case and did not change the pinned test.

**Green:**

- `yarn test:unit:infra load-check`: 123/123.
- `infra/scripts/load-check.sh --self-test`: `cases=62 failed=0` (it was 40 before; 22 cases are new).
- `bash -n`: ok.
- `candidate-load-check.sh --self-test`: 36/36 (unchanged).
- `yarn test:unit` (DENO_CERT set): exit 0. 27/27 turbo tasks, tests workspace 721, infra 1149.
- `yarn lint:check`: exit 0. A first run caught a comment-hygiene rule-2 break in the voter-journey.js header (one doc entry wrapped over four lines); I joined it into one line.
- `yarn format:check`: exit 0.

**k6 probe (local, no network target):** with the pinned image, a threshold on `iterations{step:1,host:t-a.localhost:5173}` collected values. So a colon in a tag value works, as do the scenario-level `env` and `timeUnit: '2m'`.

**Task 3, the local dry run:**

- **Before:** `tenant_zone` = `NULL` (recorded), 0 `project_domains` rows, helper absent. No Playwright or e2e-run process, and port 5173 free.
- **Setup:**
  1. Installed `frontend-host-mode.psql`.
  2. Set `tenant_zone = 'localhost'`.
  3. Ran `test_project_subdomain_set` twice, giving `t-a.localhost` (project `…0001`) and `t-b.localhost` (project `…00e2`), both primary and verified.
  4. Checked `project_for_host` for each, and each answered its project.
- **Dev server:** `PROJECT_RESOLUTION=host DEPLOYMENT_HOSTS=admin.localhost ANALYTICS_PROVIDER=log __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal FRONTEND_PORT=5173 yarn workspace @openvaa/frontend dev --host 0.0.0.0`.
  - Bind (`ss` is not installed here, so I used `lsof -iTCP:5173 -sTCP:LISTEN`): `MainThrea 10349 root 22u IPv4 … TCP *:5173 (LISTEN)`, i.e. `0.0.0.0`.
  - Warm-up curls with `--resolve`: t-a 200, t-b 200, admin 404 (the central host serves no voter page).
- **Command (the plan's, verbatim):** `infra/scripts/load-check.sh --base-url http://t-a.localhost:5173 --base-url http://t-b.localhost:5173 --journey infra/scripts/load-check/local-multi-journey-a.json@1 --journey infra/scripts/load-check/local-multi-journey-b.json@1 --steps 2 --step-seconds 30 --max-rate 5 --no-relay --out tmp/272-14-multi`, with the local publishable key in the environment. Wrapper exit 0. Printed:

  ```text
  k6_exit=0
  step=1 rate_per_min=2 page_p95_ms=89.2 relay_p95_ms=none error_rate=0.0000 dropped=0 met=no
  figure_journeys_per_minute=none
  figure_step=none
  bytes_received_per_journey=240580
  storage_bytes_per_journey=none
  host=t-a.localhost:5173 step=1 rate_per_min=1 page_p95_ms=89.2 error_rate=0.0000
  host=t-b.localhost:5173 step=1 rate_per_min=1 page_p95_ms=88.9 error_rate=0.0000
  ```

  - `met=no` and a figure of `none` are what `--no-relay` produces.
  - The summary holds `http_reqs` 8, 2 iterations, `http_req_failed{step:1,host:t-a…}` fails 4 / passes 0 and the same for t-b, and every dropped count is 0.
  - The dev server log has `"project":"00000000-0000-0000-0000-0000000000e2"` lines for the t-b requests, so host resolution sent t-b to its own project. Those lines are `A DataProvider returned an invalid result` (reason `empty`): the suite's project holds no election between runs, and the page still answers 200.
- **A3, settled: it holds.** With the dev server bound to `0.0.0.0`, Docker's `--add-host <label>.localhost:host-gateway` makes k6 2.4.0 reach the dev server on that name, and every request to both tenants succeeded. No `Host` header fallback was needed, so there is no fallback commit.
- **Restore:**
  1. Killed the dev server (vite 10349, yarn 10312, 10267; only those I started).
  2. Deleted the subdomain rows (`DELETE 2`).
  3. Restored the recorded zone (`UPDATE 1`).
  4. Dropped the helper (`DROP FUNCTION`).

  After: `tenant_zone` = NULL, 0 `*.localhost` rows, 0 helper functions, nothing listening on 5173.
- `tmp/272-14-multi/summary.json` exists. `tmp/` is gitignored (`.gitignore:118`), and `git status --porcelain -- tmp` is empty.
- **README correction:** it now says a tenant name needs no allowed-host entry, that `--steps 2` is one step shared by the two tenants, and that the suite project's empty pages still answer 200.

**E2E:** none. Nothing this plan changed is driven by a spec: the load check is not in the Playwright suite. The project test-count deltas are 0 and the title pins are unchanged.

## Deviations from Plan

**1. [Rule 1 - Correctness] One scenario per journey and step instead of one `ramping-arrival-rate` scenario per journey**
- **Found during:** Task 2 design.
- **Issue:** k6 tags `dropped_iterations` only with the scenario name (the code already notes this). A scenario that spans every step therefore cannot give a per-step dropped count. The step lines' `dropped` and `met`, and so the figure, would silently read 0 drops.
- **Fix:** each journey gets one `constant-arrival-rate` scenario per step, `step_<i>_journey_<n>`, tagged `{step, host}`, in the same shape as today's per-step scenarios. Rate × weight ÷ sum and the host tag are as the plan says. The builder test checks rates 3,6 and 1,2 for weights 3,1 at steps 4,8.
- **Commit:** `12fad122a`.

**2. [Rule 3] New file `infra/scripts/load-check/scenarios.js`** (not in `files_modified`). The plan's test needs a pure builder that Node can import, and `voter-journey.js` imports `k6/http`.

**3. [Rule 3] `journey.js` gained `journeySupabaseOrigin`** (not in `files_modified`). The wrapper's cross-journey check needs it.

**4. The refusal text and the usage line changed for single runs.** `--base-url must be …` now also names `http://<label>.localhost:<port>`, and the usage line shows the repeated flags and the `@<weight>` form. Every unit test and self-test case passes unchanged; they match on the `--base-url must be` prefix. A valid single run's k6 invocation and printed lines are byte-identical to before.

**5. The k6 side does not re-check the one-Supabase-host rule across journeys.** It is checked by the wrapper only. Importing a third name from `journey.js` would have broken an existing text pin. Each journey is still re-checked in k6 against its own admitted origin, and for local bases that origin is fixed.

**6. The journeys were rebased onto the two existing local projects (recorded, as the plan allows).** No new project was created or seeded.

## Decisions for operator review

- Deviation 1 (scenario shape). If one `ramping-arrival-rate` per journey is wanted anyway, the per-step `dropped` would have to be dropped from `met` in a multi run.
- A multi run with one https base and one local base is admitted at the argument level, as the plan required. Such a pair can only run with page-only journeys, because the local base admits only the local Supabase API and the journeys must share one Supabase host.
- Two journeys may share a base. Their host line then sums both journeys' rates.

## For the next plans

- **272-15 (docs and skills):**
  - The README section is in place: `infra/scripts/load-check/README.md` § "A multi-project run".
  - The hosted multi-project run is an operator touchpoint (Q20). It needs one journey recorded per tenant host with `journey-from-trace.mjs --base <origin>`, and each https base typed again in its own `--confirm-target`.
  - Proposed CLAUDE.md text, for the orchestrator (one sentence, e.g. under § Deployment or the infra notes): "The voter load check (`infra/scripts/load-check.sh`) takes repeated `--journey <file>[@<weight>]`, `--base-url` and `--confirm-target` for a multi-project run, prints `host=<h> step=<i> …` lines per host, and admits local tenant bases `http://<label>.localhost:<port>` against a host-mode dev server bound to `0.0.0.0`."
- **272-16 (close):**
  - Nothing to run for this plan in the closing E2E set.
  - INFRA-05 (iii) is covered locally: this SUMMARY's dry run. The hosted multi-project load run goes on the operator list.
  - The local stack was left as found: `tenant_zone` NULL, no `*.localhost` rows, helper dropped, port 5173 free.
- **Anyone repeating the dry run:**
  - `ss` is not installed on this box; use `lsof -iTCP:5173 -sTCP:LISTEN -P -n`.
  - The e2e project `…00e2` exists only after an E2E run.
  - `--steps 2` gives each tenant 1 journey per minute. A 30 s step therefore makes one journey per tenant, which is enough to prove reachability but not to measure anything.

## Threat model

- T-272-42 (load on an unconfirmed host): mitigated. Every https base needs its own confirm in order, and extra confirms are refused. Self-test cases `multi-second-https-base-without-confirm-is-refused`, `multi-confirm-of-another-https-base-is-refused` and `multi-extra-confirm-is-refused`.
- T-272-43 (key on the command line): mitigated. The key is passed only through the environment, as before. Self-test `multi-command-line-holds-no-journey-text-or-key`.
- T-272-44 (a second Supabase project, or auth endpoints): mitigated. One Supabase host is shared by all journeys, and every journey refusal applies per journey. Self-test cases `multi-journeys-on-two-supabase-hosts-are-refused` and `multi-second-journey-refusal-applies`.
- No new surface beyond the register: the `*.localhost` base is local-only and maps to the Docker host's gateway.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: infra/scripts/load-check/scenarios.js, local-multi-journey-a.json, local-multi-journey-b.json, load-check.sh, figure.mjs, voter-journey.js, README.md, load-check.test.ts
- FOUND: commits a82d44103, 12fad122a, 6a46785e3
- FOUND: tmp/272-14-multi/summary.json (untracked, gitignored)
