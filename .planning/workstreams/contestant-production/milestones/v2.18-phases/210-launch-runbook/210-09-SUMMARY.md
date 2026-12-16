---
phase: 210-launch-runbook
plan: 09
subsystem: operations
tags: [launch-runbook, sitting-script, posthog, gap-closure, ops-04, sc2]
status: complete

requires:
  - phase: 210-07
    provides: "the rehearsal's record (PROBE=probe-210-xmdoiypmuatv, step3_date, CLIENT_ERROR_POST=204, CW_CLIENT_ERRORS=1), 210-VERIFICATION.md's SC2 PostHog gap and decision 210-07-B"
provides:
  - "evidence/210-session.sh part exception-count (step 12): one posthog-read.sh --mode exception-count read of the record's probe over [step3_date - 60 s, step3_date + 3600 s), unattended from the secrets file or attended"
  - "evidence/210-session-selftest.sh: rec_rehearsed and four exception-count scenarios (ALL 42 SCENARIOS PASSED (468 checks))"
  - "evidence/210-session-guide.md § The PostHog read (step 12)"
  - "evidence/210-09-posthog-read.md: PH_OUTCOME=read, PH_READ_BY=orchestrator"
  - "evidence/210-session-record.txt: the part's three runs, the last PH_EXCEPTION_EVENTS=1"
  - "evidence/210-session.md § Part 4: the rehearsal's client error in PostHog (SC2)"
  - "the todo 2026-12-11-210-staging-posthog-exception-count-not-read.md resolved and moved to completed/"
affects: [plan-210-10, phase-210-verification, ops-04]

actuals:
  tokens: 5300
  tasks: 3
  commits: 8 # measured from the ledger; 3 are this plan's, 5 are plan 210-08's, made between Task 1 and Task 2
plan_head_before: dc8b99c3bfc340a438a80d20d16f4dd4fbe7a90e
plan_head_after: 2c672922d9639b6d27b660395197eb8c87dda3c6
requirements-addressed: [OPS-04]
requirements-completed: []

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-09-posthog-read.md
  modified:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-guide.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-record.txt
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
    - .planning/todos/completed/2026-12-11-210-staging-posthog-exception-count-not-read.md (moved from pending/)

decisions:
  - "Step 12 pairs the record's last PROBE with the last step3_date before it and the first CLIENT_ERROR_POST after it in one pass (rehearsal_probe_lines), so a later aborted step 3 cannot mis-pair the probe with another run's time"
  - "The database derivation (Management API pooler lookup, PG* defaults) runs for the rehearsal part only, in derive_database; the exception-count part makes no database or Management API call under the staging secrets file"

metrics:
  started: 2026-12-11T13:00:24Z
  completed: 2026-12-11T15:24:56Z
  duration: "about 2 h 25 min by the commit clock from the ledger commit to Task 3, most of it the wait at Task 2 for the operator's key"
---

# Phase 210 Plan 09: The rehearsal's client error counted in PostHog Summary

The sitting script gained a read-only part `exception-count` (step 12) that recalls the rehearsal's probe and step-3 time from the record and makes one `$exception` count in staging's PostHog; run at top level by the orchestrator from the secrets file, it counted `PH_EXCEPTION_EVENTS=1` for `probe-210-xmdoiypmuatv`, so SC2's PostHog half holds and the todo is closed.

Outcome: `PH_OUTCOME=read`, `PH_READ_BY=orchestrator`, `PH_EXCEPTION_EVENTS=1` (2026-12-11T15:23:10Z).

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `7acee0059` | docs(210-09): the sitting's exception-count part reads the rehearsal's probe in PostHog |
| 2 | `fbc639989` | docs(210-09): the PostHog read of the rehearsal's client error, one $exception event (made at top level by the orchestrator) |
| 3 | `2c672922d` | docs(210-09): the rehearsal's client error counted in PostHog |

Each commit carries only its own files. Task 3's commit: the record (28 lines added, none removed), `evidence/210-session.md` (§ Part 4 and one sentence in Part 1's step 3), and the todo as a rename (`R089`) from `pending/` to `completed/`.

## The read (Task 2, at top level)

The operator replied "key ready" three times in the main session; the orchestrator ran the commands of the plan's how-to-verify from the repository root and never opened the secrets file.

