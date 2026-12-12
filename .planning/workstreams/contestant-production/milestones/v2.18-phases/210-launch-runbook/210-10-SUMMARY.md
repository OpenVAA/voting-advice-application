---
phase: 210-launch-runbook
plan: 10
subsystem: operations
tags: [launch-runbook, re-approval, posthog, gap-closure, ops-04, sc1, sc2, sc4]
status: complete

requires:
  - phase: 210-08
    provides: "the corrected commands (WR-03, WR-04) and prose (WR-05), evidence/210-08-command-changes.md with CMD_HASH_APPROVAL and CMD_HASH_FIX"
  - phase: 210-09
    provides: "evidence/210-09-posthog-read.md (PH_OUTCOME=read) and the record's last PH_EXCEPTION_EVENTS=1"
provides:
  - "the runbook's dated PostHog observation: ph_exception_events=1 on 2026-12-11, commands still hashing CMD_HASH_FIX"
  - "evidence/210-10-reapproval.md: REAPPROVAL=approved, REAPPROVAL_DATE=2026-12-11, REAPPROVAL_HEAD=98ff102ae, CMD_HASH_SHOWN = CMD_HASH_FIX, the operator's words"
  - "evidence/210-session.md § The re-approval of the corrected runbook, 2026-12-11"
  - "REQUIREMENTS.md: OPS-04 ticked, its row Complete"
  - "210-VALIDATION.md: the PostHog and approval rows, per-task rows 210-08-01 to 210-10-03"
  - "210-OPERATOR-DECISIONS.md: decision 210-07-B marked reversed for its PostHog half"
affects: [phase-210-verification, ops-04]

actuals:
  tokens: 4500 # chars/4 over the round's diff (about 1900) plus this SUMMARY
  tasks: 3
  commits: 3 # measured: git rev-list --count a44cfab5e..HEAD at SUMMARY write
plan_head_before: a44cfab5e7a0f2e39cf334b5f536786fe9e6df0f
plan_head_after: 0606315b29eedc8d6d430bb0a812eeaedd414aba
requirements-addressed: [OPS-04]
requirements-completed: [OPS-04]

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-10-reapproval.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-VALIDATION.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-OPERATOR-DECISIONS.md

key-decisions:
  - "OPS-04 set Complete: REAPPROVAL=approved (CMD_HASH_SHOWN equals CMD_HASH_FIX) and the record's last PH_EXCEPTION_EVENTS=1, the two closure conditions of Task 3; decision 210-07-B reversed for its PostHog half, its pre-launch-todo half stands"

metrics:
  completed: 2026-12-11
---

# Phase 210 Plan 10: The PostHog outcome, the operator's re-approval and OPS-04 Summary

The runbook now records that staging's PostHog counted the rehearsal's client error once (`ph_exception_events=1`, 2026-12-11). The operator re-approved the corrected page on 2026-12-11, shown at `98ff102ae` with a command hash equal to `CMD_HASH_FIX`. Both closure conditions hold, so OPS-04 is ticked and its row reads Complete.

## Tasks

| Task | Commit | Message |
|------|--------|---------|
| 1 | `98ff102ae` | docs(210-10): the PostHog count of the rehearsal's client error |
| 2 | `9860d0a52` | docs(210-10): the operator's re-approval of the corrected runbook (made at top level by the orchestrator) |
| 3 | `0606315b2` | docs(210-10): OPS-04 from the PostHog outcome and the re-approval |

Task 1's checks: commands_unchanged=0, not_read_for_want_of_key=0, posthog_project_id=0, planning_refs=0, prettier_exit=0, links_exit=0, build_exit=0.

Task 2: the operator's own message in the main session, verbatim "approve". The orchestrator recorded `REAPPROVAL=approved`, `REAPPROVAL_DATE=2026-12-11`, `REAPPROVAL_HEAD=98ff102ae8bf8681dff989d5a3f468707646729b` and `CMD_HASH_SHOWN=3d0936b3…7420` (= `CMD_HASH_FIX`). The operator asked for no changes.

Task 3: the closure conditions are `REAPPROVAL=approved` and the record's last `PH_EXCEPTION_EVENTS=1` (`evidence/210-session-record.txt` line 201; `PH_OUTCOME=read`, `PH_OUTCOME_DATE=2026-12-11`). Both hold. The commit changes only OPS-04's two lines in REQUIREMENTS.md: the count of changed lines without `OPS-04` is 0.

## Gates of the round (Task 3, each status read on its own line)

| Check | Result |
|-------|--------|
| coverage_row (`\| 210 \| E \| OPS-04 \| 1 \|`) | 1 |
| served_diff_exit / served_changes (`git diff --name-only c9e7db150..HEAD -- apps/frontend packages tests apps/supabase infra`) | 0 / 0 |
| reapproval_in_evidence | 1 |
| syntax_session (`bash -n evidence/210-session.sh`) | 0 |
| selftest_exit | 0, `ALL 42 SCENARIOS PASSED (468 checks)` |
| prettier_exit (the page, from `apps/docs`) | 0 |
| links_exit (`validate:links --check`) | 0 |
| build_exit (`yarn workspace @openvaa/docs build`) | 0 |

## E2E judgement

No file under `apps/frontend`, `packages`, `tests`, `apps/supabase` or `infra` changed since `c9e7db150`, the head of the phase's green full run. So no targeted run and no new full run is owed: `210-full-5` (1018/1018, `evidence/210-07-full-run.md`) stands as the phase's full run, with deltas of +0 for every project. This round changed one `apps/docs` page, which no Playwright project serves or drives, and `.planning/` files.

## Deviations from Plan

- **[Rule 2, record keeping] Decision 210-07-B marked reversed.** The plan's Task 3 sets OPS-04 from the evidence but does not list `210-OPERATOR-DECISIONS.md`. The resume instructions named it, so 210-07-B gained a "Reversed in part" bullet. The PostHog half is reversed. The pre-launch-todo half stands. The change is in commit `0606315b2`.
- `210-VALIDATION.md`'s sign-off line `**Approval:** pending` was left as it was. It is the validation sign-off, not the operator's approval of the runbook, and this plan does not own it.

## Operator decisions

None new.

## Hand-off

- **The phase needs verifying again.** The verifier's two gaps are closed:
  - SC1: the commands are corrected (210-08) and the operator re-approved them (this plan).
  - SC2's PostHog half: read with `PH_EXCEPTION_EVENTS=1` (210-09).
  - The phase's tick and `phase.complete` are the orchestrator's.
- **The phase-end CI evidence run is still the orchestrator's.** Plan 210-07 handed it over: the `sql-lint` step `bash infra/scripts/check-contestant-access.sh`. It now also covers this round's docs page.
- **The pre-launch todo stays pending.** That is `2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`. The sign-in budget halves (`210-session.sh --part staging-auth --from 5 --budget both`) have not been run, and the runbook names the budget as unmeasured. This is an open pre-launch risk, not a gap of this phase.
- **Some review findings stay open.** WR-01, WR-02, WR-06 and IN-01 to IN-10 remain open in the review ledger.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: evidence/210-10-reapproval.md, evidence/210-session.md (§ The re-approval), REQUIREMENTS.md (`- [x] **OPS-04**`, row `Complete (`), 210-VALIDATION.md (rows 210-08-01 to 210-10-03)
- FOUND: commits `98ff102ae`, `9860d0a52`, `0606315b2` in HEAD's history
