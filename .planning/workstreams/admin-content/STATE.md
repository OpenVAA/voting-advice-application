---
gsd_state_version: 1.0
milestone: v2.21
milestone_name: Admin App — Component Harmonisation & Question Editing
status: planning
last_updated: "2026-12-12T17:00:00.000Z"
last_activity: 2026-12-12 -- Phase 240 context gathered; Phase 242 planned (3 plans)
progress:
  total_phases: 9
  completed_phases: 0
  total_plans: 3
  completed_plans: 0
  percent: 0
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `admin-content`): v2.21 …", updated 2026-12-12) and `.planning/workstreams/admin-content/ROADMAP.md`

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 240 — Admin component audit and library decision (Phase 242, draft questions and categories, can start in parallel: wave A)

## Current Position

Phase: 240 of 240–248 (Admin Component Audit and Library Decision), 1st of 9
Plan: 0 of 3 (planned; ready to execute)
Status: Ready to execute
Last activity: 2026-12-12 — Phase 240 context gathered (`240-CONTEXT.md`); Phase 242 planned (3 plans, `242-01..03-PLAN.md`), ready to execute

Progress: [░░░░░░░░░░] 0%

## Progress

**Phases Complete:** 0 of 9
**Current Plan:** N/A
**Last full run on record:** `tests/e2e-runs/v2.19-debt-full`, 1027/1027 at `36e24477b` (v2.19 milestone close). It is the baseline for the first phase's deltas.

## Accumulated Context

### Decisions

- Phase numbering: 240 and up are reserved for `admin-content`; 217–229 are v2.20's (`voter-production`).
- Operator rulings 2026-12-12 (D1–D7) are recorded in `REQUIREMENTS.md`: drafts on both tables; CSV + JSON with XLSX as Phase 247's final separable plan; no audit; library decided by Phase 240; choices in one JSON CSV cell; new imported questions as drafts; no rolled-back server dry run.
- Roadmap re-cut from SUMMARY's 240–247 sketch: the integrity guards (MODEL-05/06) split from drafts into Phase 243; the interchange phase (244) carries only the format, `bulk_import` link keys and dev-seed loading; all import logic (merge, preview, draft categories, all-or-nothing commit) is in Phase 247.

### Coordination with v2.20

- Branch base: `146c14b1d` (v2.19 tip, `feat/preference-order-question`). Record the old base tip here before each `git rebase --onto`.
- v2.20 owns the Admin front page, `Header.svelte`, `Layout.svelte` and the branding editor; this workstream adds only the AdminNav fixes (240), one nav item and one front-page card (245). Single owner per shared file to be confirmed and recorded by Phase 240.
- Migration numbers after `00026` collide with v2.20's; re-check before each phase closes and at CLOSE-04.

### Pending Todos

None for this workstream beyond the requirements.

### Blockers/Concerns

- MODEL-03's "voter preview": read as the voter app viewed by a signed-in admin; Phase 242's plan pins it with an admin-equals-anonymous `get_questions` pgTAP test (resolved in planning).
- Phase 242 open item for the operator: draft reads gated on `project.edit_questions` (same permission as writes) trips lint 9001; the plan adds two `SAME_PERMISSION_ALLOW` entries in `lint-schema.mjs` (a security surface) instead of a new read-drafts permission.

## Session Continuity

**Stopped At:** Phase 240 context gathered; Phase 242 planned
**Resume File:** .planning/workstreams/admin-content/phases/240-admin-component-audit-and-library-decision/240-CONTEXT.md
