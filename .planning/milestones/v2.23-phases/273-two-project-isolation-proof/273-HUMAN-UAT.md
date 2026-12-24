---
status: pending
phase: 273-two-project-isolation-proof
source: [273-VERIFICATION.md]
started: 2026-12-21T12:58:00Z
updated: 2026-12-21T12:58:00Z
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  gap_snapshot: "pending::scenarios=1"
---

## Current Test

[awaiting the operator]

## Tests

### 1. Operator review of Phase 273's reversible executor choices
expected: Each item of 273-06-SUMMARY § Pending operator review (273-01 .. 273-05) accepted or sent back, notably: the host-mode gate reading the database mapping before the served-checkout check (fix `d4ea4061b`, so W2/W3 abort with 0 preflight success lines); the test's console capture set up at module level; `project_for_host` read anonymously over PostgREST rather than with the service role; no dependency for `scratch-two-project-isolation`; the P1 patch as three hunks and P2 in double quotes; `pageAnswer` reading the first answer of a redirect chain; P4 and P5 as two-hunk patches; the seeded P5 run's one-off scripts kept outside the repository and the suite project's `app_settings.settings` row saved and restored by hand; Mailpit keeping the green runs' notices, read by ticket reference.
result: [pending] (2026-12-22: left for the milestone close, no answer in the Phase 274 round)

### 2. The two CLAUDE.md sentences handed back
expected: The operator accepts (and applies) or declines the sentence proposed in 273-01-SUMMARY § Handed back for CLAUDE.md § E2E preflight (the host-mode gate: database mapping, served project, resolution by host), and the addition proposed in 273-02-SUMMARY § Handed back naming `scratch-two-project-isolation` in CLAUDE.md's host-mode paragraph (both host-mode flags). CLAUDE.md is unchanged since the phase start.
result: resolved — applied by 35c89b3b5

## Summary

total: 2
passed: 1
issues: 0
pending: 1
skipped: 0
blocked: 0

## Gaps
