---
phase: 210
slug: launch-runbook
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-08
---

# Phase 210 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (`infra/vitest.config.ts` for `infra/scripts/**/*.test.ts`; `@openvaa/repo-gates` for `scripts/tests`); bash checks and self-tests (`check-contestant-access.sh` on an isolated instance, `posthog-read.sh --self-test`, `evidence/210-session-selftest.sh` on the 189.1.2 library); the docs link check and build; Playwright through `tests/scripts/e2e-run.sh` at the phase's end only |
| **Config file** | `infra/vitest.config.ts`, `scripts/vitest.config.ts`, `apps/docs/scripts/validate-links.ts`, `tests/playwright.config.ts` |
| **Quick run command** | `bash infra/scripts/check-contestant-access.sh`; `yarn test:unit:infra posthog-read`; `bash infra/scripts/posthog-read.sh --self-test`; `yarn workspace @openvaa/repo-gates vitest run tests/deploymentChecksWiring.test.ts`; `yarn workspace @openvaa/docs validate:links --check`; `bash .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh` |
| **Full suite command** | `yarn test:unit` (includes `test:unit:infra`; needs the shared stack running); the phase's full E2E run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset --no-watch` (plan 07) |
| **Estimated runtime** | quick: under 60 s each, except `check-contestant-access.sh` (an isolated instance's start, about 2-3 min); `yarn test:unit` about 5 min; full E2E about 60 min on a slow host |

---

## Sampling Rate

- **After every task commit:** the touched script's check or self-test; `bash -n` on every new bash file; the touched vitest file.
- **After every plan:** `yarn test:unit` with the shared stack up; `yarn lint:check` with its status read directly; for plan 03 the link check, the docs build and prettier on its own files. No E2E run in plans 01 to 06: no spec, fixture, route or helper the suite drives changes (`210-01-PLAN.md` § E2E budget).
- **Before `/gsd:verify-work`:** plan 07's full run green against the last full run on record (`206-full`, 1018/1018 at `d8666e2dd`) + the summed deltas, +0 for every project; and one CI evidence run showing the new `sql-lint` step, handed to the orchestrator.
- **Max feedback latency:** 60 s for the per-task commands other than the isolated-instance check.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 210-01-01 | 01 | 1 | OPS-04 | T-210-01, T-210-02, T-210-05 | the write builds a missing parent, the read-back compares roots, the project id is required; the check runs only on its own isolated instance | integration (red against mutants M1, M2) | `bash -n infra/scripts/check-contestant-access.sh && bash infra/scripts/check-contestant-access.sh` | ✅ | ✅ green |
| 210-01-02 | 01 | 1 | OPS-04 | T-210-02, T-210-03, T-210-04 | closed vocabulary; refused values leave the row unchanged (exit 3); the database's own readers validate; idempotent | integration (red against M3, M4) | `bash infra/scripts/check-contestant-access.sh` | ✅ | ✅ green |
| 210-01-03 | 01 | 1 | OPS-04 | T-210-05 | the check runs in CI's `sql-lint` job and by no script key | static vitest (red first) | `yarn workspace @openvaa/repo-gates vitest run tests/deploymentChecksWiring.test.ts` | ✅ extend | ✅ green |
| 210-02-01 | 02 | 1 | OPS-04 | T-210-06, T-210-07 | the probe is validated before it enters HogQL; one named count printed, never the key or an event | self-test + vitest (red first) | `bash infra/scripts/posthog-read.sh --self-test && yarn test:unit:infra posthog-read` | ✅ extend | ✅ green |
| 210-02-02 | 02 | 1 | OPS-04 | T-210-06, T-210-08 | a missing or malformed probe refused; the header and usage name five questions | vitest + self-test (red first) | `yarn test:unit:infra posthog-read && bash infra/scripts/posthog-read.sh --self-test` | ✅ extend | ✅ green |
| 210-03-01 | 03 | 2 | OPS-04 | T-210-09, T-210-11 | the page names every command and no project host, key or address | grep gates + docs link check | `yarn workspace @openvaa/docs validate:links --check` and the thirteen-name and host greps of the plan | ❌ W0 (page) | ✅ green |
| 210-03-02 | 03 | 2 | OPS-04 | — | four pages link in; the infra README lists the new commands | grep + link check | `yarn workspace @openvaa/docs validate:links --check` | ✅ extend | ✅ green |
| 210-03-03 | 03 | 2 | OPS-04 | T-210-10 | the navigation entry committed from the index alone; other agents' change untouched | git read-back | `git show HEAD:apps/docs/src/lib/navigation.config.ts` holding the route once; nothing staged | ✅ extend | ✅ green |
| 210-04-01 | 04 | 2 | OPS-04 | — | local stack only; maintenance flag restored by a trap; no password recorded | local observation | the record lines of `evidence/210-04-local-checks.md` | ✅ | ✅ green |
| 210-04-02 | 04 | 2 | OPS-04 | T-210-13, T-210-15, T-210-17 | record refused inside the tree; unknown part refused; the plan gate before every apply; no deploy run active | syntax + refusal | `bash -n evidence/210-session.sh` and the plan's refusal runs (exit 2) | ✅ | ✅ green |
| 210-04-03 | 04 | 2 | OPS-04 | T-210-13..T-210-15, T-210-17 | every gate, refusal and trap path of the core and the rehearsal against stubs; no fixture secret in any stream | bash self-test | `bash .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh` | ✅ | ✅ green |
| 210-05-01 | 05 | 3 | OPS-04 | T-210-12, T-210-16 | the attended parts refuse a secrets file before it is opened; the budget step only after `y` | bash self-test (cases first) + refusal runs | the plan's refusal runs (exit 2) and the self-test | ✅ extend | ✅ green |
| 210-05-02 | 05 | 3 | OPS-04 | T-210-12, T-210-26, T-210-27 | the production part writes nothing (read-only transactions, no Terraform, `aws` reads only); refuses staging's ref, a foreign ref and port 6543; ref and project id redacted | bash self-test (cases first), `production_no_write` | `bash .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-session-selftest.sh` | ✅ extend | ✅ green |
| 210-05-03 | 05 | 3 | OPS-04 | — | the guide's account of each part's writes matches the script | grep | the counts of the plan's verify | ✅ | ✅ green |
| 210-06-01 | 06 | 4 | OPS-04 | T-210-21 | capacity from phase 207's record lines only; the self-test re-run before the sitting | grep + link check | the record lines of `evidence/210-06-before-the-sitting.md`; the marker count on the page | — | ✅ green |
| 210-06-02 | 06 | 4 | OPS-04 | T-210-18, T-210-20 | the record checked for secrets, bare 20-letter refs other than staging's, and uuids other than staging's project id before it is committed | operator checkpoint + grep | the `part=`, pattern, `ref_words` and `other_uuids` counts of the plan's verify | — | ✅ green |
| 210-06-03 | 06 | 4 | OPS-04 | T-210-19, T-210-21 | the approval is the operator's own message, asked only with no marker and no open gate | operator checkpoint (blocking-human) | `grep -E "^APPROVAL=" 210-06-SUMMARY.md` | — | ✅ green |
| 210-07-01 | 07 | 5 | OPS-04 | T-210-22, T-210-23 | evidence from record lines; no ref or uuid but staging's; approved commands unchanged (hash against `APPROVAL_HEAD`) | grep + link check | the counts of the plan's verify; `validate:links --check` | — | ✅ green |
| 210-07-02 | 07 | 5 | OPS-04 | T-210-24 | OPS-04 Complete only with SC1 to SC4's evidence | grep | `grep -n OPS-04 REQUIREMENTS.md`; the todo's path | ✅ | ✅ green |
| 210-07-03 | 07 | 5 | OPS-04 | T-210-25 | the phase gates and one complete green full run | full E2E + gates | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/210-full --no-db-reset --no-watch` (green as `210-full-5`, 1018/1018) | ✅ | ✅ green |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Each is created red-first by the task that owns it (no separate wave-0 plan):

- [x] `infra/scripts/contestant-access.sql` and `infra/scripts/check-contestant-access.sh` — the command and its isolated-instance check, seen red against four mutants (210-01-01, 210-01-02)
- [ ] the `check-contestant-access.sh` case of `scripts/tests/deploymentChecksWiring.test.ts` — seen failing before the CI step (210-01-03)
- [ ] the `exception-count` cases of `infra/scripts/posthog-read.test.ts` and of the self-test — seen failing before the mode (210-02-01)
- [ ] the runbook page `apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md` and its navigation entry (210-03-01, 210-03-03)
- [x] `evidence/210-session-selftest.sh` — every gate, refusal and trap path of the rehearsal (210-04-03), and of the attended parts, `production_no_write` included (210-05-01, 210-05-02)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions | Status (2026-12-11, `evidence/210-session.md`) |
|----------|-------------|------------|-------------------|--------|
| The maintenance page switched on, read over HTTPS, switched off and read again on staging | OPS-04 (SC2) | staging writes with the operator's sessions or the unattended secrets file | `210-session.sh --part rehearsal`, step 1 | ✅ `MAINTENANCE_ON=yes`, `MAINTENANCE_OFF=yes`, served lines true then false (open case only: `OPEN_FOR_VOTERS=true`) |
| A rollback by digest applied and the running digest restored on staging | OPS-04 (SC2) | hand Terraform apply on staging's AWS root | `210-session.sh --part rehearsal`, step 2 | ✅ `ROLLBACK_APPLIED=yes` (182 s, 189 requests, 0 non-2xx), `RESTORE_DONE=yes`, `RESTORE_PLAN=No changes` |
| One client error seen in CloudWatch and counted as an `$exception` event in PostHog | OPS-04 (SC2) | staging's log group and PostHog project | `210-session.sh --part rehearsal`, step 3 | ⚠️ CloudWatch ✅ (`CW_CLIENT_ERRORS=1`); PostHog not read (`PH_EXCEPTION_EVENTS=not-read reason=no-key`), todo `2026-12-11-210-staging-posthog-exception-count-not-read.md` |
| A bank sign-in on staging and the shared sign-in budget halves not settled by 207-09 | OPS-04 (SC1 pre-launch checks) | an identity provider test identity and a device on another network; attended | `210-session.sh --part staging-auth`, steps 4 and 5 | ⚠️ bank sign-in ✅ (`CHECK4_BANK_SIGN_IN=completed`); both budget halves not run (`BUDGET_EMAIL=not-run`, `BUDGET_CODE=not-run`), the pre-launch todo stays pending |
| The read-only pre-launch checks against the production project, with dates; the part writes nothing | OPS-04 (SC3) | the operator's production credentials; attended only | `210-session.sh --part production`, steps 6 to 11 | ✅ run with dates, `PRODUCTION_WRITES=none`; findings `rows.read-whole`, `APP_NAME_OVERRIDE=absent`, `LOG_READ=failed`, each a pending todo |
| The operator approves the runbook as the launch procedure | OPS-04 (SC4) | the operator's own statement | plan 06 Task 3 | ✅ `APPROVAL=approved`, `APPROVAL_DATE=2026-12-11` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s for per-task commands (the isolated-instance check excepted, about 2-3 min)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
