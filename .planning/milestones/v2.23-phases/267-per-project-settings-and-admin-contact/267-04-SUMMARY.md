---
phase: 267-per-project-settings-and-admin-contact
plan: 04
subsystem: database
tags: [postgres, pgtap, supabase, settings, analytics, mail, header-injection, docs]
requires:
  - phase: 267-03
    provides: "public.project_admin_contact (service_role executes it), private.admin_contact_opt_ins, private.project_contact_recipients, migration 00032"
  - phase: 267-01
    provides: "isMailSenderName and its test vectors; the analytics consent and visit-id mode vocabularies"
provides:
  - "public.get_public_app_settings answers analytics.enabled, analytics.consentMode and analytics.visitIdMode beside trackEvents (seven values in all), each as stored when acceptable or JSON null, else \"invalid\""
  - "public.account_access_mail_settings answers senderName (display-name rule, else null) and adminContact (project_admin_contact's answer) beside defaultLocale and overrides; now LANGUAGE plpgsql"
  - "pgTAP 90-per-project-settings.test.sql (31 assertions): two projects, each answered its own registration modes, overrides, display name, contact and analytics settings"
  - "Docs: bank-ID enablement per project by registrationModes with its two caveats; every message overridable per project, the account mails included"
affects: [267-05, 267-07, 267-08, 267-09, 270]
tech-stack:
  added: []
  patterns:
    - "A SQL reader that answers a header-bound value only when it passes the same rule as the TypeScript validator, proved by the shared vectors and an unfiltered control"
    - "PL/pgSQL body for a function in an earlier schema file that calls a function defined in a later one (schema files are applied in filename order with function bodies checked)"
key-files:
  created:
    - apps/supabase/supabase/tests/database/90-per-project-settings.test.sql
  modified:
    - apps/supabase/supabase/schema/106-app-settings.sql
    - apps/supabase/supabase/schema/502-email-helpers.sql
    - apps/supabase/supabase/migrations/00032_per_project_settings.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql
    - apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql
    - .claude/skills/database/schema-reference.md
    - apps/docs/src/routes/(content)/developers-guide/contestant-app/registration/+page.md
    - apps/docs/src/routes/(content)/developers-guide/contestant-app/bank-authentication/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
decisions:
  - "account_access_mail_settings is LANGUAGE plpgsql: 502 sorts before 512, where project_admin_contact is defined, and a SQL body is checked at creation, so the schema-files build failed (42883). Signature, STABLE, invoker mode and grants unchanged."
  - "The display-name rule in SQL is the plan's (char_length 1..64, no [[:cntrl:]<>\"\\\\], btrim <> ''). It matches isMailSenderName on every shared vector; it differs only on a name made solely of non-ASCII whitespace (e.g. NBSP), which JS trim() refuses and btrim accepts. Such a name cannot inject a header."
requirements-completed: []  # CFG-02, CFG-04, STATIC-01: database halves; plans 05, 06, 07, 08 finish them
metrics:
  duration: "about 2 h 50 min (of which about 1 h 25 min E2E)"
  completed: 2026-12-14
---

# Phase 267 Plan 04: per-project settings reach their readers Summary

`get_public_app_settings` answers the project's analytics switch and its consent and visit-id modes. `account_access_mail_settings` answers the project's mail display name, filtered against header injection, and its explicit public contact. A new two-project pgTAP file proves that every per-project setting of this phase is answered per project. The docs now say that bank-ID enablement and message overrides are per project and need no new key.

## Base-hunk check (before Task 2)

`git diff HEAD...origin/akita-ship-wip -- apps/supabase/supabase/schema/106-app-settings.sql apps/supabase/supabase/schema/502-email-helpers.sql | grep '^@@'` printed one hunk: `@@ -61,14 +61,11 @@ BEGIN`, in `resolve_email_variables` (the default-locale COALESCE). It touches neither re-issued function, so there was no hand-back.

## Tasks

| Task | Commit | What |
|------|--------|------|
| 1 | `4e24af3f1` | `get_public_app_settings` answers the analytics switch and modes [db] |
| 2 | `f5c08786b` | mail settings answer the display name and the contact; two-project settings test; docs [db] |

`[package]` was dropped from Task 2's message: `yarn db:types` changed nothing, because both signatures are unchanged.

## Red-first outputs

**Task 1 (pgTAP 38, written first, on a fresh reset):** `Failed 13/35 subtests`, tests 12-14 (the three stored members of B), 18 (the four-key lock), 20, 22, 23 (whole answers), 24, 25 (the new invalid cases), 32-35 (null and all-null answers). Only file 38 was red.

