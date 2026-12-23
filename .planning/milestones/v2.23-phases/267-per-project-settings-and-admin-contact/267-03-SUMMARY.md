---
phase: 267-per-project-settings-and-admin-contact
plan: 03
subsystem: database
tags: [postgres, pgtap, supabase, admin-contact, opt-in, audit, security-definer, privacy]
requires:
  - phase: 267-02
    provides: "512-project-settings-rpcs.sql, migration 00032 with its one DROP/ADD of admin_audit_log_scope_action_check"
  - phase: 266
    provides: "private.audit_append, admin_project_people, public.grants and its audit triggers"
provides:
  - "private.admin_contact_opt_ins (project_id, user_id, opted_in_at; PK (project_id, user_id); idx on user_id), schema/112, RLS on, no policy, ALL revoked from PUBLIC, anon, authenticated, service_role"
  - "public.set_admin_contact_opt_in(uuid, boolean) -> void, definer, authenticated only; direct (project, admin) grant only; 22023 / 42501; one contact.opt_in audit row per change of state"
  - "private.project_contact_recipients(uuid) -> text[], invoker, STABLE, no API role executes it: the support-ticket phase's recipient list"
  - "public.project_admin_contact(uuid) -> jsonb, definer, STABLE, anon + authenticated + service_role: {\"email\": explicit settings.admin.email} or NULL"
  - "public.end_admin_contact_opt_in() and the AFTER DELETE trigger end_admin_contact_opt_in on public.grants"
  - "'contact.opt_in' in admin_audit_log_scope_action_check (16 names, after project.features)"
  - "pgTAP 89-admin-contact.test.sql (88 assertions)"
affects: [267-04, 267-06, 267-08, 267-09, 270.1]
tech-stack:
  added: []
  patterns:
    - "A private table reached only through definer functions (as private.deployment_settings)"
    - "A private reader of personal data that is invoker and revoked from every API role, so a mistaken EXECUTE grant still reads nothing"
    - "A leak test that iterates the leaked values from a temp table granted to the API roles, with a planted public reader seen red"
key-files:
  created:
    - apps/supabase/supabase/schema/112-admin-contact-opt-ins.sql
    - apps/supabase/supabase/tests/database/89-admin-contact.test.sql
  modified:
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/512-project-settings-rpcs.sql
    - apps/supabase/supabase/migrations/00032_per_project_settings.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/83-audit-scope.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/SKILL.md
key-decisions:
  - "private.project_contact_recipients is SECURITY INVOKER (the plan left it open): its callers are the owner's definer code, and a mistaken EXECUTE grant to an API role still meets 'permission denied for table admin_contact_opt_ins'"
  - "project_admin_contact also requires jsonb_typeof(settings #> '{admin,email}') = 'string', so a stored object or number is never answered as text"
  - "end_admin_contact_opt_in's EXECUTE is revoked from service_role too, as every record_audit trigger function's is"
requirements-completed: []  # STATIC-01: the database half at the operator's Q2 answer; plans 04, 06 and 08 finish it
duration: 22min
completed: 2026-12-14
---

# Phase 267 Plan 03: The admin contact and the admin opt-in in the database Summary

**A project admin's opt-in lives in `private.admin_contact_opt_ins`, written only by `set_admin_contact_opt_in` (direct project-admin grant, audited as `contact.opt_in`, no address) and ended with the admin's last direct admin grant by a trigger on `public.grants`. `private.project_contact_recipients` is the only reader of an admin's address and no API role can call it. The public `project_admin_contact` answers the explicit `settings.admin.email` or NULL. pgTAP 89 (88 assertions) includes a leak test that went red on a planted public reader.**

## Performance

- **Started:** 2026-12-14T11:23Z
- **Last code commit:** 2026-12-14T11:42Z (`1301811a9`)
- **Completed:** 2026-12-14T11:45Z (the targeted run ended 11:45:15Z)
- **Duration:** about 22 min
- **Tasks:** 2 of 2
- **Files:** 2 created, 9 modified

## Operator round

Every item at its star except Q2, at the operator's answer: the opt-in is recorded, and no function an API role can call answers an opted-in admin. A4: only a direct `(project, admin)` grant may opt in (account and global admins refused, pinned). A5: `opted_in_at`, then user id (both orders pinned, the time beating the id). A6: unconfirmed and placeholder addresses left out (pinned). A7: `contact.opt_in` audited, address-free. A13: the trigger `end_admin_contact_opt_in` ends the opt-in with the last direct admin grant (pinned, with its control). Q4: the explicit contact is `app_settings.settings.admin.email`. Plan check N6: the one `admin_audit_log_scope_action_check` DROP/ADD in `00032` gains `'contact.opt_in'` after `'project.features'` and keeps all fifteen earlier names, `domain.verify` and `domain.unverify` included. Plan check N2: see "The address rule" below.

