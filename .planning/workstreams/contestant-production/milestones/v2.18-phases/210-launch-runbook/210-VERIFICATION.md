---
phase: 210-launch-runbook
verified: 2026-12-11T19:30:00Z
status: passed
score: 4/4 must-haves verified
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
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-08-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-08-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-09-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-09-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-10-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/210-10-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-08-command-changes.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-09-posthog-read.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-10-reapproval.md"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-record.txt"
  - ".planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session.md"
  - "apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md"
  - "infra/scripts/contestant-access.sql"
  - "infra/scripts/posthog-read.sh"
covered_digest: "v4:sha256:652702d8880f68e2f34fc55dfed64e653ae548b2210dc345e86a36097aa905d4"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 3/4
  gaps_closed:
    - "SC2: the PostHog half of the client-error criterion (PH_EXCEPTION_EVENTS=1 read 2026-12-11)"
    - "SC1: WR-04, checks 4 and 5 read an unexported PUBLIC_PROJECT_ID"
    - "SC1: WR-05, the budget bullet claimed a measurement that was not made"
    - "SC1: WR-03, the rollback's digest read went through a pipe"
    - "SC1/SC4: the corrected commands were re-shown to the operator and re-approved"
  gaps_remaining: []
  regressions: []
advisory:
  - finding: "WR-07: the rollback block's 'any status but 0 stops the rollback' is printed, not enforced; a whole-block paste runs on into plan and apply"
    category: other
    reason: "Review debt on the incident path; the operator re-approved this exact text; the rehearsal used the script's gated form. A split block with an explicit test is the fix."
    evidence_status: "review finding only, no failing run"
  - finding: "WR-08: the launch's only registration mode (identity_provider) spends rate_limit_verify, which the runbook does not name"
    category: other
    reason: "Routed to phase 210 by phase 207 (decision 207-10-C) but not in OPS-04's success criteria, nor in any 210 plan; the pre-launch todo carries it as open and stays pending."
    evidence_status: "review finding only; todo records it open"
  - finding: "WR-09: 'neither half was measured' overcorrects against the authentication page, which records the email sign-in as measured on staging"
    category: other
    reason: "Prose accuracy; errs toward treating the budget as shared, the safe direction; the same contradiction sits inside the authentication page paragraph the runbook links to."
    evidence_status: "review finding only"
---

# Phase 210: Launch Runbook Verification Report

**Phase Goal:** An operator can open, run and close the Contestant App for Nuorten vaalikone 2027 from a written procedure.
**Verified:** 2026-12-11T19:30:00Z
**Status:** passed
**Re-verification:** Yes, after the gap-closure round (plans 210-08, 210-09, 210-10)

## Previous gaps and their closure