**Task 2 (pgTAP 63 and 90, written first):** in 63, `Failed test 21: "CANDIDATE-MAIL: the answer has exactly the keys adminContact, defaultLocale, overrides and senderName"`. In 90, `Looks like you failed 20 tests of 31`, tests 7-25 and 27 (every display-name and contact assertion; the bank-ID, overrides, opted-in-recipient, analytics and unknown-project assertions held on the old function, as expected).

## Header-injection control

The control was applied as `postgres` on the local database with psql: `account_access_mail_settings` was re-created with `'senderName', (SELECT s.settings #>> '{mail,senderName}' ...)`, unfiltered. Then `supabase test db .../90-per-project-settings.test.sql` was run.
- Against the SQL-language form: `Failed tests: 9-17, 23`. That is all nine refused vectors (empty, blank, 65 characters, `a\r\nBcc: x@y`, `a\nb`, `a\tb`, `a"b`, `<x>`, `a\b`) and the number `42`.
- Against the final PL/pgSQL form, run again: the same `Failed tests: 9-17, 23`.
After each run: `yarn db:reset`, then the whole suite green.

These vectors also show that `[[:cntrl:]]` in this Postgres matches CR, LF and tab. The accepted vector `repeat('ä', 64)` (128 bytes) shows that the length is counted in characters.

## pgTAP counts

| Point | Files | Tests |
|-------|-------|-------|
| Before (267-03) | 97 | 4614 |
| After Task 1 (38: 30 -> 35) | 97 | 4619 |
| After Task 2 (90: +31) | 98 | 4650 |

Every count was taken on a fresh `yarn db:reset`. Result: PASS.

## Migration state

`00032_per_project_settings.sql` (number still provisional) ends with `CREATE OR REPLACE FUNCTION public.get_public_app_settings` and then `CREATE OR REPLACE FUNCTION public.account_access_mail_settings`. Both bodies are byte-identical to `schema/`, and both functions keep their grants (CREATE OR REPLACE keeps them, so no GRANT is re-issued). `WHAT IT ADDS.` describes both re-issues. `WHAT IT LEAVES.` no longer names the two functions as left. It names the other four values of `get_public_app_settings` and their rules, and the `defaultLocale`, `overrides` and unknown-project NULL of `account_access_mail_settings`. It ends "No published answer holds an opted-in admin's address." The manifest sha was refreshed in each commit; the final value is `81af65c97174b10e53adcf0e7eb6cfa3b4d336bada8521d2820ea073311c7a86`. The scope constraint is untouched (16 names).

## Gates

| Gate | Result |
|------|--------|
| `yarn workspace @openvaa/supabase test:db` | PASS, 98 files, 4650 tests |
| `yarn check:schema-equivalence` | EQUAL (CREATE FUNCTION 248, GRANT 839, CREATE TRIGGER 104) |
| `yarn assert:migrations-frozen` | frozen migrations match the manifest (32) |
| `yarn db:lint:sql` | exit 0; 0 errors, the 3 known foreign-key-index advisories |
| `yarn db:types` | no change |
| `yarn lint:check` | green (both tasks) |
| prettier on touched files | clean |
| `git diff --stat d9f64b534..HEAD -- apps/supabase/supabase/functions` | empty |

No Edge Function changed, so no deno check was needed. No TypeScript changed, so no unit or typecheck run was needed.

## Targeted E2E runs (baseline `tests/e2e-runs/266-full`)

| Run dir | Exit | Void | Run total | Project passed / failed / did not run | Baseline | Delta | Title pin |
|---------|------|------|-----------|------------------|----------|-------|-----------|
| `267-04-perm-closed-project` | 0 | no | 1034 passed (60.0 m; its setup depends on every leaf) | 22 / 0 / 0 | 22 | 0 | passed |
| `267-04-contestant-email-registration` | 0 | no | 19 passed | 17 / 0 / 0 | 17 | 0 | passed |
| `267-04-contestant-password-recovery` | 0 | no | 8 passed | 6 / 0 / 0 | 6 | 0 | passed |
| `267-04-admin-contestants` | 0 | no | 49 passed | 47 / 0 / 0 | 47 | 0 | passed |
| `267-04-candidate-mail` | 0 | no | 5 passed | 3 / 0 / 0 | 3 | 0 | passed |
| `267-04-invitation-contract` | 0 | no | 18 passed | 16 / 0 / 0 | 16 | 0 | passed |

