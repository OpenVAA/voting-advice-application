---
phase: 207-portrait-caching-and-election-scale-load
plan: 07
subsystem: load-check
tags: [LOAD-05, k6, load-check, candidate, sign-in, autosave]
requires:
  - "207-04: the load template (load_ prefix, 20 Likert opinion questions, biography long text, motto)"
  - "207-05: load-accounts (ensure-project, create, teardown, drop-project, verify-clean) and the accounts file"
  - "207-06: infra/scripts/load-check/common.sh (K6_IMAGE, STAGING_URL, STAGING_SUPABASE_REF, LOCAL_BASE_RE, check_base_and_target, KEY_CHECK_JS)"
provides:
  - "infra/scripts/load-check/candidate-journey-shape.json: the measured requests of one candidate session (signIn, home, profile, profileAutosaves 3, profileSaves 2, questionsList, perMove { dataJsonPerMove 1, invalidatedDataJsonPerMove 1, requests, supabaseReads [], saves [upsert_answers] })"
  - "infra/scripts/load-check/candidate-journey.js: the k6 candidate session at stepped arrival rates in sessions per minute"
  - "infra/scripts/load-check/candidate-load-check.sh: the guarded wrapper on common.sh, with --self-test (34 cases)"
  - "figure.mjs: computeCandidateFigure, candidateFigureLines (selected by load_check.kind == candidate)"
  - "common.sh: LOCAL_SUPABASE_ORIGIN"
  - "README: 'The candidate load test', with the local and the staging command sequences (SC5)"
affects: [207-08, 207-09, 210]
tech-stack:
  added: []
  patterns:
    - "a k6 journey read from a measured shape file rather than a replayed trace, so per-session ids, versions and tokens are filled in at run time"
    - "a form-action sign-in from k6 sends Accept: text/html to get the action's 303"
key-files:
  created:
    - infra/scripts/load-check/candidate-journey-shape.json
    - infra/scripts/load-check/candidate-journey.js
    - infra/scripts/load-check/candidate-load-check.sh
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-07-measure-shape.mjs
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-07-shape.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-07-local-dry-run.md
    - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/207-OPERATOR-DECISIONS.md
  modified:
    - infra/scripts/load-check/figure.mjs
    - infra/scripts/load-check/common.sh
    - infra/scripts/load-check.test.ts
    - infra/scripts/load-check/README.md
    - .gitignore
decisions:
  - "207-07: the candidate journey is hand-written and its per-move requests come from the measured shape file (one invalidated __data.json and one upsert_answers per move; no Supabase read)"
  - "207-07: defaults Q=20, think 15 s, K=3 autosaves 1-3 s apart, profile Save as two writes; thresholds sign-in p95 < 2000 ms, save and page p95 < 1000 ms, errors < 1 %, sign-ins >= 99 %, no changed save, no dropped session"
  - "207-07: staging steps 5,10,25,50,75 with --max-rate 75; the launch-day assumptions (5,000 candidates, 20 % in the first hour, peak 3x = 50/min) are written to load_check and printed with the figure"
  - "207-07: k6 never calls /auth/v1/; sign-in goes through the frontend form with Origin and Accept: text/html; the version is read once with get_entity_user_data and chained from every reply"
  - "207-07: one account per session; the wrapper refuses an accounts file shorter than the sessions the steps start"
  - "207-07: the run aborts on page or save errors above 5 % for a minute, not on refused sign-ins (operator decision 207-07-A)"
metrics:
  duration: "about 45 min"
  completed: 2026-12-06
  tasks: 3
  files: 12
---

# Phase 207 Plan 07: The candidate load test Summary

