---
phase: 268-per-project-locale-subsets
plan: 02
subsystem: database
tags: [supabase, pgtap, i18n, audit, multi-tenant, mail]
requires: [268-01 (none at the SQL level), 265 complete]
provides:
  - public.project_locale_settings(uuid) -> jsonb {defaultLocale, locales} (anon, authenticated, service_role)
  - public.set_project_locales(uuid, text[], text) (authenticated; project.edit_project_settings)
  - project.locales audit row (record_project_audit; scope-action CHECK)
  - account_access_mail_settings answers locales; resolve_email_variables answers a preferred locale only inside the subset
  - migration 00042_per_project_locales.sql, pgTAP 95-project-locales.test.sql
affects: [268-03 (memo reads project_locale_settings), 268-09 (MailSettings.locales), 268-10 (setProjectLocales adapter method), 268-13 (migration number re-check)]
tech-stack:
  added: []
  patterns: [definer writer with authority before existence; audit row per changed column group from the table trigger]
key-files:
  created:
    - apps/supabase/supabase/migrations/00042_per_project_locales.sql
    - apps/supabase/supabase/tests/database/95-project-locales.test.sql
  modified:
    - apps/supabase/supabase/schema/512-project-settings-rpcs.sql
    - apps/supabase/supabase/schema/511-access-rpcs.sql
    - apps/supabase/supabase/schema/110-admin-audit-log.sql
    - apps/supabase/supabase/schema/502-email-helpers.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql
    - packages/supabase-types/src/database.ts
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/SKILL.md
decisions:
  - "set_project_locales asks user_can(project, edit_project_settings) first (42501), then UPDATEs; NOT FOUND after the UPDATE is P0002. A global grant reaches every project id, so only a global holder can reach P0002 — the interface's separate global-scope probe would be dead code."
  - "The project.locales row's fields name only the changed columns of {locales, default_locale}; details always carry both values on each side."
  - "Generate the types on a freshly reset database: the pgTAP suite commits its helper functions (set_test_user, create_test_data, ...) and db:types would otherwise emit them."
metrics:
  duration: ~80 min (of which ~60 min E2E)
  completed: 2026-12-16
---

# Phase 268 Plan 02: Project locale reader, audited writer and subset-aware mail readers Summary

The database side of per-project locale subsets. Anon, authenticated and the service role can read a project's `{defaultLocale, locales}` through `project_locale_settings`. `set_project_locales` is now the only writer of `locales` after a project is created: it is gated on `project.edit_project_settings`, checks authority before existence, and each change of `locales` or `default_locale` leaves one `project.locales` audit row, including a direct `default_locale` UPDATE. The two mail readers now pick a locale inside the project's subset. pgTAP 95 pins all of this, including that a localized value is kept when its locale is removed and added back.

## Operator round, starting point

- Operator round: every item at ★ (Q2 ★: `project.edit_project_settings`; P6 ★: one reader `project_locale_settings`). Nothing stops and there is no located change for this plan.
- Start: `359c26a30` on `feat/multi-tenant-foundations`. `00041_per_project_settings.sql` was the last migration, so this plan's migration is `00042` as planned.
- Re-read after Phase 265: every file in `files_modified` matched the plan's description (`record_project_audit` and its trigger in 511, `admin_audit_log_scope_action_check` in 110, `set_project_features`/`project_features` in 512, 502 whole). Phase 265 changed none of them.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Reader, writer, audit row, migration and pgTAP 95 | `8d8ab1356` | 512, 511, 110, 00042, manifest, 95, 07, database.ts, schema-reference.md, SKILL.md |
| 2 | The two mail readers answer inside the subset; two-project pgTAP; targeted runs | `1b8dc1534` | 502, 00042, manifest, 95, 63, schema-reference.md |

## Red first and controls

