---
phase: 196
slug: prerequisites-verified
status: approved
nyquist_compliant: true
wave_0_complete: false
created: 2026-11-28
---

# Phase 196 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Read-only bash checker `196-check.sh`, printing `CHECK_<id>=pass\|fail` and exiting 1 on any fail |
| **Config file** | none (Wave 0 creates the checker) |
| **Quick run command** | `bash .planning/workstreams/contestant-production/phases/196-prerequisites-verified/196-check.sh` |
| **Full suite command** | same (under 10 s; no stack, no Docker, no E2E). Phase-end E2E, PASS path only: `openvaa-stack-up` then `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/196-full --no-db-reset --no-watch` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run the checker
- **After every plan wave:** Run the checker
- **Before `/gsd:verify-work`:** The checker must print every line `pass`
- **Max feedback latency:** 10 seconds

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| OPS-01 | 189.1.2 ticked in the deployment ROADMAP, VERIFICATION `status: passed`, a SUMMARY for every `189.1.2-NN-PLAN.md` (count derived from the PLAN files, gap plans included) | record check | `196-check.sh` A1.* | ❌ W0 | ⬜ pending |
| OPS-01 | Staging evidence markers, whole-line anchored: `LEGACY_ANON_STATUS_AFTER=401`, `SITTING_B=complete` and no `SITTING_B=rolled-back`, `STAGING_ON_NEW_KEYS_WITH_LEGACY_DISABLED=observed`, `PUBLIC_READ_AFTER=20[06]`, `SERVED_KEY_SHAPE_AFTER=sb_publishable` (13 evidence), observation dated by the commit that added the `observed` line | evidence-marker check | `196-check.sh` A2_1a-d, A2_2a-c, A2_3a-c, A2_4, A2_5 | ❌ W0 | ⬜ pending |
| OPS-01 | Tree uses the new key names; migration 00006 present; no `sb_secret_` literal | tree check | `196-check.sh` A3.*, `node scripts/assert-env-names-current.mjs .env.example` | ❌ (guard arrives with 189.1.2) | ⬜ pending |
| OPS-02 | Phases 178/179 `[x]` in the root ROADMAP, progress rows Complete, VERIFICATION `status: passed` | record check | `196-check.sh` B1.* | ❌ W0 | ⬜ pending |
| OPS-02 | Tree holds their delivered code | content check | `196-check.sh` B3.*, `node scripts/assert-e2e-coverage-tags.mjs` | partly | ⬜ pending |
| Criterion 3 | Workstream STATE records both prerequisites with dates and sources | record check | `196-check.sh` C1; Task 3 verify greps STATE.md for the sources | ❌ W0 | ⬜ pending |
| Phase end (PASS path) | One complete full-suite E2E run on this branch is green and non-void before any tick | full E2E | `yarn build`, `openvaa-stack-up`, then `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/196-full --no-db-reset --no-watch`; judged against `189.1.2-16-closing-e2e.md` (`E2E_FULL_RUN=`, `E2E_PASSED=`); Task 3 verify requires `PHASE_E2E=green` in the last `## Run` section | ✅ wrapper exists | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

**Negative control:** a run on today's tree is red on A1, A2, A3, B1 and B3_5 and green on B3_1–B3_4 and C1 (expected, both prerequisites open); 33 `CHECK_` lines. Its verbatim output is kept as `evidence/196-01-check.md`. The close is a later green run of the same script.

---

## Wave 0 Requirements

- [ ] `196-check.sh`, with its red control captured on the day it is written
- [ ] `evidence/196-01-check.md` format: verbatim output, HEAD, UTC date, and the owning session for each failing line

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Operator accepts 178/179 open UAT items so their verifications reach `passed` | OPS-02 | Operator decision, made in the v2.16 session | Done upstream; Phase 196 only checks the resulting `status: passed` |

**E2E:** no targeted runs (no code, spec, fixture or route change). On the PASS path only, Task 3 runs `yarn build` (required by `--no-watch`) and `openvaa-stack-up`, then makes the phase-end full-suite run on this branch before ticking, judged against 189.1.2's phase-end run (`evidence/189.1.2-16-closing-e2e.md`, `E2E_FULL_RUN=`/`E2E_PASSED=`; deltas 0): green required (no failed, no did-not-run), void runs (exit 8) re-run under a new run dir; it does not wait for the PERF-05 close gate (196 is exempt). On the BLOCKED path no run is made. A red phase-end run is a valid blocked outcome (BLOCKED record § Phase-end E2E, STATE Status pointing at it, nothing ticked); a later green close marks the BLOCKED record `SUPERSEDED_BY=`. 189.1.2's own closing run (`E2E_GATE=green`) is still checked (A2_3b).

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies (Tasks 1-3 each carry one)
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references (Task 1 creates the checker)
- [x] No watch-mode flags (`--no-watch` on the phase-end run)
- [x] Feedback latency < 10s (checker; the phase-end full run is the one exception, PASS path only)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-11-28 (revision after plan check)
