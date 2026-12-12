---
gsd_state_version: 1.0
milestone: v2.20
milestone_name: Voter App — Readiness for Production Release
current_plan: N/A
status: planning
stopped_at: Phase 217 context gathered
last_updated: "2026-12-12T17:28:39.103Z"
last_activity: 2026-12-12 — Roadmap created (13 phases, 217-229; 55/55 requirements mapped)
progress:
  total_phases: 13
  completed_phases: 0
  total_plans: 0
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `voter-production`)")

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 217 — Theme Derivation Foundation

## Current Position

Phase: 217 of 217-229 (Theme Derivation Foundation)
Plan: Not planned yet
Status: Ready to plan
Last activity: 2026-12-12 — Roadmap created (13 phases, 217-229; 55/55 requirements mapped)

Progress: [░░░░░░░░░░] 0%

## Progress

**Phases Complete:** 0 of 13
**Current Plan:** N/A

## Performance Metrics

**Velocity:**

- Total plans completed: 0

## Accumulated Context

### Decisions

- Roadmap (2026-12-12): 13 phases. Weights (225) before live results (226). Video (221, 222) runs in parallel with branding (219, 220) after the top bar (218) and must finish before content pages (224), whose video block (D7) needs it. Small ports (227) can run at any point after 217. Analytics (228) follows weights and live results and opens with a privacy review. CLOSE-* in 229.
- Phase 218 (header and banner) starts only when the v2.19 review base is stable enough; record the base tip at its start.

### Base Tips

| Date | Event | Base | Tip |
|------|-------|------|-----|
| 2026-12-12 | Branch cut | `ship/preference-order-8-planning` | `46183e4b2` |

### Pending Todos

- Before Phase 218: confirm the review base is stable enough (research open question 16).
- Before Phase 220: check what the `contestant-production` workstream has landed for instance-branded account mail.

### Blockers/Concerns

- The moving review base: each restack invalidates the comparison with the last full E2E run.

## Session Continuity

**Stopped At:** Phase 217 context gathered
**Resume File:** .planning/workstreams/voter-production/phases/217-theme-derivation-foundation/217-CONTEXT.md