- Task 1: pgTAP 95 (36 assertions) failed before the schema change: `function public.project_locale_settings(uuid) does not exist`, planned 36, ran 0.
- **Authority control** (psql as `postgres`: `set_project_locales` re-created without its `user_can` check). File 95 went red at tests 11–16, 18 and 21: "LOCALES: an editor of project A is refused the writer on project A", the same for an admin of project B and an admin of account B with their "unchanged" rows, "project A is unchanged after anon is refused", and "an unknown project is refused with 42501 to an admin of project A". Then `yarn db:reset` and the whole suite green.
- **Hide-not-delete control** (psql as `postgres`: the writer re-created with an extra `UPDATE public.questions SET name = (SELECT jsonb_object_agg(...) FROM jsonb_each(name) ... WHERE k = ANY (p_locales)) WHERE project_id = p_project_id AND p_locales IS NOT NULL`). File 95 went red at test 36 only: "LOCALES: Hide, never delete: the question's text in every locale is stored unchanged", have `{"en": "E", "fi": "F"}`, want `{"en": "E", "fi": "F", "sv": "S"}`. Then `yarn db:reset` and the whole suite green.
- Task 2: the mail section of 95 (8 assertions) and the updated 63 went red before 502 changed. 95 tests 37, 39 and 40 failed: A's subset, B's JSON null subset, and "a stored sv outside the subset of project A answers its default fi". 63 tests 21 (the key list) and 25 (project B's whole answer) failed. All were green after the change.

## Checks

| Check | Result |
| --- | --- |
| `yarn workspace @openvaa/supabase test:db`, fresh reset (Task 1) | PASS, 103 files, 4842 tests (twice: after the change and after both controls) |
| `yarn workspace @openvaa/supabase test:db`, fresh reset (Task 2) | PASS, 103 files, 4850 tests |
| `yarn db:types` (fresh reset) | Task 1: +2 functions (`project_locale_settings`, `set_project_locales`); Task 2: no change (return types unchanged) |
| `yarn db:lint:sql` | exit 0, 0 errors (3 warnings that were already there: unindexed foreign keys on untouched tables) |
| `yarn check:schema-equivalence` | EQUAL (both tasks) |
| `yarn assert:migrations-frozen` | pass, 42 migrations |
| `assert:comment-hygiene`, `assert:rpc-nullability`, `assert:project-scoped-queries`, `assert:grant-permission-enum` | pass |
| `yarn lint:check` | exit 0 (warnings in dev-seed and frontend that were already there) |
| `yarn format:check` | clean |

Acceptance greps: `FUNCTION public.project_locale_settings\|FUNCTION public.set_project_locales` in 512 = 2. `project.locales` in 110 = 1. `locales` in `303-column-grants.sql` = 1 before and after. `WHAT IT ADDS.` in 00042 = 1, and the manifest holds its current sha256 `b68955a8…`. Both functions appear in `database.ts`. `'locales', to_jsonb(pr.locales)` in 502 = 1, and `account_access_mail_settings` is still `LANGUAGE plpgsql`.

## Targeted E2E runs

Baseline: `tests/e2e-runs/265-10-perm-closed-project` (serves as `265-full`, 1125/1125). The database had this branch's migrations applied (`yarn db:reset` after the last schema change). Each run was compared with the baseline's `results.json` per project: test counts and title sets.

| Run dir | Exit | Passed / failed / did not run / flaky | Void | Target project count (base) | Delta | Titles |
| --- | --- | --- | --- | --- | --- | --- |
| `tests/e2e-runs/268-02-candidate-mail` | 0 | 5 / 0 / 0 / 0 | no | candidate-mail 3 (3) | 0 | pinned (3 projects incl. data setup/teardown) |
| `tests/e2e-runs/268-02-invitation-contract` | 0 | 18 / 0 / 0 / 0 | no | invitation-contract 16 (16) | 0 | pinned (3 projects) |
| `tests/e2e-runs/268-02-perm-localisation-positive` | 0 | 522 / 0 / 0 / 0 | no | perm-localisation-positive 2 (2) | 0 | pinned: all 66 projects of its dependency graph equal the baseline in count and titles |

## Deviations from Plan

- **94-per-project-settings.test.sql not edited.** The plan lists it, but it has no assertion that pins the whole `account_access_mail_settings` answer: it reads `-> 'overrides'`, `-> 'senderName'` and `-> 'adminContact'` one member at a time, so the new `locales` member changes nothing there ("nothing else changes"). 63 was the only file with whole-answer pins (the key list and project B's answer).
- **Refusal order written as authority, then UPDATE, then NOT FOUND → P0002**, not as a separate global-scope probe inside the 42501 branch. The two are equivalent because `user_can` answers true at project scope for any id when the caller holds a global grant. See decisions.
- **Mail readers placed in schema order inside 00042** (110 → 502 → 511 → 512). The plan says "append", but the migration's statements follow the schema files' order, as its Task 1 instruction asks.
- **Instructions from the caller that override the plan's general constraints.** The caller asked for a push after each commit and a brief STATE.md Current Position update, which the 268-01 execution constraints ("do not push", "do not edit STATE.md") would otherwise forbid.
- Task 2's commit carries `[package]` as the plan's message prescribes, but `yarn db:types` produced no change there, so no file under `packages/` changed in that commit.

No auth gates. No stubs: both functions are wired to real columns. No threat surface outside the plan's threat model: T-268-04/05/07/08/09 are mitigated and pinned by pgTAP 95, and T-268-06 is accepted (the reader answers only locale codes).

## Hand-overs

- 268-03: read `project_locale_settings(p_project_id)` (anon). It answers `locales` in the stored order and `null` for no subset. The pool intersection and pool order belong to `effectiveProjectLocales` (268-01).
- 268-09: `account_access_mail_settings` answers `locales` (JSON array or null) beside `defaultLocale`.
- 268-10: `set_project_locales` errors are 22023 / 42501 / P0002 / 23514 (the CHECK; 266-05 already maps it to `invalid-locales`). Pitfall 12's guard dispositions belong to the plan that adds the frontend callers; `assert:project-scoped-queries` passes now because nothing in the frontend calls either function yet.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/migrations/00042_per_project_locales.sql
- FOUND: apps/supabase/supabase/tests/database/95-project-locales.test.sql
- FOUND: commit 8d8ab1356, commit 1b8dc1534
- FOUND: tests/e2e-runs/268-02-candidate-mail, 268-02-invitation-contract, 268-02-perm-localisation-positive (each exit 0, no VOID marker)
