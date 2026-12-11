---
phase: 210-launch-runbook
verified: 2026-12-11T14:10:00Z
status: gaps_found
score: 3/4 must-haves verified
covered_files:
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-01-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-01-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-02-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-02-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-03-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-03-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-04-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-04-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-05-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-05-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-06-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-06-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-07-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-07-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-07-full-run.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-record.txt"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md"
  - "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
  - "infra/scripts/check-contestant-access.sh"
  - "infra/scripts/contestant-access.sql"
  - "infra/scripts/posthog-read.sh"
  - "tests/tests/fixtures/contestant/authConfirmPage.fixture.ts"
covered_digest: "v4:sha256:42a998fb18eb98c906074cfd07d37f3a350d057d23d22edff434fe407d229308"
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "SC2: a client error is seen in the hosted log and, where staging forwards analytics to PostHog, as an $exception event in PostHog"
    status: partial
    reason: "The hosted-log half is evidenced (CLIENT_ERROR_POST=204, CW_CLIENT_ERRORS=1). The PostHog half was not read (PH_EXCEPTION_EVENTS=not-read reason=no-key) although staging forwards to PostHog. The exception-count HogQL has never run against a real PostHog."
    artifacts:
      - path: ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-record.txt"
        issue: "PH_EXCEPTION_EVENTS=not-read"
    missing:
      - "Operator reads the $exception count of probe-210-xmdoiypmuatv with infra/scripts/posthog-read.sh --mode exception-count (todo 2026-12-11-210-staging-posthog-exception-count-not-read.md) and records it, or rules the PostHog half waived"
  - truth: "SC1 / goal: an operator can run the procedure as written (every command named, and what the page says is true)"
    status: partial
    reason: "Three review warnings on the approved page are real and still open: WR-04 (checks 4 and 5 use $PUBLIC_PROJECT_ID that nothing before them exports; followed in order they fail with an invalid uuid error), WR-05 (the budget bullet says 'Measured on staging' although neither half was run), WR-03 (the rollback reads running-image-digest.sh through a pipe against the script's own contract)."
    artifacts:
      - path: "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
        issue: "lines 112 and 120 read an unexported $PUBLIC_PROJECT_ID; line 149 states the budget as measured; lines 249-250 pipe the digest read"
    missing:
      - "export PUBLIC_PROJECT_ID=<project id> at the head of § Checks on the production project (WR-04)"
      - "Rewrite the budget bullet as not yet measured, treat as shared (WR-05)"
      - "Capture running-image-digest.sh output and status before sed, and stop on a non-zero status (WR-03)"
      - "Show the operator the corrected commands again (WR-04 and WR-03 change commands, so they fall outside decision 210-07-A's prose-only corrections)"
human_verification:
  - test: "Read the $exception count in staging's PostHog for probe-210-xmdoiypmuatv"
    expected: "ph_exception_events=1 (or a ruling that the PostHog half of SC2 is waived)"
    why_human: "Needs the operator's personal PostHog API key, which only the operator holds"
  - test: "Run the sign-in budget halves on staging (210-session.sh --part staging-auth --from 5 --budget both)"
    expected: "BUDGET_EMAIL and BUDGET_CODE verdicts, then the pre-launch todo is closed"
    why_human: "Needs SMOKE_CONTESTANT_EMAIL and a codes file in the operator's shell; the budget is an open pre-launch risk until measured"
---

# Phase 210: Launch Runbook Verification Report

