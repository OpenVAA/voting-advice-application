---
phase: 198-account-lookups-and-session-round-trip
verified: 2026-11-29T16:20:00Z
status: passed
resolved: 2026-11-29 (human verification item 1 resolved: full run v218-merged-full-2 with 00006 applied, 773/773 at af1af5c2f)
score: 3/3 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Decide whether the E2E evidence of the merged branch must include migration 00006. If yes, run `yarn db:reset` on the shared stack from e8252aa40 (or later), confirm `supabase_migrations.schema_migrations` lists 00001..00006 and that `auth.users` has the `sync_identity_match_value` trigger, then make one full E2E run."
    expected: "The full suite is green with 00006 applied: the trigger on auth.users fires on every account GoTrue creates during the suite and breaks none of them."
    why_human: "The verifier is barred from stack commands and E2E runs. The shared database was built at 2026-11-29 02:17 UTC from migrations 00001..00005: it has no 00006, no private.identity_match_values and no trigger, and it has not been reset since (the seed users' created_at is 02:17:17, and the volume was created at 02:16:59). So both the phase-close run 198-full (12:43-13:25 UTC) and v218-merged-full (15:22-16:08 UTC) ran without the phase's migration. The only E2E run with 00006 applied is 198-perm-closed-project (2026-11-28, p198 HEAD 699f65d5b, 750/750, DB guard recorded). That run covers the same 750 tests but not the merged tree with phases 197, 199 and 200."
---

# Phase 198: Account Lookups and Session Round Trip Verification Report

**Phase Goal:** The sign-in path does not slow down as candidates register: account lookups are indexed and a protected page load makes one auth round trip.
**Verified:** 2026-11-29T16:20:00Z
**Status:** passed (was human_needed; resolved 2026-11-29, see § Resolution)
**Re-verification:** No, initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Over a local DB with several thousand users, `EXPLAIN` of the identity-provider (`identity_match_value`) and account-access lookups shows an index scan where it once showed a seq scan of `auth.users`, and a check fails when the index is dropped (PERF-02) | VERIFIED | Code: in the migration and in schema 506, `email_holds_grant_in_project` and `caller_pending_email_taken` now compare `instance_id = nil AND lower(email) = …`, which GoTrue's `users_instance_id_email_idx` serves. The old form was `lower(btrim(u.email))`, read from 3fe2cd6f1~1. `identity_account_find` reads the indexed `private.identity_match_values` and makes primary-key probes. Both callers are wired: `account-access/index.ts:316,326` calls `invitation_link_request`/`recovery_link_request`, and these call `email_holds_grant_in_project` (506:1060, 1141); `identity-callback` calls `identity_account_find`. Proof: pgTAP file 60 (plan 32, 5000 seeded users) asserts that the seq_scan delta on auth.users is 0 and the idx_scan delta is at least 1 around real calls. Its last check drops `idx_identity_match_values_match_value` and asserts that the seq scan is detected. The recorded RED run on the old schema has all five auth.users seq-scan assertions not ok. EXPLAIN after the migration, at 5000 users, shows Index/Bitmap Index Scans and no `Seq Scan on users` (evidence/198-01-db.md:251-316). |
| 2 | A protected Contestant App page load makes exactly one `getUser()` round trip, shown by a test that counts the calls and fails on two (PERF-03) | VERIFIED | `dataProvider.ts:62` forwards `locals.safeGetSession` as `verifySession`. `supabaseDataWriter.ts:376` uses that verification when it is present, and otherwise falls back to its own verification, getUser() then getSession(). The protected layout builds its writer with `{ fetch, locals }` (`+layout.server.ts:42`), and the protected `+page.server.ts` makes no auth call. The only `auth.getUser()` calls in the source are the memo (`safeGetSession.ts:48`) and the writer's fallback. `getUserRoundTrip.test.ts` composes the real `createSafeGetSession`, `sessionProjectionLoad` and the protected loads, and asserts `toHaveBeenCalledTimes(1)`. Without `verifySession` the writer adds a second call, which fails that assertion (RED at 2 recorded in evidence/198-02-vitest.md). I re-ran the test here: 3 files, 314/314 passed. |
| 3 | The new indexes arrive as an appended migration that `yarn db:lint:sql` passes | VERIFIED | `00006_account_lookup_indexes.sql` is appended after 00005, and its manifest sha256 (7faf61df…) matches the file. There is no `CREATE INDEX … ON auth.` anywhere. The lint ran with exit 0 and 0 errors. Its 3 warnings are on existing public FKs, not on new objects (evidence/198-01-db.md:168). Schema equivalence was EQUAL and assert:migrations-frozen passed. The verifier did not re-run the lint, because stack commands are barred. |

