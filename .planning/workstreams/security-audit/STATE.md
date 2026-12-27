---
gsd_state_version: 1.0
milestone: v2.26
milestone_name: Security Audit and Policy
current_phase: 320
current_plan: 320-01
status: wave_1_built_awaiting_operator
stopped_at: Wave 1 of the fixes built; merge, deploy and later waves wait for the operator
last_updated: "2026-12-27T09:30:00.000Z"
last_activity: 2026-12-27 — milestone defined; standards register, system description and policy 0.1 written
progress:
  total_phases: 11
  completed_phases: 11
  total_plans: 1
  completed_plans: 0
  percent: 100
---

# Project State

## Project Reference

See `REQUIREMENTS.md` (rulings R1–R3, defaults A1–A6) and `ROADMAP.md` beside this file.

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 310. The standards are fixed (`security/STANDARDS.md`), the system is described in a first version (`security/SYSTEM.md`), and the policy exists at 0.1 (`security/POLICY.md`).

## Current Position

**Wave 1 of `security/REMEDIATION.md` was built on 2026-12-27** on the operator's choice ("Build wave 1 now"), commits `9f6d8ab73` to `11f3ddf80` and the record after them. Not merged, not deployed. Waves 2 and 3 and the hosted service's findings are not approved. Left for the operator: the repository's settings (secret scanning with push protection, required checks, private vulnerability reporting), the names in `CODEOWNERS`, the security contact. Left for each deployment: a Terraform apply and one bank sign-in on the live identity provider.

All phases 310–320 are complete. Phase 320 (the hosted service) is recorded in the private repository only: `infra/envs/saas/SECURITY-AUDIT.md` on vaa-saas branch `claude/project-thread-coim79` (from `claude/project-thread-h0zeo4` at `17a5d5b51`), 7 findings of its own. For this repository: both registers fully judged, `security/FINDINGS.md` with F-001 to F-040 (4 high, 21 medium, 15 low), `GDPR.md`, `AI-ACT.md`, `OTHER-STANDARDS.md`, `REMEDIATION.md` (three waves), `POLICY.md` 1.0 proposed with a status per rule, a section in `.agents/code-review-checklist.md`. No application code was changed (default A1); every fix waits for the operator.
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