**Phase Goal:** An operator can open, run and close the Contestant App for Nuorten vaalikone 2027 from a written procedure.
**Verified:** 2026-12-11T14:10:00Z
**Status:** gaps_found
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: the runbook covers opening, locking answers, re-opening, an incident (rollback, maintenance page), each step naming its command or setting, and the pre-launch auth checks of the todo | VERIFIED (with warnings) | The page `contestant-app-launch/+page.md` has sections The settings command, Before launch (closing step, seven production checks, checks made off production), Opening, Locking answers, Re-opening, Closing, Incident: the maintenance page, Incident: rolling back, Incident: errors and support, Capacity, What this procedure does not cover. Every step names `infra/scripts/contestant-access.sql` with `CONTESTANT_ACCESS_SET=<key>=<value>`, or the rollback commands. The todo's checks 1 to 4 and the budget are each mapped. `check-contestant-access.sh` was green in the gates; the docs build and link check passed. Warnings WR-03, WR-04 and WR-05 are listed under gaps. |
| 2 | SC2: rollback and maintenance page each exercised once on staging; a client error seen in the hosted log and, where staging forwards to PostHog, as an $exception event | PARTIAL, FAILED on the PostHog half | Record lines: `MAINTENANCE_ON=yes`, `MAINTENANCE_OFF=yes`; `ROLLBACK_APPLIED=yes` (182 s, 189 requests, 0 non-2xx), `RESTORE_BUILD_SERVED=953763b…`, `RESTORE_PLAN=No changes`; `CLIENT_ERROR_POST=204`, `CW_CLIENT_ERRORS=1`. `PH_EXCEPTION_EVENTS=not-read reason=no-key`. The staging environment forwards to PostHog, so the criterion's condition applies. The rollback was exercised by the sitting script, not by pasting the page's own commands. |
| 3 | SC3: the pre-launch auth checks are run once against the production project, with dated results | VERIFIED (budget caveat) | Production part, 2026-12-11, read-only (`PG_READ_ONLY=on`, `PRODUCTION_WRITES=none`): `CHECK1_STATUS=401` refused, `PROBE_PASSED=22` with `rows.read-whole` failing for a stated content reason, `ACCESS_CALLER_MAX=30`, `DEFAULT_LOCALE=fi`, `APP_NAME_OVERRIDE=absent`, `LOG_READ=failed`, launch state read. Checks 2 and 3 are recorded as superseded or unit-pinned (decisions 210-Q2, 210-04-A) and the bank sign-in as completed on staging (`CHECK4_BANK_SIGN_IN=completed`). The shared sign-in budget was not run on either half, so that part of the todo has no dated result; the authentication page says so and the todo stays pending. |
| 4 | SC4: the operator approves the runbook as the launch procedure | VERIFIED | `210-06-SUMMARY.md` quotes `APPROVAL=approved`, `APPROVAL_DATE=2026-12-11`, `APPROVAL_HEAD=4c6ec4f64`, and the operator's word "approve" in their own message in the main session. `4c6ec4f64` is in the history. The later corrections (210-07-A) changed prose only, the fenced-block hash being equal at the approval head and at HEAD. |

**Score:** 3/4 roadmap success criteria verified (SC2 partial).

### Decision 210-07-B (OPS-04 left Pending)

Judged on its stated reasons, the decision is correct. SC2 names the PostHog `$exception` event explicitly, staging does forward to PostHog, and the record says `not-read`. Marking OPS-04 Complete would claim half a criterion that was not observed, which is the failure the plan's own threat T-210-24 names. The reasons for leaving the pre-launch todo pending (neither budget half run, so no dated result) also hold. The REQUIREMENTS row (`OPS-04 | Phase 210 | Pending`, with the one open item named) and the unticked requirement line agree with the evidence. I concur that OPS-04 must stay Pending. It is closed by one operator read; it is not closed by this verification.

### Full-suite E2E (CLAUDE.md hard rule)