**Score:** 3/3 truths verified

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/supabase/supabase/migrations/00006_account_lookup_indexes.sql` | VERIFIED | Contains the table, index, RLS, revokes, SECURITY DEFINER trigger fn (search_path ''), trigger, backfill and 3 functions |
| `apps/supabase/supabase/schema/506-invitation-rpcs.sql` | VERIFIED | Mirrors the migration (lines 925-938, 1300-1401) |
| `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql` | VERIFIED | 678 lines, 32 assertions, seq/idx deltas, negative control, ROLLBACK |
| `apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts` | VERIFIED | Real memo, writer, provider and loads; only the client is faked |
| `supabaseDataWriter.ts`, `supabaseAdapter.type.ts`, `dataProvider.ts` | VERIFIED | `verifySession` is wired from locals through the config to the writer |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| account-access Edge Function | email_holds_grant_in_project | invitation_link_request / recovery_link_request RPC | WIRED |
| identity-callback Edge Function | private.identity_match_values | identity_account_find | WIRED |
| auth.users writes | private.identity_match_values | trigger sync_identity_match_value | WIRED (in code; not present in the shared DB now, see Human Verification) |
| hooks.server.ts `locals.safeGetSession` | SupabaseDataWriter | resolveAdapterConfig locals arm → `verifySession` | WIRED |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| getUser count, writer and provider cases | `npx vitest run getUserRoundTrip.test.ts supabaseDataWriter.test.ts dataProvider.test.ts` | 314 passed | PASS |
| Manifest sha matches migration | `sha256sum 00006_…sql` | 7faf61df… equal | PASS |
| Shared DB carries 00006 | read-only `psql` on schema_migrations | 00001..00005 only; `private.identity_match_values` does not exist | INFO (environment, see below) |

### Probe Execution

None declared. Step 7c does not apply.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| PERF-02 | 198-01, 198-03 | SATISFIED | Truths 1 and 3 |
| PERF-03 | 198-02, 198-03 | SATISFIED | Truth 2 |

No orphaned requirements. REQUIREMENTS.md still shows both as `[ ]` / Pending; ticking them is the orchestrator's job.

### Anti-Patterns Found

None. The changed files contain no TBD/FIXME/XXX/TODO/HACK, and no planning references in comments.

Info: `email_holds_grant_in_project` no longer btrims the stored address. This is accepted as T-198-07, because GoTrue stores addresses trimmed and the messy-case tests 39c/39e/49 stay green.

### Human Verification Required

#### 1. Merged-branch E2E with 00006 applied

**Test:** Decide whether the merged branch's E2E evidence must include migration 00006. If so, run `yarn db:reset` from e8252aa40, check that the migrations are 00001..00006 and that the trigger exists, then make a full E2E run.
**Expected:** The run is green with the trigger on auth.users active.
**Why human:** The verifier may not run stack commands or E2E. The shared database is at 00005 and has not been reset since 2026-11-29 02:17 UTC. So both 198-full (750/750) and v218-merged-full (773/773) were green against a database without this phase's migration. Their passes say nothing about the trigger's effect on GoTrue's write path. The only run with the migration recorded as applied is the targeted 198-perm-closed-project run, on 2026-11-28 at p198 HEAD 699f65d5b. The phase's success criteria are proven at the database level (pgTAP, EXPLAIN) and the unit level, so this is not a gap in the phase goal. It is a gap in what the two full runs prove.

### Gaps Summary

All three success criteria are met by the code and by directly checkable tests. There is no blocker. One evidence caveat remains: neither full run carried migration 00006, because the shared database is stale. The developer should decide whether to reset and re-run before treating the merged branch as E2E-proven with the migration.

### Resolution

Resolved 2026-11-29. After `yarn db:reset` at `af1af5c2f`, `supabase_migrations.schema_migrations` was confirmed to list 00001..00006 and `auth.users` to carry the `sync_identity_match_value` trigger. The full run `tests/e2e-runs/v218-merged-full-2` then passed 773/773 (0 flaky, 0 skipped), wrapper exit 0, no void marker, head `af1af5c2f`, and the migration level was still 00006 after the run. The merged branch is E2E-proven with this phase's migration applied, so human verification item 1 is closed and the status is passed.

---

_Verified: 2026-11-29T16:20:00Z_
_Verifier: Claude (gsd-verifier)_
