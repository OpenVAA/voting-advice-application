---
created: 2026-11-15T00:00:00.000Z
title: The grant-holder arm of invitation_link_request may read every row of auth.users for a link request that finds no open invitation - unconfirmed sequential scan
area: database
severity: minor
source: Phase 174 (the scan paragraph of the todo 2026-10-07-174-no-per-caller-limit-on-the-anonymous-invitation-operations, filed by 174-10); moved here by plan 188-16 when that todo closed (phase 188, E-07)
owner: a later database phase
files:
  - apps/supabase/supabase/schema/506-invitation-rpcs.sql
  - apps/supabase/supabase/migrations/00023_invitation_caller_limit.sql
tags: [contestant, supabase, improvement]
keywords: [invitation-link-request, auth-users, sequential-scan, index, performance]
resolves_phase: 198
---

## Problem

Inferred from the index definitions of `auth.users` and not measured with an `EXPLAIN`: the grant-holder arm of `invitation_link_request` compares `lower(btrim(u.email))`, which neither `users_email_partial_key` nor `users_instance_id_email_idx` serves, so each link request without a code that finds no open invitation reads every row of `auth.users`.

When this was filed in phase 174, nothing limited how often an anonymous caller could ask, so the scan was one any caller could cause at will. Since phase 188 the per-caller limit bounds that: `account-access` takes a slot of `public.invitation_caller_take` (migration `00023_invitation_caller_limit.sql`) before any work of `request-link`, 30 takes per caller per project per 10 minutes across `check-code`, `request-link` and `request-recovery`, keyed on `cf-connecting-ip` behind Cloudflare. It was seen refusing one caller at its 31st call on the hosted function while another was answered (`.planning/workstreams/deployment/phases/188-relay-on-the-deployed-stack-and-the-per-caller-limit/evidence/188-16-hosted-limit.md`). A single caller can therefore cause the scan at most 30 times in 10 minutes. A caller with many addresses, or many callers, still can cause it more often, and a deployment not behind Cloudflare has no per-caller limit at all.

## Solution

- Confirm the scan with `EXPLAIN` on a database holding a realistic number of users.
- Then either compare `u.email` with the already-normalised argument so an existing index serves it (first confirm that the auth service stores addresses trimmed and lower-cased; that is assumed here, not measured), or add an expression index, or stop the grant-holder arm from running for an address with no account.

## Resolution

Resolved 2026-11-28 by Phase 198 (PERF-02), plans 198-01 and 198-03.

- **Confirmed first, then fixed.** At 5000 accounts the old `lower(btrim(u.email))` predicates planned `Seq Scan on users` (`.planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-01-probe.md`).
- **Migration:** `apps/supabase/supabase/migrations/00006_account_lookup_indexes.sql` (commits `3fe2cd6f1` and `f4355b5b3`). The grant-holder lookup `email_holds_grant_in_project` and `caller_pending_email_taken` now compare `lower(email)` under the nil instance id, the form GoTrue's own `users_instance_id_email_idx` serves. `identity_account_find` reads a trigger-kept, indexed `private.identity_match_values`. No index is created on an auth table.
- **pgTAP proof:** `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql` (32 assertions). Over 5000 seeded accounts it counts `pg_stat_xact_all_tables` seq-scan deltas around one real link request, one recovery request, both `identity_account_find` arms and the pending-address check.
  - **Red** on the old schema: every `auth.users` seq-scan assertion was `not ok` (2, 5, 7, 9, 14).
  - **Green** after the migration: `Files=66, Tests=3051`, PASS.
  - The verbatim TAP of both is in `evidence/198-01-db.md`.
- **Browser proof:** link requests, recovery, registration, bank sign-in and the protected apps are green on the final code. See the one run covering all 30 affected projects, 750 passed, in `evidence/198-03-e2e.md`.
