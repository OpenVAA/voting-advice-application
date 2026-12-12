---
phase: 198-account-lookups-and-session-round-trip
plan: 01
subsystem: database
tags: [supabase, postgres, pgtap, performance, auth, migration]
requires: []
provides:
  - private.identity_match_values (indexed side table of identity match values, kept by a trigger on auth.users)
  - indexable account lookups in email_holds_grant_in_project, identity_account_find and caller_pending_email_taken
  - migration 00006_account_lookup_indexes.sql
  - pgTAP proof 60-account-lookup-indexes.test.sql
affects: [198-03 (targeted E2E for bank-auth, contestant-identity-provider and a registration project), 207 (LOAD runs on staging)]
tech-stack:
  added: []
  patterns:
    - "Index-use proof: pg_stat_xact_all_tables seq_scan/idx_scan deltas around one real call, over 5000 seeded rows"
    - "Project-owned side table plus a SECURITY DEFINER trigger on auth.users, because hosted Supabase refuses indexes on auth tables"
key-files:
  created:
    - apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql
    - apps/supabase/supabase/migrations/00006_account_lookup_indexes.sql
    - .planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-01-probe.md
    - .planning/workstreams/contestant-production/phases/198-account-lookups-and-session-round-trip/evidence/198-01-db.md
  modified:
    - apps/supabase/supabase/schema/506-invitation-rpcs.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/39c-invitations-service-helpers.test.sql
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
decisions:
  - "The grant-holder and pending-address lookups compare lower(email) under the nil instance id, GoTrue's own indexed form (users_instance_id_email_idx); the stored address is not btrim'd"
  - "The identity match value is indexed in private.identity_match_values, written only by the trigger sync_identity_match_value on auth.users; no index is created on any auth table"
  - "identity_account_find's match arm orders holders by a correlated primary-key read of created_at, so it never plans a sequential scan of auth.users, whatever the statistics"
  - "caller_pending_email_taken is part of the same migration (open question 2 of the research)"
  - "File 60 seeds one grant per seeded account, so that the grant-holder lookup is planned as in a project where every candidate holds a grant"
metrics:
  duration: "~1h45m (17:36-19:25 UTC 2026-11-28), about 35 min of it waiting on the shared lock"
  completed: 2026-11-28
  tasks: 3
  files: 10
---

# Phase 198 Plan 01: Account lookups served by indexes Summary

The grant-holder lookup used by the account-access link and recovery requests and the pending-address check now probe GoTrue's `users_instance_id_email_idx`. `identity_account_find` probes a trigger-kept, indexed `private.identity_match_values`. A pgTAP file that was red on the old schema now proves, over 5000 accounts, that none of these lookups makes a sequential scan of `auth.users`. The change ships as one appended migration, **`00006_account_lookup_indexes.sql`**.

## What was done

- **Task 1 (probe and red-first proof).**
  - The probe found that `ANALYZE auth.users` runs as `postgres` and that `pg_stat_xact_all_tables` counts scans made inside nested definer functions.
  - At 5000 rows the old predicates plan a Seq Scan and the new ones plan index scans (`evidence/198-01-probe.md`).
  - File 60 holds 32 assertions in three sections. Section I covers the lookups and their answers, section II the structural checks, and section III the trigger sync, the privileges and the negative control (which drops the index).
  - On the old schema the suite reported only file 60 as failing. All five section-I `auth.users` seq-scan assertions (2, 5, 7, 9, 14) and the structural checks 15–18 and 20 were `not ok`. Section III aborted at its first statement, as expected.
- **Task 2 (schema and migration).**
  - Schema edits in 506 and 301.
  - Migration `00006` covers the table, index, RLS and revokes, the trigger function and its revoke, the trigger, a backfill, and the three `CREATE OR REPLACE` statements. Its manifest line is appended.
  - 39c's private-table listing now has four tables.
  - The database skill and the schema reference are updated, with counts re-measured: 66 pgTAP files, 3042 planned assertions, 5 private tables, 44 private functions, 6 migrations.
- **Task 3 (applied and green).** All of the following ran in one locked shell:
  - reset, giving migrations 00001–00006;
  - `db:types` (no diff);
  - `db:lint:sql` (exit 0; the 3 warnings were already there);
  - `test:db` (Files=66, Tests=3051, PASS);
  - `check:schema-equivalence` (EQUAL);
  - `assert:migrations-frozen` (pass).
  
  The trigger smoke test through the auth admin API passed every step: create gave the row `smoke-1`, the update to a new value gave `smoke-2`, setting the key to null removed the row, and deleting the account left no row. The EXPLAIN of all four predicates on the reset database at 5000 users shows index scans and no `Seq Scan on users` (`evidence/198-01-db.md`).

## Commits

| Commit | Subject |
|---|---|
| c6bf03405 | test(198-01): add red-first pgTAP proof of indexed account lookups |
| b8d4644da | style(198-01): prettier-format the account-lookup pgTAP file |
| 3fe2cd6f1 | feat(198-01): serve the account lookups from indexes [db] |
| f4355b5b3 | fix(198-01): read a match-value holder's age by primary key [db] |
| a85b74ec9 | docs(198-01): record pre-apply checks while the stack lock is wedged |
| (this commit) | docs(198-01): complete account-lookup indexes plan |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The proof did not detect the email-arm defect with only the fixture's grants**
- **Found during:** Task 1, first red run
- **Issue:** With 8 grants in total, the planner drove `email_holds_grant_in_project` from `public.grants` and reached `auth.users` by primary key. Assertions 2 and 5 therefore printed `ok` on the old schema.
- **Fix:** File 60 seeds one project-B grant per seeded account and runs `ANALYZE public.grants`. The recorded red run is from that version.
- **Commit:** c6bf03405

