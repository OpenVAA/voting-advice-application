---
phase: 264
plan: 05
requirements: [INFRA-03]
status: task 1 complete; task 2 (operator) pending
---

# 264-05 Summary

## Task 1, run by the orchestrator (2026-12-13), on the integrated tip `363314e97`

- **Red first** (`tests/e2e-runs/264-red-auth-contract`): with the auth service still started from the old redirect list, `auth-service-contract` gave 2 failed, 6 passed. The two failures were "the tenant wildcard admits a new subdomain: the unprefixed confirm page" and "...: a locale-prefixed confirm page"; the four "refuses" tests and the two existing tests passed.
- **Green** after the stack restart (`264-green-auth-contract`): 8 passed.
- **Full run** `264-full`: 1034 passed, 0 failed, 0 did not run (1028 plus these six). Consent-free `264-full-consent-free`: 7 passed.
- Observed: the local Supabase CLI starts with a `*` in a redirect host (the local half of assumption A8).

Deviation: `invitation-contract` and `invitation-landing` were not run separately; the full run covers them.

## Task 2, the operator's

Pending. Nothing has been applied to AWS or the hosted Supabase project. `264-HUMAN-UAT.md` lists what the first apply must show (A1 to A10 and roadmap criterion 4), and `infra/README.md` § Applying a tenant zone gives the order: bootstrap root, AWS root, Supabase root. Phase 264 is not complete until that observation is recorded.