## Red first

- **Task 1** (fresh reset, on `8937f617f` plus the new tests): `07` #23 (the authenticated census lacked `set_admin_contact_opt_in`); `83` #18 `died: 23514: new row for relation "admin_audit_log" violates check constraint "admin_audit_log_scope_action_check"` for the `contact.opt_in` row; `89` aborted at its set-up (`ERROR: relation "private.admin_contact_opt_ins" does not exist`, `planned 33 but ran 0`). Green after the schema: 97 files, 4559 tests (4525 + 33 in 89 + 1 in 83).
- **Task 2** (on the Task 1 database): `07` #22 (anon census lacked `project_admin_contact`) and #23 (authenticated census); `89` ran sections 1 and 2 green (33) and aborted at section 3 (`ERROR: function "private.project_contact_recipients(uuid)" does not exist`, `planned 88 but ran 33`). Green after the functions: 97 files, 4614 tests (+55 in 89).

## Controls (each on the local database with psql as `postgres`, then `yarn db:reset` and the whole suite green, 4614)

| Control | What was applied | Red in `89` |
|---|---|---|
| Authority (Task 1) | `set_admin_contact_opt_in` re-created without the direct-grant check | #22 "a project editor of project A cannot opt in", #23 "an admin of project A's account cannot opt in", #24 "a global admin cannot opt in", #25 "a project admin of project A cannot opt in for project B", #29 "no refused call wrote a row", #30 "the two changes wrote two contact.opt_in rows, the repeats and the refusals none" |
| Planted leak (Task 2) | `project_admin_contact` re-created to answer `{"email": (private.project_contact_recipients(p))[1]}` when no explicit contact is stored | #53 "with two admins opted in and no explicit contact, project A answers NULL", #73 "project_admin_contact read by anon does not hold contact_admin_a2@test.com", #82 "project_admin_contact read by a project editor of project A does not hold contact_admin_a2@test.com", and #59 to #64 (each malformed stored contact, which then fell through to the recipient). Only the first recipient leaked, as planted, so the two `admin_a@test.com` checks stayed green |
| Privilege (Task 2) | `GRANT EXECUTE ON FUNCTION private.project_contact_recipients(uuid) TO anon` (no schema USAGE needed: anon already holds it) | #34 "anon cannot execute private.project_contact_recipients" (`have: true`). The refused-call assertions (#71, #80) stayed green: the function is invoker, so anon then meets `ERROR: permission denied for table admin_contact_opt_ins` (42501). See Deviations 1 |
| Revoke (Task 2) | recipients re-created without the `public.grants` condition, and the trigger dropped | #46 "a project admin whose grant is revoked is no longer a recipient", #47 "the opt-in ends with the last project-admin grant on the project", #48 "a project admin granted again is not a recipient until they opt in again", #49, #52 |
| Re-grant (Task 2) | the trigger `end_admin_contact_opt_in` dropped alone | #47, #48 "a project admin granted again is not a recipient until they opt in again", #49 and #52 (the kept 2020 opt-in time reorders the list) |

## pgTAP 89 (88 assertions, `CONTACT: `)

1. Table and writer (29): `has_table`; 12 `has_table_privilege` false (anon, authenticated, service_role × SELECT, INSERT, UPDATE, DELETE); opt in, one row, repeat keeps the first `opted_in_at` (moved to 2020 first, since one transaction has one `now()`), opt out deletes, opt out again changes nothing; 42501 for a project editor, an account admin, a global admin, admin_a on project B and anon; 22023 for each NULL argument; no refused call wrote a row.
2. Audit (4): two `contact.opt_in` rows in all; the opt-in row (project A, actor and subject admin_a, fields `{}`, no account, no entity, details `{"opted_in": true}`); the opt-out row (`{"opted_in": false}`); no log row written in the transaction holds `@` in `details` or `fields`.
3. Recipients (19): no EXECUTE for the three API roles; `'{}'`; one; two in opt-in order; the time beating the user id; the user id breaking a tie; the explicit contact not listed; NULL project `'{}'`; project B `'{}'`; deleting an editor grant of admin_a on project A keeps the opt-in; deleting the admin grant removes admin_a from the list and its opt-in; re-granted, not listed until opting in again, then listed; unconfirmed and placeholder addresses left out; both listed again.
4. Public contact (13, as anon unless named): NULL with two admins opted in and no explicit contact, for an unknown id and for NULL; the explicit `contact@example.org` exactly; project B NULL; the service role reads it; NULL for a stored contact that is not an address, has no dot in its domain, has a space, has two `@`, has 255 characters, or is a number; a 254-character address answered.
5. Leak test (23): the two opted-in addresses read into the temp table `leak_addr` (`GRANT SELECT ... TO anon, authenticated`), count 2; as anon and as a project editor of project A: the settings row is readable (so the scan is not vacuous), no settings row they read, no `get_public_app_settings` answer and no `project_admin_contact` answer holds either address, `private.project_contact_recipients` and `admin_project_people` each 42501; then with an explicit contact stored, `project_admin_contact` still holds neither, for both readers.