The `perm-closed-project` run executed the whole suite, 1034/1034, at `f5c08786b`. Every one of the six projects is at its baseline count in that run too. The mail functions parse the answer with two extra members and still pass, so `parseMailSettings` ignores unknown members as expected.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `account_access_mail_settings` re-issued in PL/pgSQL**
- **Found during:** Task 2, `yarn check:schema-equivalence`.
- **Issue:** the schema-files side failed to build: `ERROR: function public.project_admin_contact(uuid) does not exist (SQLSTATE 42883)`. `502-email-helpers.sql` sorts before `512-project-settings-rpcs.sql`, and Postgres checks a SQL-language body at creation. The migrations side passed, because `00032` defines the contact reader first.
- **Fix:** the body becomes `BEGIN RETURN (<the same SELECT>); END;` in PL/pgSQL, which resolves the call at run time. Signature, STABLE, invoker mode and grants are unchanged. The header comment says why. The alternative, moving `project_admin_contact` into `106-app-settings.sql`, would have edited plan 03's files (512, the header of pgTAP 89) and was not taken.
- **Files:** `schema/502-email-helpers.sql`, `migrations/00032_per_project_settings.sql`, the skill row.
- **Commit:** `f5c08786b`

**2. [Rule 1 - Test literal] pgTAP 63 needed one more change than the key lock**
- **Issue:** the plan says "nothing else in the file changes", but 63 #25 compares the whole answer of a project with no settings row with `{"defaultLocale": "sv", "overrides": {}}`. It went red when the function gained the two members.
- **Fix:** the literal gains `"senderName": null, "adminContact": null`, and its description names them.
- **Commit:** `f5c08786b`

**3. [Formatting] The key-lock array in 38 spans six lines**
- Prettier's SQL plugin breaks `ARRAY['consentMode', 'enabled', 'trackEvents', 'visitIdMode']` over six lines. The acceptance grep for it on one line therefore counts 0. The content is the four sorted names, and `format:check` takes precedence.

**4. [Test design] Invalid-value vectors in 38**
- The section-5 leak row gains `leak-` markers for the three members (`"leak-12"`, `{"leak-13": true}`, `["leak-14"]`). The plan's near-miss words are asserted in two more cases: `enabled: "no"` with `consentMode: "open"` and `visitIdMode: "cookie"`, then `consentMode: 1` beside an accepted `visitIdMode: "memory"`. The section comment says that these near misses carry no marker.

## Known Stubs

None. `senderName` and `adminContact` are answered but no mail carries them yet. This is deliberate (operator round Q1); Phase 270 puts them on the wire.

## Notes for later plans

- **Phase 270 (EDGE-03):** read `senderName` and `adminContact` from the `account_access_mail_settings` answer that `account-access` already fetches (`index.ts` lines 299 and 413). `parseMailSettings` in `_shared/mailTemplates.ts` currently drops them. A null `adminContact` means "use the deployment's static `admin.email`" as the reply-to. `senderName` is already filtered (null when unsafe), but `SMTP_FROM` may already carry a display name (`Name <addr>`), so parse the bare address out before composing `"<senderName>" <addr>`. The SQL rule refuses `"` and backslash, so quoting the name is safe.
- **267-05 / 267-07:** `get_public_app_settings(p)->'analytics'` now holds `trackEvents`, `enabled`, `consentMode` and `visitIdMode`. Each is a valid value, JSON null (unset or stored null), or `"invalid"`. Treat `"invalid"` as the parse failing, as for `trackEvents`.
- **267-08:** `scripts/assert-project-scoped-queries.mjs`'s docblock says the function "returns four stored settings values". It now answers seven.
- **Display-name divergence:** a name made only of non-ASCII whitespace (e.g. U+00A0) passes SQL's `btrim` but fails JS `trim()`. It is harmless for headers. If a later plan wants exact parity, use `btrim(v, <JS whitespace set>)` or `v ~ '[^[:space:]]'`.
- **Ordering:** a SQL-language function in a schema file may call only functions defined in an earlier file. A later re-issue of `account_access_mail_settings` must stay in PL/pgSQL, or the contact reader must move earlier.

## Self-Check: PASSED

- Files: `90-per-project-settings.test.sql`, `106-app-settings.sql`, `502-email-helpers.sql`, `00032_per_project_settings.sql` exist.
- Commits `4e24af3f1` and `f5c08786b` exist in `git log`.
