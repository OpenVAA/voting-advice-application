---
phase: 198
slug: account-lookups-and-session-round-trip
status: draft
nyquist_compliant: false
wave_0_complete: false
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
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/routes/contestant/\(protected\)/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/supabase/safeGetSession.test.ts` (adjust the first path if the count test is placed inside the adapter-boundary allowlist; see 198-PATTERNS.md) |
| **DB run command** | `openvaa-stack-up && yarn db:reset && yarn workspace @openvaa/supabase test:db` |
| **Full suite command** | `yarn test:unit`; `yarn db:lint:sql`; `yarn assert:migrations-frozen`; `yarn check:schema-equivalence`; `yarn lint:check`; E2E full run at phase close |
| **Estimated runtime** | quick vitest ~30 s; `test:db` ~3-5 min; targeted E2E project ~2-6 min each; full E2E ~42 min on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** Run the quick vitest command; run `yarn workspace @openvaa/supabase test:db` after any SQL edit.
- **After every plan wave:** Run `yarn test:unit`, `yarn db:lint:sql`, `yarn lint:check`, then the targeted E2E projects (one wrapper run per project: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-<p> --no-db-reset --no-watch --project <p>`).
- **Before `/gsd:verify-work`:** Full suite must be green; the phase's final plan makes one full E2E run (after Phase 197 is green), judged against the last full run with the summed test-count deltas.
- **Max feedback latency:** ~300 seconds (pgTAP suite), ~30 seconds for frontend-only tasks.

---

## Per-Task Verification Map

Task IDs are placeholders until the planner assigns plans; the requirement, behaviour and command columns are fixed by RESEARCH.md § Validation Architecture.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 198-00-01 | 00 | 0 | PERF-02 | — | N/A (probe: ANALYZE privilege, `pg_stat_xact_all_tables` columns, old/new predicate plans at 5000 rows; recorded as evidence) | probe | `openvaa-stack-up` then psql as `postgres` | ❌ W0 | ⬜ pending |
| 198-01-01 | 01 | 1 | PERF-02 | DoS (anonymous request flood causing seq scans) | The link and recovery request grant-holder lookup makes no seq scan of `auth.users` (5000 seeded users); red on today's schema | pgTAP | `yarn workspace @openvaa/supabase test:db` (new `60-account-lookup-indexes.test.sql`) | ❌ W0 | ⬜ pending |
| 198-01-02 | 01 | 1 | PERF-02 | DoS | `identity_account_find` match arm and placeholder arm use indexes; red when `idx_identity_match_values_match_value` is dropped in-test | pgTAP | same | ❌ W0 | ⬜ pending |
| 198-01-03 | 01 | 1 | PERF-02 | Information disclosure (enumeration via side table); DoS (trigger failure blocking sign-up) | Side table follows insert, update, removal and malformed (array) metadata; backfill matches; RLS on, no privilege for anon/authenticated/service_role; trigger function EXECUTE revoked | pgTAP | same | ❌ W0 | ⬜ pending |
| 198-01-04 | 01 | 1 | PERF-02 | — | Existing behaviour unchanged (59, 39c/d/e, 49, 36 PET cases) | pgTAP | `yarn workspace @openvaa/supabase test:db` | ✅ | ⬜ pending |
| 198-01-05 | 01 | 1 | PERF-02 | — | The migration lints, is frozen and matches `schema/`; no `CREATE INDEX ... ON auth.users` | lint | `yarn db:lint:sql && yarn assert:migrations-frozen && yarn check:schema-equivalence` | ✅ | ⬜ pending |
| 198-02-01 | 02 | 1 | PERF-03 | — | A protected Contestant request makes exactly 1 `getUser` (red at 2 on today's code); same for the Admin App protected layout | vitest | quick run command | ❌ W0 | ⬜ pending |
| 198-02-02 | 02 | 1 | PERF-03 | Elevation of privilege (forged `sb-*` cookie with self-minted admin claim) | A forged or unverified session never yields grants or a role through the `verifySession` path; claims are read only from the verified session, never from storage | vitest | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/api/dataProvider.test.ts` | ✅ file / ❌ cases | ⬜ pending |
| 198-03-01 | 03 | 2 | PERF-02 + PERF-03 | DoS (trigger failure blocking sign-up) | Real sign-in, protected pages and bank sign-in still work | E2E targeted | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-<p> --no-db-reset --no-watch --project <p>` for `contestant-journey`, `contestant-entity-selection`, `contestant-identity-provider`, `bank-auth`, `contestant-password-recovery`, `contestant-email-registration`, `contestant-code-registration`, `invitation-contract`, `admin-access`, `admin-account-flows` (one wrapper run each) | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] Probe: as `postgres`, check ANALYZE on `auth.users`, the `pg_stat_xact_all_tables` columns (including scans nested in function calls), and the plans of the old and new predicates at 5000 rows. Record as evidence.
- [ ] `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql`, red on today's schema.
- [ ] `apps/frontend/src/routes/contestant/(protected)/getUserRoundTrip.test.ts` (or its allowlisted placement under `src/lib/api/adapters/supabase/` or `src/lib/supabase/`, so it can use the real `createSafeGetSession`), red at 2 on today's code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Every hosted GoTrue user has `instance_id = uuid.Nil` (Assumption A6) | PERF-02 | Needs the staging database, outside the local suite | In Phase 207, run `SELECT DISTINCT instance_id FROM auth.users` on staging and confirm one row, the nil UUID |
| The migration applies on hosted Supabase (no index on `auth.users`, trigger allowed) | PERF-02 | `supabase db push` to hosted is not part of the local suite | On the first deploy that carries `00006`, confirm the push succeeds; locally, grep the migration for `ON auth.users` in any `CREATE INDEX` |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 300s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
