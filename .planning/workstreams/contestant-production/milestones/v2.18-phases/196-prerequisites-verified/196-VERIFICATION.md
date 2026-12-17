---
phase: 196-prerequisites-verified
verified: 2026-12-11T20:45:00Z
status: passed
score: 3/3 must-haves verified
covered_files:
  - ".planning/ROADMAP.md"
  - ".planning/v2.16-OPERATOR-DECISIONS-2026-11-30.md"
  - ".planning/workstreams/contestant-production/REQUIREMENTS.md"
  - ".planning/workstreams/contestant-production/STATE.md"
  - ".planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-01-PLAN.md"
  - ".planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-01-SUMMARY.md"
  - ".planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-check.sh"
  - ".planning/workstreams/contestant-production/phases/196-prerequisites-verified/evidence/196-01-BLOCKED.md"
  - ".planning/workstreams/contestant-production/phases/196-prerequisites-verified/evidence/196-01-check.md"
  - ".planning/workstreams/deployment/ROADMAP.md"
  - ".planning/workstreams/deployment/phases/189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-15-disable-legacy.md"
  - "infra/envs/staging/supabase/terraform.tfvars"
  - "scripts/assert-e2e-coverage-tags.mjs"
  - "scripts/assert-env-names-current.mjs"
covered_digest: "v4:sha256:c3a418d8e04d0cb77f9ccdbf81e908b860e2496bb194b273cfea933916c619ad"
behavior_unverified: 0
overrides_applied: 0
re_verification: false
---

# Phase 196: Prerequisites Verified Verification Report

**Phase Goal:** No work outside this workstream that the milestone depends on is open: the deployment runs on publishable and secret keys, and the v2.16 record matches its executed tree.
**Verified:** 2026-12-11T20:45:00Z (retroactive; the phase closed 2026-11-30 without a VERIFICATION.md)
**Status:** passed
**Re-verification:** No, initial verification
**Verified at HEAD:** `7c8fa68a2` (`feat/v2.18-contestant-production`)

## Method

This is a records phase: it delivers no application code, only a read-only checker (`196-check.sh`), its evidence, and the STATE/REQUIREMENTS/ROADMAP ticks. No SUMMARY claim was taken as evidence. Every criterion was checked against the records it names **as they stand today**, not as 196's evidence recorded them on 2026-11-30:

1. `196-check.sh` was read in full before it was run. It is read-only and local: `git grep`/`git log`/`grep`/`awk`/`find` over the tree, plus two Node guards. `scripts/assert-env-names-current.mjs` only reads `.env.example`. `scripts/assert-e2e-coverage-tags.mjs` runs `playwright test --list` (a listing, no browser, no server, no global setup) and writes only a temporary directory it deletes on exit. Then it was **re-run on today's HEAD**. `git status --porcelain` counted 46 entries before and after the run.
2. Each checker family was then confirmed by reading the underlying files directly (the deployment ROADMAP, 189.1.2-VERIFICATION.md, the evidence-15 markers and the commit that added them, the staging tfvars and its history since 2026-11-29, the root ROADMAP checklist and progress rows, both 178/179 VERIFICATION frontmatters, the operator-decision record, the workstream STATE.md, every todo and phase citation in REQUIREMENTS.md).
3. Later records were checked for anything that reopened or contradicted the prerequisites after 2026-11-30.

No E2E run, no dev server, no stack command, and no network read of staging or any hosted system was made.

## Goal Achievement

