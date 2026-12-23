---
phase: 272-central-bank-id-callback-and-multi-host-probes
plan: 08
subsystem: database (account-access RPCs)
tags: [admin-recovery, central-host, throttle, EDGE-01, migration]
requires: []
provides:
  - "public.admin_recovery_link_request(p_email text) RETURNS jsonb — {email, mail:'recovery'} | null; service_role only"
  - "public.admin_recovery_link_release(p_email text) RETURNS void — deletes link-central:<email_hash>"
  - "public.access_caller_take_central(p_address text) RETURNS integer — caller:central:<bucket> limit"
  - "migration 00046_central_admin_recovery.sql (the phase's one migration)"
affects: [272-09 (account-access centralRecovery calls the three), 272-10 (frontend writer), 272-16 (db:reset before runs)]
tech-stack:
  added: []
  patterns: ["deployment-scope twin of a project-scoped definer, same throttle table and sweep"]
key-files:
  created:
    - apps/supabase/supabase/migrations/00046_central_admin_recovery.sql
    - apps/supabase/supabase/tests/database/99a-central-admin-recovery.test.sql
  modified:
    - apps/supabase/supabase/schema/506-invitation-rpcs.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/SKILL.md
decisions:
  - "The release deletes only the link-central: slot and gives back nothing of the link-address: day slot (the plan's literal 'deletes only'; invitation_link_release, by contrast, refunds one day take)"
  - "Eligibility is inlined in admin_recovery_link_request (no new private helper), so the migration adds exactly the three functions D-18 names"
  - "access_caller_take_central sweeps with the shared `caller:` prefix, so project and central caller rows are swept by either take (D-18)"
metrics:
  duration: ~45 min
  completed: 2026-12-20
  tasks: 1
  files: 8
---

# Phase 272 Plan 08: Central Admin recovery (database half) Summary

Three service-role-only SECURITY DEFINER functions in migration `00046` let a project-less Admin App recovery decide whom to mail (a confirmed address holding a global/account admin or a live-project admin/editor grant), limit it per address (`link-central:` 1/60 s plus the shared `link-address:` 20/day) and per caller (`caller:central:<bucket>`).

Operator round: Q14 ★ (R-B) and Q15 ★ are the answers in force, so this plan was executed (R-A not ticked).

## What was built

- `admin_recovery_link_request(p_email)`: trims and lower-cases; null for null/blank; null unless a user with that confirmed address holds `global`/`account` `admin`, or `project` `admin`/`editor` on a project whose status is not `archived`; then takes `link-central:<email_hash>` (1/60 s) and `link-address:<email_hash>` (20/day, same key as project mails); answers `{"email", "mail": "recovery"}`. Never `sign-in`.
- `admin_recovery_link_release(p_email)`: deletes that address's `link-central:` row only.
- `access_caller_take_central(p_address)`: `access_caller_take` without the project, key `caller:central:<client_address_bucket>`, same `access_caller_max`, ten-minute window, `behind_cloudflare` trust rule, `caller:` sweep.
- All three: `SET search_path = ''`, EXECUTE revoked from PUBLIC/anon/authenticated, granted to service_role.
- `access_throttle` header comment now lists thirteen key forms (`link-central:`, `caller:central:` added); the sweep comment and `account_ids_with_email`'s caller list name the new functions.

## Verification

- RED: `supabase test db 00-helpers 99a-…` before the functions: 99a planned 44, ran 0 (`function public.admin_recovery_link_request(unknown) does not exist`).
- GREEN: 99a 44/44. Full pgTAP: first run 107/108 files — `07-rpc-security` test 27 (the service-role definer census) failed by listing the three new functions, as expected; census updated (27 → 30 names); rerun Files=108, Tests=5156, PASS.
- `yarn db:reset` applied 00046; `yarn db:types` regenerated (+36 lines, prettier-clean).
- `yarn db:lint:sql` exit 0 (0 errors; the 3 pre-existing "foreign keys without indexes" warnings on unrelated tables).
- `yarn check:schema-equivalence`: EQUAL (282 functions both sides).
- `yarn assert:migrations-frozen`: 46 migrations, frozen ones unchanged; `ls migrations | tail -1` = `00046_central_admin_recovery.sql`; 00045 untouched.
- `yarn assert:comment-hygiene`, `assert:rpc-nullability`, `assert:grant-permission-enum`, `assert:project-scoped-queries`: 0 violations.
- `yarn typecheck` exit 0; `yarn test:unit` 27/27 tasks (639 + 1079 tests passed).

## E2E

None in this plan (database-only; no route, spec or fixture changed). No project test-count deltas; title pins unchanged. The new migration means 272-16 must `yarn db:reset` before its `--no-db-reset` runs (already D-22).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] 07-rpc-security census of service-role definers**
- **Found during:** Task 1 (full pgTAP)
- **Issue:** the census asserts the exact list of public definers executable by service_role alone; the three new functions broke it.
- **Fix:** added the three names, "twenty-seven" → "thirty".
- **Files modified:** apps/supabase/supabase/tests/database/07-rpc-security.test.sql
- **Commit:** 15197cb5a

**2. [Rule 2 - Docs accuracy] database skill census and a bullet for the new functions**
- `.claude/skills/database/SKILL.md`: service-role census list corrected (it was already stale: said twenty-three / seven `invitation_*`; now thirty / six, with the support-ticket functions) and a bullet describing the three functions. Comment-only update of `301-auth-functions.sql` (`account_ids_with_email` caller list).

## Known Stubs

None.

## Threat Flags

None beyond the plan's register (T-272-24..27 mitigated: service_role-only EXECUTE with throws_ok cases for anon and authenticated on all three; per-address and per-caller slots pinned; eligibility limited to Admin App grant shapes on live projects, with entity-only, archived-only, unconfirmed and invitation-only cases).

## Notes for later plans

- 272-09: call `admin_recovery_link_request` only after `access_caller_take_central` admits; on a failed issue/mail call `admin_recovery_link_release` (it does not refund the day slot).
- Types: `Database['public']['Functions']` now has the three entries in `packages/supabase-types`.

## Self-Check: PASSED

- apps/supabase/supabase/migrations/00046_central_admin_recovery.sql: FOUND
- apps/supabase/supabase/tests/database/99a-central-admin-recovery.test.sql: FOUND
- commit 15197cb5a: FOUND
