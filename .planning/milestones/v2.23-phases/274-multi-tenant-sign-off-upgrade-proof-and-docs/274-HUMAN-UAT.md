---
status: pending
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
source: [274-05-SUMMARY.md, 274-VERIFICATION.md]
started: 2026-12-22T07:00:00Z
updated: 2026-12-22T07:00:00Z
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
  gap_snapshot: "pending::scenarios=2"
---

## Current Test

[awaiting the operator]

## Tests

### 1. The hosted upgrade of a single-project deployment on staging
expected: Staging pushed to `00037` and deployed from a v2.21 image is observed with `upgrade/snapshot.sh` adapted to the hosted URLs. Then `infra/scripts/push-migrations.sh` applies exactly `00038`-`00046`, `supabase functions deploy` deploys the five functions, and the tip's image is deployed, with no Terraform input, function secret, task variable or setting changed. The second observation differs only by the allowlist (A1-A14 and the amendments in 274-UPGRADE-PROOF.md) and `project_domains` holds 0 rows. A support ticket filed there reaches `support-notify` through the hosted `pg_net`.
result: [pending]

### 2. Operator review of Phase 274's reversible executor choices
expected: Each item of 274-07-SUMMARY § Pending operator review accepted or sent back: the three address prefixes and the empty `_scratch/`; Terraform providers from a hash-checked mirror; `compare.sh`'s A2a rule added after the observation; test (7) finding its controls in the page's own language (`6a3c389a2`).
result: [pending]

## Summary

total: 2
passed: 0
issues: 0
pending: 2
skipped: 0
blocked: 0

## Gaps