### Observable Truths (ROADMAP success criteria, the contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Phase 189.1.2 is ticked complete in `.planning/workstreams/deployment/ROADMAP.md` with a passed verification, and its record shows staging observed (dated) serving on the publishable key with the legacy keys disabled (OPS-01) | VERIFIED | **Tick:** deployment `ROADMAP.md:86` reads `- [x] **Phase 189.1.2: ...** (completed 2026-11-29)`. All 19 plan lines are `[x]`, and the phase dir holds 19 PLAN/SUMMARY pairs. **Verification:** `189.1.2-VERIFICATION.md` frontmatter `status: passed`, `score: 5/5`, `verified: 2026-11-29T14:10:00Z`, `behavior_unverified: 0`, no gaps. Its truths 1 and 2 include a live read of staging made at verification time (served page inlines `PUBLIC_SUPABASE_PUBLISHABLE_KEY` of shape `sb_publishable_`, 0 `sb_secret`, REST read 200). **Dated observation:** `evidence/189.1.2-15-disable-legacy.md` holds `SITTING_B=complete` (l.149), `LEGACY_ANON_STATUS_AFTER=401` (l.216), `PROBE_LEGACY_STATE=disabled` (l.236), `PUBLIC_READ_AFTER=206` (l.413) and `STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed` (l.414). The line was added by `64faeae5a` on 2026-11-29 ("the dated observations"). **Still true today:** `infra/envs/staging/supabase/terraform.tfvars:43` reads `legacy_api_keys_enabled = false`. The two later commits to that file (`b7ecac99a` 190.1-12 key names, `b5a706e9e` 207-10 auth rate limit) leave the line untouched. Later corroboration: `190.1-12-rotation.md` (recorded 2026-12-01) reads `PROBE_KEY_MODEL=publishable/publishable_2026_11, secret/secret_2026_11 (legacy keys disabled)`, `LOG_LEGACY_READS=0`. **Tree:** checks A3_1–A3_5 pass today. No `PUBLIC_SUPABASE_ANON_KEY` under `apps/frontend/src`, the env-name guard exits 0, migration `00006_storage_secret_key.sql` is present, and there is no `sb_secret_` literal outside `.planning`. The merge `5616eda41` is an ancestor of HEAD. |
| 2 | Phases 178 and 179 are ticked in `.planning/ROADMAP.md`, each with a passed verification on record, and the tree contains their delivered code (OPS-02) | VERIFIED | **Ticks:** root `ROADMAP.md:2225` and `:2226` are `- [x] **Phase 178:` / `- [x] **Phase 179:`. Progress rows `:2158`/`:2159` read `Complete; closed by operator ruling ...` with `2026-11-30`. **Verifications:** both frontmatters read `status: passed` (178 `verified: 2026-10-16T16:45:00Z`, 179 `verified: 2026-10-22T17:30:00Z`), each with an `operator_acceptance:` block (`accepted_at: 2026-11-30`, `record: .planning/v2.16-OPERATOR-DECISIONS-2026-11-30.md`). That record exists and maps every open human item to a v2.18 destination (Phase 206 for A11Y-08/A11Y-13/I18N-10/I18N-11 and the manual walk; the hosted-settings item to the deployment workstream's Terraform). Root `STATE.md` no longer says 178 and 179 remain open (`INFO_B2_1=ok`). **Delivered code (today):** B3_1 passes (all 17 named 178/179 artifacts exist: gates, registration guard, OIDC routes, account-access helpers, the three registration specs, the coverage-tag guard). B3_2 passes (no legacy symbol `checkRegistrationKey`/`resetPasswordForEmail`/`toCallbackUrl`/... outside `.planning`). B3_3 passes (no `preregister` path under routes). B3_4 passes (the coverage-tag census exits 0 over Playwright's own listing of the default run). B3_5 passes via `179-VERIFICATION.md:231` `REG14_GUARD_RETIRED=2026-11-12 a2817ccfd ...`. See caveat C-1. |
| 3 | The workstream's STATE.md records both facts with their dates and sources, and no requirement of this milestone cites a v2.16 or v2.17 item that is still open | VERIFIED | **STATE:** `STATE.md` § "Prerequisites recorded (Phase 196, 2026-11-30)" (l.406–411). OPS-01: 189.1.2 verified 2026-11-29T14:10:00Z, staging observed 2026-11-29, sources named (VERIFICATION, evidence 15, evidence 16, merge `5616eda41`), scope stated as staging only. OPS-02: 178 verified/accepted/completed dates, 179 the same, four sources named. Commit `d149de76d` (2026-11-30T08:01Z) added the record. That is before 207's first commit (2026-12-05) and 210's (2026-12-08), the deploy-facing phases that depend on it. **Citations:** C1 passes today. Every dated todo REQUIREMENTS.md cites is either pending (discharged by the citing v2.18 requirement, per REQUIREMENTS.md l.9), or completed with every citing requirement ticked, or the one named closed note. The phase-level citations are OPS-01 → 189.1.2 (closed, above) and OPS-02 → 178/179 (closed, above). Nothing in REQUIREMENTS.md cites the root backlog item 999.2 or any unticked v2.16/v2.17 phase. See caveat C-2. |