**2. [Rule 1 - Bug] The match arm as written in the research could still sequentially scan auth.users**
- **Found during:** Task 3, pre-apply EXPLAIN
- **Issue:** Without fresh statistics on `auth.users`, joining the side table to `auth.users` was planned as a Hash Join over `Seq Scan on users`.
- **Fix:** The match arm orders the side-table rows by `(SELECT u1.created_at FROM auth.users u1 WHERE u1.id = m.user_id), m.user_id`. That is a primary-key probe per holder and gives the same answer. The migration is not merged, so it was edited and the manifest sha recomputed.
- **Commit:** f4355b5b3

**3. [Rule 3 - Blocking] The shared stack lock**
- My first `flock "$HOME/.openvaa-e2e.lock" … openvaa-stack-up` started `dockerd` inside the locked shell. The daemon inherited the lock's descriptor, which wedged the lock for every phase.
- I reported this at a checkpoint. With the user's approval the orchestrator moved every phase to `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '…'`; `-o` keeps the descriptor out of the command.
- The old-lock reset that Task 1 Part A asked for never ran (its waiter was killed). The probe and the RED run were made on the database that the locked stack-up built from this checkout's migrations. Every write in them was rolled back, and no other phase could touch the database while the lock was wedged.
- Task 3's reset and checks ran under the v2 lock. The evidence quotes every command exactly as run, so its count of locked command lines uses the v2 form (`flock -o "$HOME/.openvaa-e2e-v2.lock"`) rather than the plan's literal `flock "$HOME/.openvaa-e2e.lock"` regex.

**4. Smaller adjustments**
- Item 2 (the recovery request) uses a second grant holder (`super_admin`) rather than the link request's address. The minute slot taken by the link request would otherwise make the recovery answer null, and this way the answer can be asserted too.
- `ok 3` (the link request also makes an `auth.users` index scan) and `ok 19` (no `idx_` index on `auth.users`) already pass on the old schema. They are guards, not red-first checks, and the evidence says so.
- The database skill's new counts are recorded in a new dated Freshness entry (2026-11-28) instead of rewriting the 2026-11-20 row. The overview and description lines are updated.
- The first locked GREEN shell's smoke test sourced `.env`, which fails on a placeholder line, so it made unauthenticated calls that wrote nothing. It was re-run in a second locked shell that reads the key with `grep`. Both runs are recorded.
- The plan's verify commands `cd /home/user/voting-advice-application`; they were run in this worktree instead.

## Test-count deltas

- pgTAP: +1 file (`60-account-lookup-indexes.test.sql`) and +32 planned assertions. The suite went from Files=65 to 66, and from Tests=3019 (3039 in the red run counted only the 20 of file 60's assertions that ran) to 3051.
- E2E: none. This plan adds no spec and makes no E2E run. Plan 03 makes the targeted runs (`bank-auth`, `contestant-identity-provider` and one email-registration project), which cover the trigger on GoTrue's write path.

## Threat model check

- **T-198-01 (DoS):** mitigated. Zero seq-scan deltas on `auth.users` are proven over 5000 accounts.
- **T-198-02 (trigger):** mitigated. The trigger function is SECURITY DEFINER with `search_path = ''` and contains no RAISE. The array-metadata case and the GoTrue smoke test both pass.
- **T-198-03 (disclosure):** mitigated. The side table has RLS enabled and no privileges for any API role; this is asserted in file 60 and in 39c.
- **T-198-04:** mitigated. EXECUTE on `private.sync_identity_match_value()` is revoked from PUBLIC, anon, authenticated and service_role, and asserted.
- **T-198-05:** mitigated. The ordering is preserved (match holder first, then the oldest on each side), asserted in items 10–12 and by file 59.
- **T-198-06:** mitigated. There is no `CREATE INDEX … ON auth.` anywhere in the schema or the migration.
- **T-198-07:** accepted as planned. The existing messy-case tests (39c, 39e, 49) stay green.

## Known Stubs

None.

## Orchestrator record

To record in the workstream files, which this plan did not edit:

- **REQUIREMENTS.md:** PERF-02 is shown at the database level (seq-scan deltas of 0 and index-scan EXPLAINs). Tick it when the phase closes, after plan 03's targeted E2E runs.
- **ROADMAP.md, Phase 198:** plan 198-01 is complete (1 of 3). Success criterion 1 (index scans proven by EXPLAIN over thousands of users) is met for the account lookups. Criterion 3 (one appended migration that passes `db:lint:sql`) is met by `00006_account_lookup_indexes.sql`.
- **STATE.md decisions:**
  - Migration number 00006 is taken by `00006_account_lookup_indexes.sql`. Sibling phases take 00007 or later, in wave order.
  - `auth.users` now carries one project trigger, `sync_identity_match_value`, which keeps `private.identity_match_values`. The project never adds an index to an auth table.
  - Lock convention: use `flock -o "$HOME/.openvaa-e2e-v2.lock"`. The old lock is held forever by dockerd. `-o` matters because `openvaa-stack-up` can start dockerd inside the locked shell.
- **STATE.md metric:** phase 198, plan 01, about 1h45m, 3 tasks, 10 files.
- **Open red windows:** none. File 60's red window closed with 3fe2cd6f1 and f4355b5b3.

## Self-Check: PASSED

Checked after writing: all created files exist and all five task commits are in `git log` (see below).
