---
phase: 208-admin-candidate-management
plan: 04
subsystem: database
tags: [supabase, pgtap, admin, service-role, search, throttle, identity-mask]
requires:
  - 208-01 (private.audit_record_as, private.is_placeholder_email, private.mask_identity_value, public.admin_audit_log)
provides:
  - public.admin_contestant_page (search, filters, 50-row pages, elections, constituencies)
  - public.admin_contestant_account (accounts, invitations, history with actor address)
  - public.admin_identifier_reveal (audited full identifier)
  - public.admin_link_request (recovery / sign-in under the shared link throttle, audited)
  - public.admin_address_change_check (taken / placeholder / privileged / not-found)
  - public.admin_audit_record (audit row for a named admin)
  - private.admin_account_privileged (the one privileged-account rule)
  - private.admin_entity_in_project, private.admin_entity_editor_held
affects: [208-06, 208-08, 208-09, 208-10, 208-11]
tech-stack:
  added: []
  patterns:
    - "Service-role-only SECURITY DEFINER read behind an Edge Function that has already checked the caller"
    - "Search haystack built per entity from pre-aggregated CTEs, matched with strpos on lower-cased text (no LIKE)"
key-files:
  created:
    - apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql
    - apps/supabase/supabase/migrations/00014_admin_contestant_reads.sql
    - apps/supabase/supabase/tests/database/67-admin-contestant-reads.test.sql
  modified:
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - packages/supabase-types/src/database.ts
decisions:
  - "Account state per row: identity-provider when the first editor account (grant created_at, then user id) was made by an identity provider (app metadata identity_provider or an identity_match_values row); signed-in when there is an editor account otherwise; invited when there is none and an unclaimed invitation exists, expired or not; none otherwise. An organization with several accounts shows all of them in grant order and account_count; search matches every account's address and masked identifier"
  - "D-05 'every displayed column' read as: free text covers the text columns (first/last name, every value of name/short_name, real addresses, masked identifiers, external_id, election symbols); the two enumerated columns, account state and confirmed, are narrowed by their filters (D-06)"
  - "With an election filter, a row's nominations and the symbols searched are that election's only"
  - "Privileged = any grant other than an entity editor grant on a candidate or organization of this project; the rule lives only in private.admin_account_privileged, called by the account summary, the reveal, both link paths and the address check"
  - "Invitation links: the invitation's address is looked up in auth.users and refused privileged when any account holding it is privileged, before a throttle slot is taken; a non-privileged existing account is admitted (no more than the account path's recovery link). Invitation creation and re-issue are not refused for a privileged address: an invitation hands nothing until its holder claims it with their own confirmed address"
  - "History actor: the acting admin's address is shown to fellow project admins; a deleted actor or a placeholder address reads as null"
  - "The page total is a separate count over the filtered set, not count(*) OVER (), so a page past the end still reports the total"
  - "Malformed filters (unknown account_state, non-boolean confirmed, non-uuid ids) raise 22023 rather than being ignored; a blank new address in the address check raises 22023"
metrics:
  duration: "~45 min"
  completed: 2026-12-02
  tasks: 2
  files: 6
---

# Phase 208 Plan 04: Service-role SQL for the admin contestant pages Summary

Six service-role-only definer functions now back the `contestant-admin` Edge Function: the searchable 50-row contestant page, the account summary, the audited identifier reveal, the throttled and audited link request, the address-change check and an audit wrapper. All of them refuse a privileged account through the single helper `private.admin_account_privileged`. They are proven by 104 pgTAP assertions, and a search over 5,000 candidates answers in about 75–90 ms.

## What was built