**Score:** 3/3 truths verified (0 present, behavior-unverified).

### Caveats (do not change the verdict)

- **C-1, "passed" for 178/179 comes from operator acceptance, not from a verifier.** Both reports were `human_needed` until the operator's 2026-11-30 ruling, which performed no item and carried each open item to v2.18 Phase 206. This follows the Phase 177 precedent and satisfies the criterion as written ("a passed verification on record"). The carried items are now v2.18 work, so whether they are discharged is a question for Phase 206, which the milestone audit also lists as unverified. Two of the requirements carrying them, I18N-10 and A11Y-13, are unticked and marked waived (OD-206-10-1/2).
- **C-2, check C1 was widened at close.** On 2026-11-30, C1 was changed to accept a completed todo whose citing requirements are all ticked; the original rejected every completed todo. Criterion 3 asks that no cited item be *open*, and a completed todo is not open, so the widening is consistent with the criterion. It is not a relaxation that hides an open item.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `196-check.sh` | Read-only checker, 33 owner-tagged checks, `GATE=pass\|blocked` | VERIFIED | 319 lines. Read in full: no write, no network, no `.env` read. Exit 0/1/2 as documented. Re-run today: `CHECKS_TOTAL=33 CHECKS_FAILED=0`, `GATE=pass`, EXIT=0. |
| `evidence/196-01-check.md` | Verbatim runs, red control first | VERIFIED | Run 1 (2026-11-28, HEAD `e51050421`): 28 of 33 failed, `GATE=blocked` (the negative control; each family seen to fail). Run 2 (2026-11-30, HEAD `0796da922`): 0 failed, `GATE=pass`. Close lines `PHASE_E2E=green tests/e2e-runs/196-full`, `CLOSE=recorded 2026-11-30`. |
| `evidence/196-01-BLOCKED.md` | Owners and remedies for each failing check | VERIFIED | One row per failing check of run 1, with owning sessions. Marked `SUPERSEDED_BY=## Run (close) 2026-11-30`. |
| `STATE.md` prerequisites section | Both facts with dates and sources | VERIFIED | See truth 3. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `196-check.sh` | deployment ROADMAP + 189.1.2 evidence markers | whole-line greps (`LEGACY_ANON_STATUS_AFTER=401`, ...) | WIRED | Each marker confirmed by direct read, above |
| `196-check.sh` | root ROADMAP + 178/179 VERIFICATION frontmatter | `[x]` lines; `status: passed` inside the frontmatter block | WIRED | Confirmed by direct read, above |
| `196-01-check.md` GATE line | close record / blocked record | last run's GATE value | WIRED | Run 1 → BLOCKED.md written; run 2 → close recorded, BLOCKED superseded |

### Data-Flow Trace (Level 4)

Not applicable. The phase renders no dynamic data.

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Prerequisite gate holds on today's tree | `bash .../196-check.sh` | 33/33 pass, `GATE=pass`, exit 0, `FACT_HEAD=7c8fa68a2`, `FACT_DATE_UTC=2026-12-11T20:31:46Z` | PASS |
| Checker is read-only | `git status --porcelain \| wc -l` before/after | 46 / 46 | PASS |
| OPS-01 observation date resolvable | `git log -S'STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed'` | `64faeae5a 2026-11-29` | PASS |
| Legacy keys still declared off | `grep legacy_api_keys infra/envs/*/supabase/terraform.tfvars` | `staging/...:43:legacy_api_keys_enabled = false` | PASS |
| Current tree green on the full suite (corroboration; not a 196 criterion) | read `tests/e2e-runs/210-full-5/results.json` and `exit` | 1018 expected, 0 unexpected, 0 flaky, 0 skipped, exit 0, head `c9e7db150` (ancestor of HEAD; only two docs pages differ outside `.planning`) | PASS |

