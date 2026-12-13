---
gsd_state_version: 1.0
milestone: v2.22
milestone_name: Multi-Tenant Foundations
status: executing
stopped_at: "Phase 266 planned (7 plans, plan check passed on the second round); its operator round is open, plans written at the ★; 265, 267 and 268 not planned"
last_updated: "2026-12-13T19:14:20.331Z"
last_activity: 2026-12-13 -- Phase 266 planning complete
progress:
  total_phases: 15
  completed_phases: 4
  total_plans: 23
  completed_plans: 16
  percent: 33
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `multi-tenant`): v2.22 …", updated 2026-12-13) and `.planning/workstreams/multi-tenant/ROADMAP.md`

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 260 (Configuration Audit); wave A (260, 261, 262, 263, 264) can start together

## Current Position

Phase: 265 of 274 (Request-Scoped Project Resolution) — next; 266 can start now, 265, 267 and 268 build on review-branch fixes
Plan: Phase 266 — 7 plans in 6 waves, checked (`266-PLAN-CHECK.md`, passed on the second round); `266-OPERATOR-ROUND.md` open, every plan written at its ★
Status: Ready to execute
Last activity: 2026-12-13 -- Phase 266 planning complete

Progress: [░░░░░░░░░░] 0%

## Accumulated Context

- Source audit: `.planning/research/multi-tenant/AUDIT.md` (operator rulings of 2026-12-13 in § 12).
- Prerequisites on `akita-ship-wip`: XC-4 (`projectClosed`), SRV-1 (static-file mode deleted), XC-56 (request-scoped i18n state). That branch has diverged from this one since `146c14b1d`; they arrive by rebase after it merges to `main`. Phases 260, 261, 263, 264 and 266 do not wait on them.
- 2026-12-13: Phase 260 plan 01 executed (CONFIG-AUDIT.md and its completeness check; 86 inputs: 21 per project, 64 deployment-wide, 1 per project and secret); plan 02 waits on the operator's choice of what Phase 267 moves. Phase 261 executed (GLOBAL-CONTESTANT-USERS.md, recommending a cross-project contestant home after v2.22); operator review pending.
- Rulings of 2026-12-13 on Phases 260 and 261: Phase 267 also adds an analytics-off switch (CFG-04) and an enabled-features keyword list, first keyword `llm`, written by account and global admins only (CFG-05); the cross-project contestant home is accepted for the milestone after v2.22; session cookies stay per host; the follow-up also covers joining invitation and bank-ID accounts, careful one-identification sign-up across grouped projects (same or stronger method only), shared election and constituency definitions, and possibly global entities with answers filtered per project.
- Rulings of 2026-12-13 on the review: one central host serves the Admin App and the bank-ID callback; admin contact with opt-in and copies; a project admin sees fellow admins; one shared mail sender; full admin is the global grant; per-project figures from logs (OBS-01); `host` mode is Supabase only.
- Last full E2E run: `tests/e2e-runs/264-full`, 1034/1034 on the integrated tip `363314e97` (1028 plus the six tenant-wildcard tests of `auth-service-contract`), with `264-full-consent-free` 7/7. An earlier run on the unchanged tip, `262-baseline-2`, was red (the contestant journey test hit its 240 s ceiling, 530 did not run) while three executors were loading the 4-CPU host; it passed in `264-full` on a quiet host. No cause other than the load was established.
- Migration `00029_tenancy_data_model.sql` must be renumbered at the next rebase: `origin/feat/admin-content-editing` now has its own `00029`.
- Known red on the base: `apps/frontend/src/lib/components/labelWrap.test.ts` fails on the unchanged branch (two admin formField components); not this workstream's.
- Earlier full E2E run on record (base branch): `tests/e2e-runs/242-full`, 1028/1028 at `32d4a3a23`. Phase 262 re-confirms the baseline on this branch's tip before its first code commit if the base has moved.
- Waves: A = 260, 261, 262, 263, 264; B = 265, 266, 267, 268; C = 269, 270, 271, 272, 273; D = 274.
- External dependency: Phase 269's STATIC-04/05 wait on v2.20 BRAND-01/02 reaching this branch's base.
- Operator touchpoints: 260 (confirm CFG-01 priorities), 261 (review IDP-01), 264 (Terraform/AWS and hosted Supabase applies), 272 (provider registration of the central callback), 274 (CLOSE-03 upgrade proof on scratch or hosted staging).

## Session Continuity

Last session: 2026-12-13
Stopped at: Roadmap created; next step `/gsd:plan-phase 260` (or any wave A phase)
Resume file: None
