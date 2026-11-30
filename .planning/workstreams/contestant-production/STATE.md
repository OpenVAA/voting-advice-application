---
gsd_state_version: 1.0
milestone: v2.18
milestone_name: Contestant App — Production Readiness for Nuorten vaalikone 2027
status: ready_to_plan
last_updated: "2026-11-28T16:00:00.000Z"
last_activity: 2026-11-28
progress:
  total_phases: 16
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `contestant-production`): v2.18 …", updated 2026-11-28)

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Wave A — Phases 196, 197, 198, 199, 200 (no dependencies on each other)

## Current Position

Phase: 196 (Prerequisites Verified), 1 of 15; wave A (196–200) can start in parallel
Plan: — (not planned)
Status: Ready to plan
Last activity: 2026-11-28 — Roadmap created: 15 phases (196–210) in 5 parallel waves, 39/39 requirements mapped

Progress: [░░░░░░░░░░] 0%

## Progress

**Phases Complete:** 0 of 15
**Current Plan:** N/A

## Accumulated Context

### Decisions

- Phase numbering starts at 196 (181–190 are v2.17's, 191–195 the `nuorten-2027` workstream's).
- OPS-01 is executed in the `deployment` workstream (Phase 189.1.2); Phase 196 only verifies and records it. OPS-02's ticking of v2.16 Phases 178 and 179 belongs to the root record; Phase 196 verifies it.
- PERF-05 is Phase 197 because every later phase's closing full E2E run depends on it.
- Operator ruling (2026-11-28): maximise parallelism (explicit true dependencies, five waves A–E) and batch operator interventions (wave C: Phase 206 review/walk/browser sitting and Phase 207 Terraform/AWS staging sessions; wave E: Phase 210 rehearsal, production checks, approval). Terraform/AWS steps are operator-attended sessions on the operator's machine.
- Every phase except 196 and 197 closes only after PERF-05 (197) is green; their work runs in parallel with it.
- PERF-04 sits with LOAD-05/06 in Phase 207 (one staging session, PERF-04 before the load run); LOAD follows PERF-02/03 (198) and the UX work (205), and precedes the runbook (210). ADMIN-04 is Phase 208 (wave C), ADMIN-05/06 Phase 209 (wave D). OPS-04 is last (210).
- A11Y-10 sits in automated Phase 200; A11Y-13 joins the manual sitting of Phase 206 with I18N-10, I18N-11 and A11Y-08.
- Operator decisions on the privacy review (2026-11-30): linked answers are personal data collected on explicit Article 9 consent, with texts built from the live settings (Q7); pageviews are counted by the server and duration-bearing view events wait for consent (Q1–Q3); the Contestant App and the Admin App each get a separate, unticked opt-in (Q4, Q5).

### Roadmap Evolution

- Phase 211 added (2026-11-30): Privacy Compliance — Consent, Pageview and Retention (PRIV-01..09), wave B after Phase 198, from a legal first pass; Phase 206 now also waits for it. Developed on branch `feat/privacy-compliance` off `planning/v2.18-contestant-production`.

### Blockers / Concerns

- Phase 196 waits on v2.17 Phase 189.1.2, still open in `.planning/workstreams/deployment/ROADMAP.md`.
- Phases other than 196 and 197 cannot close until PERF-05 is fixed (cardinal E2E rule).

## Session Continuity

**Stopped At:** Roadmap created
**Resume File:** None
**Next:** `/gsd:plan-phase 196 --ws contestant-production` (and 197–200 in parallel)