## Address gates

- `grep -v '^\s*--' <file> | grep -nE "u\.email|auth\.users"` on `schema/512-project-settings-rpcs.sql`: lines 207, 209, 211, 212, 213, all inside `private.project_contact_recipients` (lines 204 to 222). On `schema/112-admin-contact-opt-ins.sql`: line 14, the `user_id ... REFERENCES auth.users (id)` foreign key, which reads no address.
- `project_admin_contact` (lines 242 to 251): its code lines name neither `project_contact_recipients` nor `auth.users` (count 0).
- At the Task 1 commit, `grep -v '^\s*--' 512 | grep -c email` was 0.
- `grep -c "FUNCTION private.project_contact_recipients" 512` is 2 (the definition and its REVOKE line) and `"FUNCTION public.project_admin_contact"` is 3 (the definition, REVOKE and GRANT); each is defined once. `CREATE TRIGGER end_admin_contact_opt_in` is 1 in `512` and 1 in `00032`. `07` names `project_admin_contact` 3 times and `project_contact_recipients` 0 times.
- Function text in `00032` and `schema/512` compared directly: identical for all four new functions.

## The address rule (plan check N2)

The SQL rule is `jsonb_typeof = 'string'`, `^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$` and at most 254 characters. The stored schema's `z.email()` (zod 4.6.7) is `^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$`, with no length limit. Every address zod accepts matches the SQL pattern: its local part and labels hold no `@` or space, and its domain has a dot with text on both sides. So the two disagree in two ways. First, an address zod accepts that is longer than 254 characters gets NULL from SQL, and the static fallback is shown. Second, SQL accepts some values zod refuses, such as a one-letter top-level domain (`a@b.c`), non-ASCII characters (`ä@x.fi`) and `a..b@c.d`. Plan 08 applies the SQL answer last, so the visible contact follows SQL. The function's header states the rule and this comparison.

## Gates on the last code commit (`1301811a9`)

| Gate | Result |
|---|---|
| `yarn db:reset`, then `yarn workspace @openvaa/supabase test:db` | PASS, 97 files, 4614 tests (fresh reset after the last control) |
| `yarn check:schema-equivalence` | EQUAL (Task 1: CREATE FUNCTION 245, GRANT 836, TRIGGER 103; Task 2: 248, 839, 104) |
| `yarn assert:migrations-frozen` | 32 migrations match the manifest (`00032` sha `a2ef1396…3f92`) |
| `yarn db:lint:sql` | exit 0, 0 errors, 3 warnings (the pre-existing foreign keys without indexes); the private table is outside the lint's `public` scope and needs no entry, as `private.deployment_settings` has none |
| `yarn db:types` | `set_admin_contact_opt_in: { Args: { p_opt_in: boolean; p_project_id: string }; Returns: undefined }` (Task 1), `project_admin_contact: { Args: { p_project_id: string }; Returns: Json }` (Task 2) |
| `yarn lint:check` (typecheck, comment hygiene, rpc-nullability, project-scoped queries) | exit 0 at both task commits |
| Prettier on every touched file | clean |

## Migration and manifest

`00032_per_project_settings.sql` (number still provisional) gains these, in order: `'contact.opt_in'` inside the existing scope-constraint ADD; the table, its index, RLS and REVOKE; `set_admin_contact_opt_in` with REVOKE/GRANT; `private.project_contact_recipients` with REVOKE; `project_admin_contact` with REVOKE/GRANT; `end_admin_contact_opt_in` with REVOKE; and `CREATE TRIGGER end_admin_contact_opt_in`. `WHAT IT ADDS.` describes the table, the writer and its audit row, the recipients, the public contact and the trigger. `WHAT IT LEAVES.` names `public.grants` and its other triggers, `admin_project_people`, `admin_revoke_grant`, `get_public_app_settings` and `account_access_mail_settings`. Plan 04 re-issues the last two, so it must edit that sentence. The manifest sha was refreshed in both task commits.