| Previous gap | Closure evidence | Status |
|---|---|---|
| SC2, PostHog half unread (`PH_EXCEPTION_EVENTS=not-read`) | `evidence/210-session-record.txt` lines 194-203: third `exception-count` run, `posthog_read_exit=0`, `PH_EXCEPTION_EVENTS=1`, for `probe-210-xmdoiypmuatv`; `evidence/210-09-posthog-read.md` `PH_OUTCOME=read`. The two earlier 403 attempts are kept in the record, not hidden. The page carries one `ph_exception_events=1` observation. The todo moved to `todos/completed/`. | Closed |
| SC1, WR-04 (unexported `$PUBLIC_PROJECT_ID`) | Page lines 76-80: `export PUBLIC_PROJECT_ID=<project id>` at the head of § Checks on the production project; checks 4 and 5 are `psql` here-documents with `\getenv` and `\bind`, no shell splicing. The 210-08 evidence shows them run on the local stack (exported: `en` and `f`, exit 0; unset or empty: exit 3 with the uuid error). | Closed |
| SC1, WR-05 (budget stated as measured) | Page line 167: "Not yet measured: ... neither half of the check was run ... treated as shared"; the entry is repeated under § What this procedure does not cover. | Closed |
| SC1, WR-03 (digest read through a pipe) | Page lines 264-270: output to `~/running-image.txt`, `echo "status=$?"` on the next line, `R` read from the file; prose states the expected `status=0` and that any other status stops the rollback. See WR-07 below for what this does not enforce. | Closed (residual advisory) |
| Commands changed after the approval | Independently recomputed the command-extract hash (the awk of `210-08-command-changes.md`): the page at `4c6ec4f64` gives `68f99610...` (CMD_HASH_APPROVAL), at `e6eb53c61`, at `98ff102ae`, at HEAD and in the working tree all give `3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420`, which equals `CMD_HASH_FIX` and `CMD_HASH_SHOWN`. `git diff 98ff102ae..HEAD` on the page is empty, so the page re-approved is the page that stands. `evidence/210-10-reapproval.md`: `REAPPROVAL=approved`, `REAPPROVAL_DATE=2026-12-11`, `REAPPROVAL_HEAD=98ff102ae`, the operator's own word "approve". | Closed |

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: the runbook covers opening, locking answers, re-opening, an incident (rollback, maintenance page), each step naming its command or setting, and the pre-launch auth checks of the todo | VERIFIED | The page has the sections The settings command, Before launch (closing step, seven production checks, checks made off production), Opening, Locking answers, Re-opening, Closing, Incident: the maintenance page, Incident: rolling back, Incident: errors and support, Capacity, What this procedure does not cover. Each step names `infra/scripts/contestant-access.sql` with a `CONTESTANT_ACCESS_SET=<key>=<value>` or the rollback commands. The todo's checks 1 to 4 and the budget are each mapped. Previous WR-03, WR-04 and WR-05 are fixed in the page text. Docs link check re-run here: exit 0, 0 findings. |
| 2 | SC2: rollback and maintenance page each exercised once on staging; a client error seen in the hosted log and, where staging forwards to PostHog, as an `$exception` event | VERIFIED | Record: `MAINTENANCE_ON=yes`, `MAINTENANCE_OFF=yes`, `ROLLBACK_APPLIED=yes` (182 s, 189 requests, 0 non-2xx), `RESTORE_BUILD_SERVED=953763b...`, `RESTORE_PLAN=No changes`, `CLIENT_ERROR_POST=204`, `CW_CLIENT_ERRORS=1`, and now `PH_EXCEPTION_EVENTS=1` (record line 201, read exit 0). `infra/scripts/posthog-read.sh --self-test` re-run here: `cases=21 failed=0`. |
| 3 | SC3: the pre-launch auth checks are run once against the production project, with dated results | VERIFIED (budget caveat unchanged) | Production part 2026-12-11, read-only (`PG_READ_ONLY=on`, `PRODUCTION_WRITES=none`): `CHECK1_STATUS=401`, `PROBE_PASSED=22` with `rows.read-whole` failing for a stated content reason, `ACCESS_CALLER_MAX=30`, `DEFAULT_LOCALE=fi`, `APP_NAME_OVERRIDE=absent`, launch state read. Checks 2 and 3 are recorded as unit-pinned or superseded (decisions 210-04-A, 210-Q2), the bank sign-in as completed on staging. The shared-budget halves were not run and the page now says so (WR-05 fixed); the pre-launch todo stays pending by decision, and that budget is a test on staging, not a production check, so SC3 does not require it. |
| 4 | SC4: the operator approves the runbook as the launch procedure | VERIFIED | Two approvals on record in the operator's own words: `APPROVAL=approved` at `4c6ec4f64` (210-06), and `REAPPROVAL=approved` at `98ff102ae` after the changed commands were shown (210-10). The command hash shown equals the hash at HEAD (recomputed above). |

**Score:** 4/4 truths verified (0 present, behavior-unverified).

### Full-suite E2E (CLAUDE.md hard rule)