- `--secrets-check`: `SECRETS_FROM_FILE=3`, `SECRETS_DERIVED=none`, `SECRETS_MISSING=none`, exit 0.
- Attempt 1, 15:11:20Z: `ph_query_status=403`, `GATE_FAIL step=12 reason=posthog-read-failed`, exit 3. The key lacked the query permission.
- Attempt 2, 15:17:37Z (`--from 12`, after the operator changed the key): 403 again, exit 3.
- Attempt 3, 15:23:09Z (`--from 12`, after the operator fixed the key): `PH_PROBE=probe-210-xmdoiypmuatv`, `PH_SINCE=2026-12-11T06:48:40Z`, `PH_UNTIL=2026-12-11T07:49:40Z`, `posthog_read_exit=0`, `PH_EXCEPTION_EVENTS=1`, `step12_done=yes`, `part=exception-count done=2026-12-11T15:23:10Z`, `read_exit=0`.

All three runs are in the committed record and in `evidence/210-session.md` § Part 4; the two 403 runs recorded no count.

## Checks

Task 1 (from its executor, and the self-test run again after Task 3):

- `syntax_session=0`, `syntax_selftest=0`, `selftest_exit=0`, last line `ALL 42 SCENARIOS PASSED (468 checks)` (baseline 38/399), `new_scenarios=4`, `step12=1`, `part_step=1`, `guide_runs>=2`

Task 3:

- `head -n 175` of the copy `~/210-ph-read-record.txt` equals the committed record (`cmp` exit 0); the 28 appended lines: key/token/password patterns 0, 20-letter words other than staging's ref 0, uuids other than the local project id 0
- `PH_OUTCOME=read`, `ph_numeric=1`, `secret_patterns=0`, `ref_words=0`, `other_uuids=0`, `part4=1`
- the todo exists only under `completed/`, with a `resolved:` line naming phase 210, 2026-12-11 and `evidence/210-session.md`
- `## 210-09-A:` count 0 in `210-OPERATOR-DECISIONS.md` (a read, not a ruling)
- the record's diff in the commit is additions only (no removed line), its file mode kept at 600 in the working tree

E2E: no served change. Every file this plan changes is under `.planning/`; nothing the Playwright suite serves or drives changes, so no targeted run is owed.

## Deviations from Plan

Task 1 (recorded by its executor):

1. **[Rule 1 - Bug] Probe pairing.** Step 12 pairs the record's last `PROBE` with the last `step3_date` before it and the first `CLIENT_ERROR_POST` after it in one awk pass (`rehearsal_probe_lines`), so a later aborted step 3 cannot mis-pair a probe with another run's time. Same result on the committed record. Commit `7acee0059`.
2. **Structure.** The database derivation moved into `derive_database`, called for the rehearsal only; the rehearsal's derived-names order is unchanged. Commit `7acee0059`.
3. **[Rule 2 - Missing coverage] Self-test gates.** The self-test also covers the step-3-date, posted-answer and posthog-read-failed gates beyond the four required scenarios. Commit `7acee0059`.
4. **Guide.** The guide's intro says "four parts", its Have-ready table gains a row for the key and its steps table a row for step 12. Commit `7acee0059`.

Task 2: the read took three runs; the first two were refused 403 for the key's permissions and are on record as such, not dropped.

Task 3: none. The Part 4 fenced block holds all 28 appended lines (all three runs) so the 403 runs are visible beside the count.

## Operator decisions

None added. The outcome is a read of 1, so there is no ruling and no decision 210-09-A. Decision 210-07-B's condition for the PostHog half is met by this read; setting OPS-04 is plan 210-10 Task 3's.

## Notes for later plans

- Plan 210-10 Task 3: SC2's PostHog half has its outcome in `evidence/210-09-posthog-read.md` (`PH_OUTCOME=read`) and the record's last `PH_EXCEPTION_EVENTS=1`. OPS-04 is not ticked here; `requirements.mark-complete` was not run.
- The record copy `~/210-ph-read-record.txt` (mode 600, outside the tree) is the source of the committed record's new lines and can be removed.
- The operator's PostHog personal key now has query permission on staging's project; the exception-count query has answered on a real PostHog for the first time.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: evidence/210-session.sh, evidence/210-session-selftest.sh, evidence/210-session-guide.md, evidence/210-09-posthog-read.md, evidence/210-session-record.txt, evidence/210-session.md
- FOUND: .planning/todos/completed/2026-12-11-210-staging-posthog-exception-count-not-read.md (pending/ path absent)
- FOUND: 7acee0059, fbc639989, 2c672922d (ancestors of HEAD)
