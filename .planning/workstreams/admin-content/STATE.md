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
- v2.20 owns the Admin front page, `Header.svelte`, `Layout.svelte` and the branding editor; this workstream adds only the AdminNav fixes (240), one nav item and one front-page card (245). The single owner of each shared file is recorded in § v2.20 ownership below (Phase 240).
- Migration numbers after `00026` collide with v2.20's; re-check before each phase closes and at CLOSE-04.

#### v2.20 ownership (recorded by Phase 240)

| File or resource | Owner | What the other workstream may do |
|---|---|---|
| `apps/frontend/src/routes/admin/(protected)/+page.svelte` (Admin front page) | v2.20 (FRONT-04) | admin-content adds one Questions card late in Phase 245, after re-checking v2.20's version of the file; nothing else. |
| same file: exception | Phase 240 removed the disabled factor-analysis `Button` (6 lines, `bc53df3f1`) | At rebase, take v2.20's version of the file and delete any `AdminAppFactorAnalysis` link it still has. Its hard-coded "Jobs Monitoring" button label is left to the owner: `t('adminApp.jobs.title')` now says "Jobs Monitoring" in all seven locales (keep the en text: E2E fixtures find the admin home by that link name). |
| `apps/frontend/src/lib/layouts/main/Header.svelte` | v2.20 (BAR-01) | Nothing. |
| `apps/frontend/src/lib/layouts/main/Layout.svelte` | v2.20 (BAR-01) | Nothing. |
| `apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte` | admin-content (240 fixes, 245 Questions item) | v2.20 restyles it only through the shared header and navigation components; it adds no item without coordination. |
| `apps/frontend/messages/*/adminApp.common.json` | v2.20 | admin-content adds keys only in its own namespaced files (`adminApp.questions.json`, `adminApp.import.json`, a kit file). |
| Migration numbers after `00026` | whichever branch merges first | The other renumbers at merge (242 took `00027`); each phase re-checks `origin/feat/voter-production-readiness`'s `migrations/` before it closes, and CLOSE-04 after the last rebase. |
| `app_settings` keys | v2.20 (branding) | admin-content adds no key without coordination. |

### Pending Todos

None for this workstream beyond the requirements.

### Coordination items for the operator

- Carry this pointer to `feat/voter-production-readiness`'s workstream STATE.md (this session pushes no other branch): "Shared-file ownership with v2.21 (admin-content) is recorded in `feat/admin-content-editing`'s `.planning/workstreams/admin-content/STATE.md` § v2.20 ownership; v2.21's Phase 240 removed the factor-analysis link from the Admin front page (resolution in that table)."

### Blockers/Concerns

- MODEL-03's "voter preview": read as the voter app viewed by a signed-in admin; Phase 242's plan pins it with an admin-equals-anonymous `get_questions` pgTAP test (resolved in planning).
- Phase 242 open item for the operator: draft reads gated on `project.edit_questions` (same permission as writes) trips lint 9001; the plan adds two `SAME_PERMISSION_ALLOW` entries in `lint-schema.mjs` (a security surface) instead of a new read-drafts permission.

## Session Continuity

**Stopped At:** Phase 240 context gathered; Phase 242 planned
**Resume File:** .planning/workstreams/admin-content/phases/240-admin-component-audit-and-library-decision/240-CONTEXT.md
