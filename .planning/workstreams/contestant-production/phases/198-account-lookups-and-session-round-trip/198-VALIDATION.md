---
phase: 198
slug: account-lookups-and-session-round-trip
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-28
---

# Phase 198 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | pgTAP (`supabase test db`, Supabase CLI ^2.118.0), vitest ^5.0.2 (frontend), Playwright (E2E wrapper `tests/scripts/e2e-run.sh`) |
| **Config file** | `apps/supabase/supabase/tests/database/*.test.sql`; `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/api/dataProvider.test.ts src/lib/supabase/safeGetSession.test.ts` |
| **DB run command** | `flock "$HOME/.openvaa-e2e.lock" openvaa-stack-up && flock "$HOME/.openvaa-e2e.lock" yarn db:reset && yarn workspace @openvaa/supabase test:db` |
| **Shared-stack lock** | Every `tests/scripts/e2e-run.sh`, `yarn db:reset`, `openvaa-stack-up`, and any stash/run/restore of a served source file for a red step, runs as `flock "$HOME/.openvaa-e2e.lock" <command>` (stash/run/restore as one locked `bash -c`); evidence records the locked command |
| **Full suite command** | `yarn test:unit`; `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; `yarn lint:check`; E2E full run at phase close |
| **Estimated runtime** | quick vitest ~30 s; `test:db` ~3-5 min; targeted E2E project ~2-6 min each; full E2E ~42 min on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** Run the quick vitest command; run `yarn workspace @openvaa/supabase test:db` after any SQL edit.
- **After every plan wave:** Run `yarn test:unit`, `yarn db:lint:sql`, `yarn lint:check`, then the targeted E2E projects (one wrapper run per project: `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-<p> --no-db-reset --no-watch --project <p>`).
- **Before `/gsd:verify-work`:** Full suite must be green; the phase's final plan makes one full E2E run (after Phase 197 is green), judged against the last full run with the summed test-count deltas.
- **Max feedback latency:** ~300 seconds (pgTAP suite), ~30 seconds for frontend-only tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 198-01-01 | 01 | 1 | PERF-02 | T-198-01 | Probe recorded (ANALYZE privilege, nested-scan visibility of `pg_stat_xact_all_tables`, old/new predicate plans at 5000 rows); stop-and-report if ANALYZE is refused and a new predicate still plans a seq scan; file 60 written with every `auth.users` seq-scan assertion ahead of any side-table reference, and seen red on today's schema with a `not ok` per `auth.users` seq-scan assertion | probe + pgTAP (red) | `flock "$HOME/.openvaa-e2e.lock" openvaa-stack-up && flock "$HOME/.openvaa-e2e.lock" yarn db:reset && yarn workspace @openvaa/supabase test:db` | ❌ W0 (created by this task) | ✅ green (evidence/198-01-probe.md, evidence/198-01-db.md (RED)) |
| 198-01-02 | 01 | 1 | PERF-02 | T-198-01..07 | Lookups in GoTrue's indexed form; `private.identity_match_values` with RLS on and all API roles revoked; definer trigger with no RAISE and EXECUTE revoked; no `CREATE INDEX` on `auth.*`; appended migration + manifest | static + gate | `yarn assert:migrations-frozen` and the negated `CREATE INDEX ... ON auth.` grep | ✅ | ✅ green (evidence/198-01-db.md) |
| 198-01-03 | 01 | 1 | PERF-02 | T-198-01..05 | [BLOCKING] local apply; file 60 green: zero seq scans of `auth.users` for both lookups (5000 users), match arm by index, red when the side-table index is dropped in-test, side table follows insert/update/removal/array metadata, privileges; existing 59, 39c/d/e, 49, 36 green; GoTrue admin-API smoke through the trigger (insert, update of `app_metadata`, key removal, delete); post-migration EXPLAIN of both `identity_account_find` arms and the email predicates at 5000 users shows index scans | pgTAP + lint | `yarn db:lint:sql && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence && yarn assert:migrations-frozen` | ✅ (after 198-01-01) | ✅ green (evidence/198-01-db.md (GREEN)) |
| 198-02-01 | 02 | 1 | PERF-03 | T-198-08, T-198-09 | Count test (Contestant and Admin protected loads over the real `createSafeGetSession` and real writer) red at 2; writer `verifySession` cases (null pair with forged storage, candidate pair with forged admin storage, user without session) and provider forwarding case red | vitest (red) | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/api/dataProvider.test.ts` | ❌ W0 (created by this task) | ✅ green (evidence/198-02-vitest.md (RED)) |
| 198-02-02 | 02 | 1 | PERF-03 | T-198-08..12 | Exactly 1 `getUser` per protected load; claims only from the verified pair; mutant (claim from `getSession()`) seen red; browser/client arms keep own verification; `yarn test:unit`, `yarn lint:check` green | vitest + lint | same quick command plus `src/lib/supabase/safeGetSession.test.ts src/lib/server/admin/requireAdminIdentity.test.ts`; `yarn test:unit && yarn lint:check` | ✅ (after 198-02-01) | ✅ green (evidence/198-02-vitest.md (GREEN, MUTANT)) |
| 198-03-01 | 03 | 2 | PERF-02 + PERF-03 | T-198-13, T-198-14, T-198-15 | Real sign-in, bank sign-in, link/recovery requests and protected pages still work; one green non-void wrapper run per affected project (17 listed + derivation), deltas 0 | E2E targeted | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-<p> --no-db-reset --no-watch --project <p>` per project | ✅ | ✅ green (evidence/198-03-e2e.md (targeted run, 750 passed)) |
| 198-03-02 | 03 | 2 | PERF-02 + PERF-03 | T-198-15 | Phase-close full run, gated on Phase 197 green, judged against the last full run with summed delta 0; todos closed | E2E full | `flock "$HOME/.openvaa-e2e.lock" tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-full --no-db-reset --no-watch` | ✅ | ✅ green (evidence/198-03-e2e.md § FULL RUN: tests/e2e-runs/198-full, 750 passed, delta 0) |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] (198-01-01) Probe: as `postgres`, check ANALYZE on `auth.users`, the `pg_stat_xact_all_tables` columns (including scans nested in function calls), and the plans of the old and new predicates at 5000 rows. Record as evidence.
- [x] (198-01-01) `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql`, red on today's schema.
- [x] (198-02-01) `apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts` (allowlisted placement, so it uses the real `createSafeGetSession`), red at 2 on today's code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Every hosted GoTrue user has `instance_id = uuid.Nil` (Assumption A6) | PERF-02 | Needs the staging database, outside the local suite | In Phase 207, run `SELECT DISTINCT instance_id FROM auth.users` on staging and confirm one row, the nil UUID |
| The migration applies on hosted Supabase (no index on `auth.users`, trigger allowed) | PERF-02 | `supabase db push` to hosted is not part of the local suite | On the first deploy that carries the `*_account_lookup_indexes.sql` migration (its number is taken at execution), confirm the push succeeds; locally, grep the migration for `ON auth.users` in any `CREATE INDEX` |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-11-29 (phase-close full run `tests/e2e-runs/198-full` green: 750 passed, 0 failed, 0 did-not-run, exit 0, not void, restore ok; Phase 197 closed on evidence by operator decision 2026-11-29)