`tests/e2e-runs/210-full-5/summary.json`: total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0; `wrapperExit` 0; `void` null. `git diff --name-only c9e7db150..HEAD -- apps/frontend packages tests apps/supabase infra` is empty (checked), so no served path, spec, fixture or helper changed since that run and it stands as the phase's full run. Delta against the previous full run is 0. The post-merge gate (`yarn build` exit 0, `yarn test:unit` exit 0, 27/27 tasks) is the orchestrator's report; not re-run here.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/docs/.../deployment/contestant-app-launch/+page.md` | the runbook | VERIFIED, wired | Command hash equals CMD_HASH_FIX; linked from four pages and the navigation; link check exit 0 |
| `infra/scripts/contestant-access.sql` | the settings command | VERIFIED | Read form and guarded set with read-back; isolated-instance check recorded green in the gates |
| `infra/scripts/posthog-read.sh` | `exception-count` mode | VERIFIED | Self-test 21/21 here; now also run against a real PostHog (`PH_EXCEPTION_EVENTS=1`), which closes review IN-06 |
| `evidence/210-session.sh` and its self-test | the sitting script | VERIFIED (one self-test check red in the verifier's run during a host sleep; green on re-run) | The sitting and the PostHog read ran from it. My own run of the self-test finished with `FAILED: 1 of 468 checks, in: staging-auth-email-half-shared`: `BUDGET_EMAIL_IN_WINDOW=yes` was not in the record. That field is `yes` only when 31 stubbed attempts took at most 300 s of wall clock (`210-session.sh` lines 1497-1500), and `pmset -g log` shows the host sleeping during my run (20:28 sleep, 20:34 wake). The other 467 checks passed. I did not re-run it on a quiet host, so this is attribution by mechanism, not a green re-run; the scenario belongs to the staging-auth budget part, which did not run in the sitting and is not a success criterion. Re-run by the orchestrator at top level on a quiet host the same evening: `selftest_exit=0`, `ALL 42 SCENARIOS PASSED (468 checks)`, which confirms the host-sleep attribution |
| `evidence/210-08-command-changes.md`, `210-09-posthog-read.md`, `210-10-reapproval.md`, `210-session-record.txt`, `210-session.md` | the round's records | VERIFIED | Record lines and write-ups agree on the points checked; no key pattern seen |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| OPS-04 | 210-01 to 210-10 (every plan claims it) | runbook for opening, locking, re-opening, an incident and the pre-launch checks | SATISFIED | SC1 to SC4 verified above. REQUIREMENTS.md line 78 ticked, row 141 "Complete (2026-12-11 ...)", both agreeing with the evidence. No orphaned requirement maps to phase 210. |

### Re-review warnings WR-07, WR-08, WR-09 weighed against the goal and must-haves

I weighed each against the four success criteria and the plans' must_haves, not against general quality. None is a gap; all three are advisory review debt, listed under `advisory:`.

- **WR-07 (advisory).** True as stated: `echo "status=$?"` prints, nothing tests it, and a whole-block paste runs on to `terraform apply tfplan`. But (a) the stop was never an enforced property in the approved procedure: the apply-after-plan shape is identical at `4c6ec4f64`, which the operator approved, and the re-approval at `98ff102ae` showed this very block; (b) WR-03's actual defect, the pipe hiding the status, is fixed, and the failure now surfaces as a visible `status=1`, an empty `R` and the restore plan failing on `image_digest` validation; (c) the rollback was exercised on staging through the sitting script's gated form, so the mechanism is proven, though the page's literal paste was not. SC1 asks that each step name its command, and it does. Worth fixing before launch (split blocks with a tested status), but it does not make the procedure unusable, and changing a command would again require the operator's re-approval, so it is rightly left as debt.
- **WR-08 (advisory, the closest call).** Real omission: the launch uses `identity_provider` registration, which spends the deployment-wide `rate_limit_verify` (30 per 5 minutes default), and the page sizes only `rate_limit_token_refresh`. Phase 207 routed "size it against the launch's bank sign-in peak" to phase 210 (todo, decision 207-10-C). I do not count it as a gap because OPS-04's success criteria do not name it, no phase 210 CONTEXT, plan or operator decision took it on, it is a sizing decision rather than one of the todo's "Check:" procedures that SC1 and SC3 map to, and the authentication page that the runbook links already states the verify budget. It is also tracked open in the pre-launch todo, which stays pending by design. Recommendation: add one bullet under § Checks made off production and one under § What this procedure does not cover, and keep the todo's item 2 open until the operator sizes it. If the operator reads "the pre-launch auth checks of the todo" as including that sizing, this becomes a gap and the status would be gaps_found; I read it as not included.
- **WR-09 (advisory).** The runbook's "neither half was run" is accurate for the run of 2026-12-11 and the explicit two-client check, but the authentication paragraph it links records the email half as measured on staging on 2026-12-09, so the two pages contradict each other, and the contradiction originates in the authentication paragraph. The page errs toward treating the budget as shared, which is the safe reading. Fix by stating the known and open halves; not a blocker.

### Anti-Patterns Found

No unreferenced TBD, FIXME or XXX marker was found in the page, scripts or evidence read. Open review items WR-01, WR-02, WR-06 and the Info items concern the sitting script, a project that serves organizations only, and test hygiene; none defeats a success criterion (unchanged from the first verification).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Docs link check | `yarn workspace @openvaa/docs validate:links --check` | exit 0, total findings 0 | PASS |
| PostHog read script self-test | `bash infra/scripts/posthog-read.sh --self-test` | `cases=21 failed=0` | PASS |
| Command-extract hash at HEAD | awk of `210-08-command-changes.md` piped to `shasum -a 256` | `3d0936b3...7420` = CMD_HASH_FIX | PASS |
| No code change since the full run | `git diff --name-only c9e7db150..HEAD -- apps/frontend packages tests apps/supabase infra` | empty | PASS |

No hosted call was made and no `.env` or `~/.config/openvaa` file was read.

### Operational notes (not defects of the phase)

Production stores `contestantApp=true` until the operator runs the closing step; `APP_NAME_OVERRIDE=absent`, `LOG_READ=failed` and `rows.read-whole` each have a pending todo; the sign-in budget halves and the `rate_limit_verify` sizing remain on the pre-launch todo. The ROADMAP still shows the Phase 210 checkbox unticked; that is the orchestrator's closing step.

### Human Verification Required

None for the phase. The budget measurement is a pre-launch operator task tracked by its own todo, not a must-have of this phase (decision 210-10: "an open pre-launch risk, not a gap of this phase").

### Gaps Summary

The previous gaps are closed on evidence I checked directly: the PostHog count is on record from a real read, the page text carries the WR-03, WR-04 and WR-05 corrections, and the operator re-approved the corrected commands, whose hash I recomputed and matched at HEAD. Full E2E 1018/1018 stands with no code change since. Three new re-review warnings remain open as advisory debt; WR-08 is the one most worth closing before launch day.

---

_Verified: 2026-12-11T19:30:00Z_
_Verifier: Claude (gsd-verifier)_
