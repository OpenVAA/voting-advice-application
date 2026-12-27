---
gsd_state_version: 1.0
milestone: v2.26
milestone_name: Security Audit and Policy
current_phase: 319
current_plan: 319-01
status: in_progress
stopped_at: ASVS register complete (253 judged), findings F-001 to F-040
last_updated: "2026-12-27T09:30:00.000Z"
last_activity: 2026-12-27 — milestone defined; standards register, system description and policy 0.1 written
progress:
  total_phases: 11
  completed_phases: 8
  total_plans: 1
  completed_plans: 0
  percent: 30
---

# Project State

## Project Reference

See `REQUIREMENTS.md` (rulings R1–R3, defaults A1–A6) and `ROADMAP.md` beside this file.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 310. The standards are fixed (`security/STANDARDS.md`), the system is described in a first version (`security/SYSTEM.md`), and the policy exists at 0.1 (`security/POLICY.md`).

## Current Position

Phase: 319 of 310–320 (ordered findings, fix plan, policy 1.0). Phases 311–318 are complete (`security/OTHER-STANDARDS.md`) (AI Act: `security/AI-ACT.md`, from secondary sources) (GDPR: `security/GDPR.md`, templates in `security/templates/`): `security/registers/aisvs-1.01.csv` has a verdict on all 167 rows (128 not applicable, 26 fail, 8 pass, 4 partial, 1 deployment); `security/registers/asvs-5.0.0.csv` has a verdict on all 253 rows (131 pass, 38 partial, 36 fail, 35 not applicable, 13 deployment), `security/FINDINGS.md` holds F-001 to F-040.
Branch: `claude/project-thread-coim79`, cut from `claude/project-thread-c82y0e` at `6be8b3771`. No pull request.

## Evidence runs (2026-12-27, local stack at 6be8b3771)

- pgTAP: 123 files, 5653 tests, all pass.
- Anonymous runtime probes of REST, RPC and GraphQL: no row readable or writable beyond the public ones; `pg_graphql` not enabled locally.
- DOMPurify run of `sanitizeHtml` (F-002). `yarn npm audit`: 0 high or critical, 10 moderate, 4 low.

## Left open

- Phase 310: the _(to confirm)_ lines of `security/SYSTEM.md` (closed during Phases 314 and 315, which read the same code).
- `claude/project-thread-c82y0e` is receiving review fixes in the connected-programs code: rebase when that thread reports done and re-judge V10.3.2, V10.4.9, V10.7.x and F-017.
- For Phase 318: the container image sets no `USER` (runs as root); IAM policies not walked.
- Kalle has not named a security contact, nor said whether a lawyer reads the GDPR and AI Act parts.