The candidate load test is a guarded, repeatable command: `candidate-load-check.sh` runs a k6 session per candidate
(form sign-in through the frontend, the protected home, the profile with three autosaves and its Save, then question
moves of the measured shape, every write chained from the previous reply's version) at stepped sign-ins per minute,
and prints the figure in sessions per minute beside the launch-day assumptions. It ran end to end on the local stack:
every sign-in 303, every save 200, no `changed` save, the measured per-move shape seen by k6.

## Decisions recorded (from the plan)

- The journey is hand-written; its per-move shape is the measured one, read from `candidate-journey-shape.json`.
- Defaults (all arguments, written to `load_check`): Q = 20 question moves, think 15 s a move, K = 3 autosave writes
  1-3 s apart, the profile's Save once (measured as two writes). Thresholds per step: sign-in p95 < 2000 ms, save p95
  < 1000 ms, page and `__data.json` p95 < 1000 ms, `http_req_failed` < 1 %, sign-in success ≥ 99 %, no dropped
  session (and no `changed` save). The figure is the highest step that met all of them with every step below it.
- Staging steps `5,10,25,50,75`, `--max-rate 75`: the assumed peak of 50/min lies inside the range, and the first step
  sits under the likely hosted sign-in budget (6/min). VUs are sized from the session length
  (`rate × session seconds / 60 × 1.5`).
- Save and page p95 cover signed-in sessions only (a session whose sign-in failed sends nothing after it), with
  `signed_in_sessions=<n>` per step.
- k6 never calls `/auth/v1/`; a refused sign-in answers 400 for every cause, so session 1 classifies failures from
  the frontend log (`Contestant sign-in failed:`).
- The local dry run cannot reveal the hosted Auth rate limit and makes no capacity claim.

## Tasks

| Task | Commits | What |
|---|---|---|
| 1 | `fe223f536` | Measured the request shape in Chromium (cold and warm walks, warm used) and committed `candidate-journey-shape.json`, the measuring script and `evidence/207-07-shape.md` |
| 2 | `dfb812296` (red), `8b653a31e` (green) | `candidate-journey.js`, `candidate-load-check.sh`, the candidate figure, `LOCAL_SUPABASE_ORIGIN` in `common.sh`, tests, README section, `.gitignore` |
| 3 | `650f461ac` (fix), `09d372795` (evidence) | Local dry run; the sign-in `Accept: text/html` fix it found |

## Measured shape (Task 1)

Per question move: **1 `__data.json`, with `x-sveltekit-invalidated=0001100`** (Phase 199's entity refresh, once per
move and the move's only `__data.json`: the question page has no server load), **0 without it, 0 Supabase reads, 1
`upsert_answers`**. Sign-in page: 1 document + 5 anonymous reads; sign-in: 1 form post; home: 2 invalidated
`__data.json` + the 5 reads as the user; profile: 2 `__data.json` + `get_entity_notices`, 3 autosave writes, 2 writes
on Save; questions overview: 1 `__data.json`. The browser never calls `get_entity_user_data` (the version arrives
inside a `__data.json`), so k6 reads it once a session. Relay posts (`/api/usage`) are not sent. The measurement
project was torn down (`clean_users=0`, `clean_candidates=0`, `clean_project=0`; `projects where id=<L>` → 0).

## Red run (Task 2)

`yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` before the implementation:
**16 failed | 48 passed** (the candidate self-test, the common.sh reuse, the secrets-by-name check, the unknown flag,
four candidate figure cases, six static script cases, two README cases). Green after `8b653a31e`: 64 passed.

## Local dry run (Task 3)

Password run, `--steps 2,4 --step-seconds 60 --questions 5 --think-seconds 5`, 60 accounts on 100 candidates:

```text
k6_exit=0
step=1 rate_per_min=2 signed_in_sessions=2 signin_p95_ms=116.8 save_p95_ms=16.7 page_p95_ms=69.3 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
step=2 rate_per_min=4 signed_in_sessions=5 signin_p95_ms=117.7 save_p95_ms=10.9 page_p95_ms=63.1 signin_success=1.0000 error_rate=0.0000 save_changed=0 dropped=0 met=yes
figure_sessions_per_minute=4
```

Per session: 1 sign-in, 12 reads, 10 `__data.json` (5 of them the 5 moves' one each), 10 saves; 238 requests, 0
failed. `--first-sign-in` (10 link-token accounts, `--steps 2 --step-seconds 30`): `k6_exit=0`, `signin_success=1.0000`,
the same per-session counts. Frontend log: 0 `Contestant sign-in failed:` lines from the runs. RESEARCH A2 (cookie
`base64-` format) and A10 (`Origin: http://host.docker.internal:<port>` passes under the dev server) are confirmed.
Teardown: `accounts_removed=70`, 235 rows, `project_dropped=1`, verify-clean 0/0/0, psql 0/0/0; scratch removed;
`git status --porcelain` empty. Full record: `evidence/207-07-local-dry-run.md`.

## Checks

| Check | Result |
|---|---|
| `infra/scripts/load-check/candidate-load-check.sh --self-test` | exit 0, 34 cases, 0 failed |
| `infra/scripts/load-check.sh --self-test` | exit 0, 34 cases, 0 failed (unchanged) |
| `yarn vitest run --config infra/vitest.config.ts infra/scripts/load-check.test.ts` | 64 passed |
| `yarn test:unit:infra` | 28 files, 963 passed |
| `yarn assert:comment-hygiene` | 0 violations |
| `yarn lint:check` | exit 0 |
| prettier on every touched file | clean |
| `k6 inspect` of `candidate-journey.js` in the pinned image | parses; two scenarios as configured |
| acceptance greps | `common.sh` in the wrapper ≥ 1, `sha256:` 0; `console.log`/JWT/`sb_` literals in the script 0; `/auth/v1/` 1 (refused list); `invalidated` ≥ 1; `figure_sessions_per_minute` in figure.mjs ≥ 1; the staging command in README ≥ 1; UUIDs in the shape file 0; `sb_` keys in the dry-run evidence 0 |

## E2E

No E2E run (plan text, phase convention): no served change. The plan touches `infra/scripts/load-check/`,
`.gitignore` and the phase's evidence only; no E2E project drives them, and no dev-seed template or frontend file
changed. Project test-count deltas against the 1017 reference (973 at `209-full-2` + 43 from phase 206 + 1 from
207-02): **+0 everywhere**, no title changes. Phase 207 cumulative: 207-01 +0, 207-06 +0, 207-03 +0, 207-04 +0,
207-05 +0, 207-02 +1, 207-07 +0.

## Deviations from Plan

1. **[Rule 1 - Bug] The sign-in answered 200, not 303** (found in Task 3). k6 sends no `Accept`, and SvelteKit
   negotiates `*/*` toward the JSON reply an enhanced form receives. The sign-in posts now send `Accept: text/html`, as
   a browser without script does; documented in the script and the README. Commit `650f461ac`.
2. **Measured candidates' answers emptied for the measurement.** The `load` template seeds every candidate with
   answers, so the questions overview offers no Start and the profile Save leads home. The three measurement
   candidates' `answers` were set to `{}` locally to walk the launch-day path (an unanswered candidate). The k6 session
   does not depend on it (it writes over existing answers with `p_overwrite: false`).
3. **`get_entity_user_data` once a session** (allowed by the plan): the browser makes no such call, so the session
   sends one request more than a browser; recorded in the shape evidence and the README.
4. **Extra wrapper refusals and self-test cases** beyond the plan's list: `not-an-accounts-file-refused`,
   `too-few-accounts-refused`, `more-questions-than-the-accounts-file-refused`,
   `first-sign-in-without-link-tokens-refused`, `key-missing-is-refused`, `key-named-without-value`,
   `secrets-kept-off-command-line-and-output`, `password-sign-in-by-default`, `valid-run-prints-figure-and-assumptions`.
   The voter wrapper's journey-file cases do not apply (no journey file).
5. **The figure line carries `save_changed=<n>`** between `error_rate` and `dropped`, and a changed save fails the
   step; the summary also prints `figure_meets_assumed_peak=yes|no` and `session_*` lines.
6. **Steps overlap, abort only on page and save errors, one account per session**: logged as operator decisions
   207-07-A, B and C in `207-OPERATOR-DECISIONS.md` (new file).
7. **`summaryTrendStats` includes `count`** so the per-kind, per-step request counts are in the summary; **`--quiet`**
   on `k6 run` so a 25-minute staging run does not print a progress line a second.
8. **The README's local block** uses `--count 60`, the dev server backgrounded with its log in `$S`, and the
   `Contestant sign-in failed:` count; the plan's sequence otherwise ran as written. The README avoids planning
   references (comment hygiene), so the shape evidence is cited as "see phase 207".

## Operator decisions

Three, all in `207-OPERATOR-DECISIONS.md`: 207-07-A (abort on page/save errors only), 207-07-B (steps overlap by a
session's length), 207-07-C (one account per session; short accounts file refused).

## Notes for later plans

- **207-08/09 (staging session 1):** the command is the README's staging block. 830 accounts cover the default steps;
  `load-accounts create --count 5000` is more than enough. Staging needs the frontend to serve the load project
  (`PUBLIC_PROJECT_ID` override) or the served variant; the run reads the frontend log for `Contestant sign-in
  failed:` to tell the Auth throttle from other refusals. The `.0`/`.1` cookie chunk path is coded but was not
  exercised locally; a staging token decides it, and a failed decode shows as `signin_success` near 0 with
  `error_rate` near 0 (as the JSON-200 case did).
- **Session length:** at the defaults a session lasts about 5.5 minutes, so a 5-step run with 300 s steps takes
  roughly 25 minutes plus the last step's tail (up to `gracefulStop`, twice the session estimate).
- The `load` template's seeded answers mean a staging session writes over existing answers; it does not change the
  request count per move.
- LOAD-05 stays unchecked: the load test is measured on staging in 207-08/09.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register. T-207-18 (target and Supabase origin refusals, including another ref: self-tests),
T-207-19 (`KEY_CHECK_JS`), T-207-20 (password and key by name only, token decoded in memory, bodies discarded but the
two version replies, no `console.log`, `name` tags of path templates keep ids and link tokens out of the summary), and
T-207-21 (accounts inside the repo refused, `.gitignore` lines, scratch removed) are mitigated; T-207-22 accepted.

## Self-Check: PASSED

- Files present: `infra/scripts/load-check/candidate-journey-shape.json`, `candidate-journey.js`,
  `candidate-load-check.sh`, `figure.mjs`, `common.sh`, `README.md`, `infra/scripts/load-check.test.ts`, `.gitignore`,
  `evidence/207-07-measure-shape.mjs`, `evidence/207-07-shape.md`, `evidence/207-07-local-dry-run.md`,
  `207-OPERATOR-DECISIONS.md`.
- Commits in `git log`: `fe223f536`, `dfb812296`, `8b653a31e`, `650f461ac`, `09d372795`.