### Probe Execution

Not applicable. The phase declares no `scripts/*/tests/probe-*.sh`, and its checker was run above.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| OPS-01 | 196-01-PLAN.md | The deployment runs on Supabase publishable and secret keys: v2.17 Phase 189.1.2 executed and verified in the `deployment` workstream before this milestone's first deploy-facing phase | SATISFIED | 189.1.2 `[x]` and `status: passed` (verified 2026-11-29T14:10Z). Staging observed on the publishable key with legacy disabled on 2026-11-29 (evidence 15, `64faeae5a`), re-observed 2026-12-01 (190.1-12). tfvars still `legacy_api_keys_enabled = false`. Code on this branch (A3_1–A3_5). Recorded 2026-11-30, before 207 (2026-12-05) and 210 (2026-12-08) began. Scope: staging; the `nuorten-2027` project's key move is downstream and Phase 210's. |
| OPS-02 | 196-01-PLAN.md | v2.16 Phases 178 and 179 (executed and verified) are ticked in `.planning/ROADMAP.md`, so no v2.16 work is open that this milestone depends on | SATISFIED | Root ROADMAP `[x]` at l.2225/2226, progress rows Complete 2026-11-30, both VERIFICATIONs `status: passed` with `operator_acceptance` (2026-11-30), operator-decision record present, root STATE updated, delivered code present (B3_1–B3_5). Open human items moved to v2.18 (caveat C-1). |

No orphaned requirements: REQUIREMENTS.md maps only OPS-01 and OPS-02 to Phase 196, and the plan claims both.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `196-check.sh`, `evidence/*.md`, `196-01-SUMMARY.md` | none | TBD/FIXME/XXX | none | No debt markers |
| `196-01-SUMMARY.md` | 34 | Body opens "Outcome: BLOCKED ... Phase 196 is not closed" while frontmatter reads `outcome: COMPLETE`; the close is an appended section (l.87–96) | Info | Stale lead narrative. Misleads a skim-reader but contradicts no record. |
| `tests/e2e-runs/196-full` | n/a | The phase-end full run's directory is not on disk in any worktree (run dirs before December have been pruned) | Info | `PHASE_E2E=green` (773/773 at `94df882d2`) survives only as a record line. Not a ROADMAP criterion. The phase changed no application code, and later full runs are green (wave B 872/872; `210-full-5` 1018/1018 on disk). |
| `179-VERIFICATION.md` | 231 | `REG14_GUARD_RETIRED=` cites "Phase 196 check B3_4" for the preregister check; in `196-check.sh` that is B3_3 | Info | Cosmetic mis-reference in the v2.16 record (not this phase's file to edit) |
| `.planning/workstreams/deployment/phases/189.1.2-.../deferred-items.md` | 34 | `status: open (deferred)` left on the dependency-audit item, though a `**Closed (2026-12-01):**` note follows | Info | Unrelated to the keys move (OPS-01). Status line not updated in the deployment record. |

### Human Verification Required

None. Every criterion is a record criterion, and each was checked against records on disk. Criterion 1 asks for a *dated observation in the record*, which exists (2026-11-29, corroborated 2026-12-01). It does not ask for a fresh observation by the verifier. Staging's live key state on 2026-12-11 was not re-observed (out of bounds for this verification). The last recorded observation is 2026-12-01, and Terraform, the one writer of that setting, still declares the legacy keys off.

### Gaps Summary

None. All three success criteria hold against today's records and tree. The 196-check.sh gate re-runs green at HEAD `7c8fa68a2` (33/33). Nothing since 2026-11-30 reopened 189.1.2, 178 or 179, or re-enabled staging's legacy keys. OPS-01 and OPS-02 are satisfied. The milestone audit's "unverified" finding for Phase 196 is resolved by this report. The only follow-on is C-1: the 178/179 human items now live in Phase 206, whose own verification is the audit's other open item.

---

_Verified: 2026-12-11T20:45:00Z_
_Verifier: Claude (gsd-verifier)_