`tests/e2e-runs/210-full-5`: `summary.json` counts total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0; wrapper exit 0; `void` null; no `VOID-host-suspend.txt`; HEAD `c9e7db150`. No file under `apps/`, `packages/`, `tests/` or `infra/` changed between `c9e7db150` and HEAD. The two UAT UI commits (`6e39f2e3d`, `7bc9c02d2`) precede the run and are covered by it. Four red runs before it were kept and each has a stated cause (environment, Wi-Fi link flap, the confirm-page race fixed in the fixture, host load); the fix is on the tree the green run covered. Delta against `207-final-full-5` is 0, matching the plan's expectation. Not a gap.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/docs/.../deployment/contestant-app-launch/+page.md` | the runbook | VERIFIED, wired | 306 lines, every section above present, linked from four pages, in the navigation index once (`NAV_COUNT=1`) |
| `infra/scripts/contestant-access.sql` | the settings command | VERIFIED | read form, guarded set with read-back; isolated-instance check `contestant_access_check=pass`; wired into CI sql-lint |
| `infra/scripts/posthog-read.sh` | `exception-count` mode | VERIFIED against a stand-in only | `--self-test` re-run here: `cases=21 failed=0`; never run against a real PostHog (IN-06) |
| `evidence/210-session.sh` and its self-test | the sitting script | VERIFIED | the sitting ran from it; self-test 38 scenarios, 399 checks passing |
| `evidence/210-session-record.txt`, `210-session.md` | the sitting's record | VERIFIED | record lines and write-up agree line for line on the points checked |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| OPS-04 | 210-01 to 210-07 (all plans claim it) | runbook for opening, locking, re-opening, an incident and the pre-launch checks | PENDING (3 of 4 criteria evidenced) | SC2 PostHog half unread; REQUIREMENTS.md keeps it Pending. No orphaned requirement maps to phase 210. |

### Review findings weighed against the goal

- **WR-04 (counts as a gap).** Checks 4 and 5 are two of seven production checks, and an operator following the page in order gets an `invalid input syntax for type uuid` error where the answer should be `fi` or `t`. The failure is loud, not silent, and the sitting ran the same checks through the script's bound-parameter SQL, so the checks themselves work. It is still a written-procedure defect on the page the operator approved, and a one-line fix.
- **WR-05 (counts as a gap).** The runbook bullet reads "Measured on staging ... The result is recorded under Known residuals", while that residual says neither half was run. Decision 210-07-A corrected three other false statements of this kind and missed this one. It hides an open pre-launch risk from a reader of the launch procedure.
- **WR-03 (counts as a gap, minor).** The rollback is the incident path. The page does state that `R` and `P` must be `sha256:` digests, which catches an empty `R`, but only after the apply prerequisites. The rehearsal used the script's gated form, so the page's literal form was not exercised.
- **WR-01, WR-02, WR-06 and the Info items:** do not defeat a success criterion. WR-01 affects only a project that serves organizations alone, not nuorten-2027. WR-02 concerns the sitting script's own TLS mode, not the runbook's procedure. WR-06 is test hygiene.
- **Operational notes, not defects of the phase:** production stores `contestantApp=true` (the closing step is the operator's hand step before launch); `APP_NAME_OVERRIDE=absent`, `LOG_READ=failed` and `rows.read-whole` each have a pending todo.

### Anti-Patterns Found

No debt markers in the phase's modified implementation files were found that lack a follow-up reference in the files read. None blocks.

### Human Verification Required

1. **Read the PostHog `$exception` count.** Test: run `POSTHOG_PERSONAL_API_KEY=... infra/scripts/posthog-read.sh --project <staging digits> --mode exception-count --probe probe-210-xmdoiypmuatv --since <utc> --until <utc>`. Expected: `ph_exception_events=1`. Why human: the personal key is the operator's.
2. **Run the sign-in budget halves on staging.** Expected: verdict lines for both halves, then the pre-launch todo closes. Why human: needs the smoke contestant's address and a codes file from the operator's shell.

### Gaps Summary

The runbook exists, covers every procedure the goal names, was rehearsed on staging (maintenance page, rollback and restore, client error in CloudWatch), checked read-only against production with dated results, approved by the operator and followed by a green 1018/1018 full run. The goal is close. Three things stand between it and a clean pass: the PostHog half of SC2 was never read, so OPS-04 stays Pending (decision 210-07-B is right); and the approved page still carries two statements an operator following it would trip on or be misled by (WR-04's unexported variable, WR-05's claim of a measured budget), plus WR-03's piped digest read. A small gap round (`/gsd-plan-phase 210 --gaps`) fixing the page, plus the operator's PostHog read, closes the phase. Changes to commands in WR-03 and WR-04 should be shown to the operator again, since the approval covered the commands as they stood at `4c6ec4f64`.

---

_Verified: 2026-12-11T14:10:00Z_
_Verifier: Claude (gsd-verifier)_
