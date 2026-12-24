---
phase: 275-admin-flows-across-hosts
plan: 02
requirements: [ACC-08, RES-07]
completed: 2026-12-23
---

# Phase 275 Plan 02: The database Summary

Commits: `4732cfc805`

Migration `00047_admin_flows_across_hosts.sql`: `private.claim_open_invitations` is the one claim body, behind `claim_invitations(uuid)` and the new `claim_admin_invitations()`; `admin_recovery_link_request` also answers `sign-in` for an address only invited to administer a project; `admin_project_host(uuid)` answers a project's primary host to a holder of an Admin App grant that reaches it.

`99b-admin-flows-across-hosts.test.sql` (33 tests) was red before the migration. Full pgTAP: 109 files, 5189 tests, PASS.

Hand-over: `feat/v2.18-contestant-production` has migrations up to `00052`, so `00047` needs a new number at the merge.
