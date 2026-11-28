---
phase: 196
slug: prerequisites-verified
status: draft
nyquist_compliant: false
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
| **Full suite command** | same (under 10 s; no stack, no Docker, no E2E) |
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
| OPS-01 | 189.1.2 ticked in the deployment ROADMAP, VERIFICATION `status: passed`, 19 SUMMARYs | record check | `196-check.sh` A1.* | ❌ W0 | ⬜ pending |
| OPS-01 | Staging evidence markers (publishable key, legacy key 401, dated) | evidence-marker check | `196-check.sh` A2.* | ❌ W0 | ⬜ pending |
| OPS-01 | Tree uses the new key names; migration 00006 present; no `sb_secret_` literal | tree check | `196-check.sh` A3.*, `node scripts/assert-env-names-current.mjs .env.example` | ❌ (guard arrives with 189.1.2) | ⬜ pending |
| OPS-02 | Phases 178/179 `[x]` in the root ROADMAP, progress rows Complete, VERIFICATION `status: passed` | record check | `196-check.sh` B1.* | ❌ W0 | ⬜ pending |
| OPS-02 | Tree holds their delivered code | content check | `196-check.sh` B3.*, `node scripts/assert-e2e-coverage-tags.mjs` | partly | ⬜ pending |
| Criterion 3 | Workstream STATE records both prerequisites with dates and sources | record check | `196-check.sh` C.* | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

**Negative control:** a run on today's tree is red on A1–A3, B1 and B3 (expected, both prerequisites open). Its verbatim output is kept as `evidence/196-01-check.md`. The close is a later green run of the same script.

---

## Wave 0 Requirements

- [ ] `196-check.sh`, with its red control captured on the day it is written
- [ ] `evidence/196-01-check.md` format: verbatim output, HEAD, UTC date, and the owning session for each failing line

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Operator accepts 178/179 open UAT items so their verifications reach `passed` | OPS-02 | Operator decision, made in the v2.16 session | Done upstream; Phase 196 only checks the resulting `status: passed` |

**E2E:** none in this phase (no code, spec, fixture or route change; exempt from the PERF-05 close gate). The tree's E2E state comes from the closing full run that 189.1.2 records (`E2E_GATE=green`).

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 10s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
