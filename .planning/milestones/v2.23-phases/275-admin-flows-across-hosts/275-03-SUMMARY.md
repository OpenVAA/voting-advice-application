---
phase: 275-admin-flows-across-hosts
plan: 03
requirements: [ACC-08]
completed: 2026-12-23
---

# Phase 275 Plan 03: Mail and claim on the central host Summary

Commits: `32a80e8c2d`

The deployment-scope recovery mails a sign-in link (`adminSignIn`) to an invited address and a recovery link to a holder. A projectless sign-in, by password or by link, claims through a writer that names no project, and admission counts the grants just claimed beside the token's.

The conformance guard on `centralRecovery.ts` was reworded: it used to forbid any mail but `recovery`, and now holds that which mail goes out is the database's answer alone. Recovery still never creates an account.
