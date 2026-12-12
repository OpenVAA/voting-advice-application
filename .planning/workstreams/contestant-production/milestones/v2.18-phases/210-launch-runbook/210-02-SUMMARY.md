---
phase: 210-launch-runbook
plan: 02
subsystem: infra
tags: [posthog, hogql, client-errors, exception, read-script, self-test]
status: complete

requires:
  - phase: 188
    provides: "infra/scripts/posthog-read.sh, its four modes, the loopback stand-in and the vitest that runs its self-test"
provides:
  - "posthog-read.sh --mode exception-count --probe <id> --since <utc> --until <utc>: one HogQL count of `$exception` events whose `properties.clientBuild` equals the probe, printed as `ph_exception_events=<n>`"
  - "two self-test cases (exception-count-prints-count, exception-count-sends-the-event-and-the-probe) and three vitest cases (missing probe names the flag and mode; refusal and usage line name the five modes; help names the new mode)"
affects: [210-03, 210-04, 210-05, 210-06]

actuals:
  tokens: 4157
  tasks: 2
  commits: 2
plan_head_before: d08309955349010678240aa0bc48a465e912921a
plan_head_after: 100e69d56288f9ce70d65f72ae2be10bafb8bcdf
requirements-addressed: [OPS-04]
requirements-completed: []

tech-stack:
  added: []
  patterns:
    - "a HogQL literal holding a dollar sign is written escaped (`'\\$exception'`) inside a double-quoted printf format, and the stand-in logs whether the literal reached the query text"

key-files:
  created: []
  modified:
    - infra/scripts/posthog-read.sh
    - infra/scripts/posthog-read.test.ts

key-decisions:
  - "exception-count filters on the top-level property `clientBuild` (the wire report's `build`, which toExceptionEvent sets and toPostHogBatchItem spreads into the event's properties), not a search inside `$exception_list`"
  - "The new query's first use is the sitting's read (plan 05/06): if the count stays 0, it is checked in the project's SQL editor before any conclusion, as the script's header asks of every new query"

patterns-established:
  - "A new posthog-read mode adds its arm to query_text, its print_counts line, a stand-in answer with a log marker, a prints-count and a sends-the-X self-test case, and its name to the required list of the vitest"

duration: 3min
completed: 2026-12-08
---

# Phase 210 Plan 02: posthog-read exception-count Summary

**`infra/scripts/posthog-read.sh --mode exception-count --probe <id> <window>` asks PostHog for the count of `$exception` events whose `clientBuild` property equals the probe and prints the one line `ph_exception_events=<n>`; the self-test proves through its loopback stand-in that the literal `$exception` and the probe reach the query text, and the mode is refused exactly as `probe-count` is when its probe is missing or quoted.**

## Performance

- **Started:** 2026-12-08T22:25:28Z
- **Completed:** 2026-12-08T22:28Z (host clock)
- **Tasks:** 2 of 2
- **Files:** 2 modified

## Accomplishments

- The query, as sent: `SELECT count() FROM events WHERE timestamp >= toDateTime('<since>', 'UTC') AND timestamp < toDateTime('<until>', 'UTC') AND event = '$exception' AND properties.clientBuild = '<probe>'`. The dollar sign is escaped in the `printf` format, so the shell never expands it; the probe has passed `^[A-Za-z0-9_-]{1,64}$` before it reaches the text.
- The stand-in answers a query holding `$exception` with `[2]` and logs `exception=yes|no` on every POST line beside `probe=` and `window=`. The case `exception-count-sends-the-event-and-the-probe` asserts the exact last log line `POST HogQLQuery auth=ok window=yes probe=yes exception=yes`.
- `every-mode-prints-named-lines-only` covers the new mode's output, and its streams join the `key-in-neither-stream` and `no-body-printed` checks.
- The header names five fixed questions, an `exception-count` row in the mode table (the table's column widened to fit it), the `--mode` and `--probe` lines (the `--probe` line says it is the client error record's `build`, forwarded as `clientBuild`), one usage example, and "the four event modes" for the window flags. `USAGE_LINE` and the unknown-mode refusal name the five modes.

## Task Commits

1. **Task 1: tracer, exception-count end to end against the stand-in** - `92d72d81a` (feat)
2. **Task 2: header, usage line, refusals** - `100e69d56` (feat)

## Red and green runs