## Targeted E2E (against `266-full`)

The database was reset after the last code commit (`1301811a9`) and the whole pgTAP suite was run; `yarn build` ran next, then one wrapper run.

| Run dir | Exit | Project passed / failed / did not run | 266-full | Delta | Title pin |
|---|---|---|---|---|---|
| `tests/e2e-runs/267-03-admin-account-flows` | 0 | 25 / 0 / 0 (the whole run, with setup and teardown: 27 / 0 / 0, 0 flaky) | 25 | 0 | `the Admin App's account flows › an invited project admin who asks for a link from the Admin App's login sets a password in the Admin App and reaches the Admin home` passed |

The run directory has no `VOID-host-suspend.txt`, and `restore.txt` ends `restore: ok`.

## Deviations from Plan

### Design choices within the plan

**1. `private.project_contact_recipients` is invoker, not definer.** The interfaces block gave it no security mode. The plan's privilege control expected the refused-call assertion to go red too, and that would happen only for a definer function. Invoker adds a second layer: even when EXECUTE is granted by mistake, an API role is still refused by the tables (`permission denied for table admin_contact_opt_ins`). Its callers are the owner's definer code, and they read both tables either way. So under that control only the privilege assertion went red. The behaviour the assertions describe holds.

**2. `project_admin_contact` also requires a JSON string.** `jsonb_typeof(settings #> '{admin,email}') = 'string'` is added to the pattern and the length. Without it, a stored object such as `{"a":"x@y.z"}` would be matched as text. It is pinned by the "that is a number" case.

**3. `end_admin_contact_opt_in`'s EXECUTE is also revoked from `service_role`**, like every `record_audit` trigger function's. The plan named PUBLIC, anon and authenticated.

**4. Extra pinning in 89, within the plan's files.** These go beyond the plan's list: the tie broken by user id, the NULL project's `'{}'`, five more malformed contacts and the 254-character boundary, project B's NULL contact, and the "settings row is readable" precondition in the leak test.

**5. `rls-policy-map.md` not edited.** The plan asked for an edit only if `deployment_settings` is listed there, and it is not: the map covers `public` and `storage` policies. The private table has no policy.

**6. Acceptance grep counts.** The function greps count the REVOKE and GRANT lines as well (2 and 3), as noted in 267-02's summary. Each function is defined once.

### Auto-fixed issues

None.

## Notes for later plans

- **267-04:** `account_access_mail_settings` (service role) can call `public.project_admin_contact(p)`, because the service role holds EXECUTE. Its answer is `{"email": ...}` or NULL. Update the `WHAT IT LEAVES.` sentence of `00032`, which names `get_public_app_settings` and `account_access_mail_settings` as left. The scope constraint in `00032` now has 16 names.
- **267-06:** `set_admin_contact_opt_in(p_project_id, p_opt_in)` returns void. Its refusals are 22023 (a NULL argument) and 42501 (no direct `(project, admin)` grant, which covers an account admin, a global admin and a project that does not exist). There is no P0002: the authority check comes first and a missing project has no grant.
- **267-08:** the generated type of `project_admin_contact` is `Returns: Json` and non-null, but the function answers NULL whenever no explicit contact is stored, so the adapter must treat `null` as "no contact". The answer has exactly one key, `email`. The rpc-nullability guard covers only `RETURNS TABLE` functions, so it does not flag this. The scoped-query guard needs a disposition for the new RPC literal.
- **267-09:** `07`'s anon census now holds nine names and the authenticated census thirty-two. The SKILL.md census paragraph is updated.
- **Support-ticket phase (270.1):** `private.project_contact_recipients(p_project_id uuid) -> text[]` is its recipient list. It returns trimmed addresses in opt-in order and `'{}'` when there are none. No API role may execute it, so call it from owner-owned definer code, for example a service-role-only public definer wrapper that sends the notification itself and never returns the list to a client. The opt-in has no UI yet: plan 06 adds the adapter method `setAdminContactOptIn`.

## Commits

- `1bb36324a` feat(267-03): private admin opt-ins and their writer, audited [db] [package]
- `1301811a9` feat(267-03): private opt-in recipients, the public contact reader, and the leak test [db] [package]

## Threat Flags

None beyond the plan's threat model. T-267-20 to T-267-27 are mitigated as planned, each with its pinned assertions and the controls above. One addition is the invoker-mode defence on the recipients function.

## Self-Check: PASSED

`112-admin-contact-opt-ins.sql`, `89-admin-contact.test.sql` and this file exist. Commits `1bb36324a` and `1301811a9` are in the log. The run directory holds exit 0 and no void marker.