- **`schema/508-admin-contestant-service-rpcs.sql`**, which has a header listing every function, the trust statement, and the placeholder and privileged rules:
  - `private.admin_account_privileged`, `private.admin_entity_in_project` and `private.admin_entity_editor_held`: STABLE SQL definers, REVOKEd from PUBLIC, anon, authenticated and service_role.
  - `admin_contestant_page`:
    - CTEs `ent` (candidates or organizations of the project), `acct` (editor accounts with the placeholder address nulled, `via_idp`, the masked identifier and the order), `noms` (with the parent's name from the organization, faction or alliance of the parent nomination, and the constituency's name), the per-entity aggregates `acct_agg` and `noms_agg`, and `invited`.
    - The haystack is built with `concat_ws` and `jsonb_each_text` (never `::text`), and matched with `strpos(lower(haystack), lower(btrim(q))) > 0`.
    - Filters: account state, confirmed, election and constituency (within the election).
    - Ordering: candidates by `last_name, first_name, id`; organizations by `coalesce(name->>locale, first value), id`.
    - `LIMIT least(greatest(limit,1),50) OFFSET greatest(offset,0)`. It also returns `elections` (by sort order) and `constituencies` with `election_ids` from the constituency-group links.
  - `admin_contestant_account`: returns null when the entity is outside the project; otherwise accounts, invitations and history with the keys the plan's interfaces block lists.
  - `admin_identifier_reveal`, `admin_link_request`, `admin_address_change_check` and `admin_audit_record` follow the plan.
  - One REVOKE from PUBLIC, anon and authenticated and one GRANT to service_role for the six, with a comment on why each would be unsafe for an API role.
- **Migration `00014_admin_contestant_reads.sql`**: a WHAT IT ADDS / CHANGES / LEAVES header followed by the schema file's body, byte for byte. The manifest sha256 is `2574138cbf49da702829ff25dca8b21ad1e251b65190a2066ea0669ea0c9c17a`.
- **pgTAP `67-admin-contestant-reads`** (104 assertions):
  - Every search vector and every negative one: party name, constituency name, placeholder address, placeholder domain, unmasked identifier, `%` and `_`.
  - Each filter and its total, election-scoped nominations and symbols, ordering, paging, a page past the end, and the clamp to 50 with 60 extra rows.
  - The organization's two accounts.
  - Account-summary objects compared whole.
  - Reveal: value, audit row and history actor address.
  - Links:
    - A recovery link, and a second request inside the minute `throttled`. The contestant's own `recovery_link_request` is then also throttled.
    - A sign-in link for an invitation with no account, and for one whose address has a non-privileged account.
    - A `privileged` refusal for an invitation addressed to a project admin, on send and on copy. Both throttle keys stay untouched, no audit row is written, and the admin's own recovery request still succeeds.
    - `no-address` for a code invitation and for the identity-provider account, and `not-found` for an expired invitation, a claimed one and a wrong entity.
    - 22023 for a bad kind and for naming both an account and an invitation. The audit rows hold no fields.
  - Address check: taken (case- and space-insensitive), placeholder, privileged, not-found, the account's own address, and a placeholder old address returned as null.
  - `authenticated` and `anon` each get 42501 on all six functions.
- **`07-rpc-security`**: the service-role-only census now lists the six functions and reads "twenty-two".
- **Types**: `packages/supabase-types/src/database.ts` was regenerated and names all six (+66 lines).

## Commands run (every locked one as run)

- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up'`: exit 0
- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset'`: exit 0. It applied `00014_admin_contestant_reads.sql`.
- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'yarn db:reset >/dev/null 2>&1 && bash tests/e2e-runs/208-db-check.sh && yarn workspace @openvaa/supabase test:db'`: PASS, Files=75, Tests=3347, run three times. The last run was on the final tree (3243 before this plan, +104).
- `yarn db:lint:sql`: 0 errors, plus the same 3 pre-existing FK-index warnings on tables this plan does not touch.
- `yarn db:types`: exit 0.
- `yarn check:schema-equivalence`: EQUAL, on the final tree.
- `node scripts/assert-migrations-frozen.mjs`: green, 14 migrations.
- `node scripts/assert-rpc-return-nullability.mjs`: 0 violations. Every new function returns jsonb, so none is a `RETURNS TABLE` RPC.
- `node scripts/assert-project-scoped-queries.mjs`: 0 violations. No client calls the new functions yet; 208-06's Edge Function will.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0. It ran after Task 1, before the types were regenerated. Task 2 changes no TS or JS by hand: the regenerated `database.ts` passes `prettier --check`.
- `npx prettier --check` on the touched SQL files: clean.
- The comment-hygiene grep over the added lines, the new pgTAP file included, prints nothing.

Applied migrations after the last reset: `00001 00002 00003 00004 00005 00006 00007 00008 00009 00010 00011 00012 00013 00014`.

Final names: the migration is `00014_admin_contestant_reads.sql` and the pgTAP file is `67-admin-contestant-reads.test.sql`. Both numbers were free.

## Page timing (RESEARCH A5)

The measurement ran in one `psql` session as `BEGIN; … ROLLBACK;` (script in the session scratchpad, run under the lock). It inserted 5,000 candidates into the seed project `00000000-…-0001`, each with one nomination and a symbol. It also inserted 1,000 editor accounts, one in five of them identity-provider accounts with a placeholder address and a match value. It then ran `ANALYZE` and `EXPLAIN (ANALYZE, BUFFERS)` twice each:

| Call | First draft (correlated subqueries) | Final (per-entity aggregates) |
|------|-------------------------------------|-------------------------------|
| page, no query | 79 / 54 ms | 88 / 79 ms |
| page, query `timing99` (9 hits) | 1577 / 1314 ms | 72 / 75 ms |

The first draft's search rescanned the `acct` and `noms` CTEs once per row, which scales as O(n·m). Over 200 ms was not acceptable, so the haystack now joins per-entity aggregates. The final timings are under 200 ms, so nothing needs recording for Phase 207's load model. The list is admin-only and paged.

## E2E

This plan makes no E2E run, as decided in the phase conventions. No spec drives the new SQL until 208-09 and 208-10, which carry its browser proof, and 208-11 makes the full run. The E2E test-count delta of this plan is 0. Before 09's run, check `git log --oneline e74825d71..HEAD -- apps/supabase/supabase/schema/508-admin-contestant-service-rpcs.sql apps/supabase/supabase/migrations/00014_admin_contestant_reads.sql`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug/performance] The search over 5,000 candidates took 1.3–1.6 s**
- **Found during:** Task 2 (page timing)
- **Issue:** The haystack and filter subqueries were correlated against materialized CTEs, so every row rescanned all accounts and nominations.
- **Fix:** `acct_agg`, `noms_agg` and `invited` are aggregated once per entity and joined. The row's `accounts`, `nominations` and `account_count` come from the same aggregates. Search now takes about 75 ms.
- **Files modified:** 508 schema file, migration 00014 (rebuilt and re-hashed before any push)
- **Commit:** e74825d71

**2. [Rule 3 - Blocking] The schema file needed prettier formatting**
- **Issue:** The repository's prettier SQL plugin formats `schema/` and `tests/database/`, and Task 1's commit was unformatted. Migrations are outside prettier's scope.
- **Fix:** I ran `prettier --write` on the schema and pgTAP files, rebuilt the migration from the formatted schema body and re-hashed it. Schema equivalence stays EQUAL.
- **Commit:** e74825d71

**3. [Rule 2] Two more private helpers**
- `private.admin_entity_in_project` and `private.admin_entity_editor_held` state the "entity of this project" and "editor of this entity" checks once, instead of in four functions. They are revoked from every role, like `admin_account_privileged`. The acceptance counts (6 public `admin_` functions, 1 `admin_account_privileged` definition, 6 calls) still hold.
- **Commit:** eb1a842e7

**4. [Rule 1] The total is a separate count, not `count(*) OVER ()`**
- A window count on an empty page returns no row, so the total would be lost past the last page. `total` is `count(*)` over the filtered CTE, and pgTAP asserts it on pages beyond the first.
- **Commit:** eb1a842e7

## Known Stubs

None.

## Threat Flags

None. Every new surface is in the plan's register (T-208-14 to T-208-20). Each mitigation is implemented and asserted: the 42501 tests for both API roles and the census; the placeholder and unmasked-identifier searches return nothing; the 50-row clamp; the privileged refusals on the account and invitation paths, made before a slot is taken; the shared `email_link_slots_take`; audit rows written before the answer, holding neither the value nor the link; `strpos` with `%` and `_` tests.

## Self-Check: PASSED

- The 3 created and 3 modified files exist and are in commits eb1a842e7 and e74825d71.
- Both commits are present in `git log`.

## State bookkeeping notes

- ADMIN-04 is not marked complete: the requirement closes with the phase's last plan. `requirements.mark-complete` was not run.