Task 1, red (the two names added to the vitest's required list, the mode not yet in the script): `yarn test:unit:infra posthog-read; echo "vitest_exit=$?"` →

```
     × passes every case of its self-test 795ms
 FAIL  scripts/posthog-read.test.ts > posthog-read.sh > passes every case of its self-test
AssertionError: expected [ …(19) ] to include 'self_test exception-count-prints-coun…'
      Tests  1 failed | 4 passed (5)
vitest_exit=1
```

Task 1, green: `bash infra/scripts/posthog-read.sh --self-test` → `self_test exception-count-prints-count PASS`, `self_test exception-count-sends-the-event-and-the-probe PASS`, `self_test summary cases=21 failed=0`, `selftest_exit=0`; the vitest `Tests 5 passed (5)`, `vitest_exit=0`.
Mutant (a copy in the scratchpad with the escape removed, `event = '$exception'`): `exception-count-prints-count FAIL`, `exception-count-sends-the-event-and-the-probe FAIL`, `self_test summary cases=21 failed=3`. Tracer gate: the self-test re-run end to end green before Task 2 (`tracer_reverify_exit=0`).

Task 2, red (the three argument lists, the missing-probe message case, the unknown-mode and usage-line case and the help case added; the script as Task 1 left it): `yarn test:unit:infra posthog-read; echo "vitest_exit=$?"` →

```
     × names the five modes in its refusal of an unknown mode and in its usage line 12ms
     × describes five fixed questions in its help, exception-count and its line among them 16ms
AssertionError: expected 'posthog-read.sh: --mode must be setti…' to contain '--mode must be settings, probe-count,…'
AssertionError: expected '\nposthog-read.sh -- Ask the PostHog …' to contain 'one of five fixed questions'
      Tests  2 failed | 6 passed (8)
vitest_exit=1
```

The refusal cases (missing probe, quoted probe, missing window) were already green here: see deviation 1. Task 2, green: `Tests 8 passed (8)`, `vitest_exit=0`; self-test `cases=21 failed=0`, `selftest_exit=0`.

## Plan checks

| Check | Result |
|---|---|
| `bash infra/scripts/posthog-read.sh --self-test` | exit 0, 21 cases, 0 failed |
| `yarn test:unit:infra posthog-read` | exit 0, 8/8 |
| `TMPDIR=<scratchpad path, no trailing slash> yarn test:unit:infra` | exit 0, 28 files, 966/966 (963 at 210-01 plus the three new vitest cases) |
| `yarn assert:comment-hygiene` | exit 0, 0 violations |
| `bash -n infra/scripts/posthog-read.sh` | exit 0 |
| `yarn prettier --check infra/scripts/posthog-read.test.ts` | exit 0 (after `prettier --write` reflowed one `toMatch` line before the Task 2 commit); prettier has no parser for `.sh` |
| `yarn eslint infra/scripts/posthog-read.test.ts` | exit 0 |
| `yarn typecheck:tests` (run directly) | exit 2, the same 11 errors in the same 6 files as `deferred-items.md`; `infra/` is outside `tests/tsconfig.json`'s include, so this plan cannot change it |
| `yarn lint:check` | not run as a chain: it stops at the docs lint on the other agents' uncommitted `navigation.config.ts` (deferred); its links that reach these files (eslint on the test file, comment hygiene) are green above |
| Acceptance greps | `ph_exception_events` in the script 3 (>=2); `exception-count` in the test 14 (>=2); `one of five fixed questions` 1; `exception-count` in the script 13 (>=5); `USAGE_LINE=.*exception-count` 1 |
| shellcheck | not installed on this host |
| E2E | none: no served change (`infra/scripts/` only) |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] the probe guard applied to exception-count in Task 1, not Task 2**
- **Found during:** Task 1
- **Issue:** the tracer must admit `exception-count` in the mode `case` for the mode to run at all. Admitted without the probe requirement and pattern, an empty or quoted `--probe` would reach the HogQL text (T-210-06), and a red run of Task 2's refusal cases would send a real request to `https://eu.posthog.com` with the fake key, a hosted call the brief forbids.
- **Fix:** the one condition over both modes, with the message naming the mode given (`--probe is required for --mode $MODE`), landed in Task 1's commit. Task 2's red run is therefore red on the header, the usage line and the unknown-mode message only; its refusal cases were green from the start and are kept as regression cases.
- **Commit:** `92d72d81a`

**2. Scope additions within the plan's intent (no rule needed):** the unknown-mode refusal message names the five modes and has its own vitest case beside the usage line; the `--probe` option line says the probe is the client error record's `build`; the stand-in's log marker is asserted as the whole last log line, so the case fails if any of auth, window, probe or the literal `$exception` is missing.

## Operator decisions

None.

## Deferred Issues

None new. The two red gates logged by 210-01 (`test:unit:infra` with a trailing-slash `TMPDIR`; `typecheck:tests` with 11 `Buffer` errors) are unchanged by this plan.

## Notes for later plans

- **210-03 (infra README § Scripts):** the `scripts/posthog-read.sh` row still says "one of four fixed questions" (line 190 at `100e69d56`); 210-03's acceptance grep expects "five fixed questions" there.
- **210-04/05 (sitting):** the run form is `POSTHOG_PERSONAL_API_KEY=… infra/scripts/posthog-read.sh --project <digits> --mode exception-count --probe <id> --since <utc> --until <utc>`; output is exactly one line `ph_exception_events=<n>` on success, `ph_query_status=<n>` on a non-2xx answer or none (`000`), `ph_result=unexpected_shape` on another shape; exit 0, 1, or 2 for a usage error. The probe must match `^[A-Za-z0-9_-]{1,64}$` (a `probe-210-<12 letters>` fits) and must equal the posted client error record's `build`. The window is `[--since, --until)` in UTC.
- **The first use is the falsification (RESEARCH A2):** no PostHog has ever answered this query. If the count stays 0 after the poll budget, check `SELECT count() FROM events WHERE event = '$exception' AND properties.clientBuild = '<probe>'` in the project's SQL editor before concluding the event did not arrive; PostHog's error-tracking ingestion may store `$exception` differently.
- OPS-04 is not marked complete here: 210-07 closes it.

## Self-Check: PASSED

- Files: `infra/scripts/posthog-read.sh`, `infra/scripts/posthog-read.test.ts`: both FOUND.
- Commits `92d72d81a`, `100e69d56`: both FOUND as ancestors of HEAD; neither deletes a file.
- `git rev-list --count d08309955..100e69d56` = 2, the `commits:` above.
- No uncommitted change of this plan's files; the other agents' `apps/docs` changes were never staged (`git diff --cached --name-only` empty before each commit).
