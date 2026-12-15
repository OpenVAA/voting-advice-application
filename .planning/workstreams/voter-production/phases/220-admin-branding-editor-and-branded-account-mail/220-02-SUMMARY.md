---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 02
subsystem: supabase
tags: [branding, mail, account-access, migration, pgtap, rls, storage, db]
status: complete
requires:
  - 203 (account_access_mail_settings, migration 00012)
  - 219-03 (migration 00027, the last migration before this one)
provides:
  - migration 00028_account_mail_branding.sql — account_access_mail_settings answers `branding: { theme, logo }` (light theme inputs, light logo path)
  - pgTAP 78-account-mail-branding.test.sql — the branding subset, the absence of every other customisation value, and the app_settings/storage branding write refusals and admissions
affects: [220-05, 220-11, 220-12]
tech-stack:
  added: []
  patterns:
    - "A service-role mail reader answers named customisation members only, each JSON-type checked through nested CASE, JSON null otherwise"
key-files:
  created:
    - apps/supabase/supabase/migrations/00028_account_mail_branding.sql
    - apps/supabase/supabase/tests/database/78-account-mail-branding.test.sql
  modified:
    - apps/supabase/supabase/schema/502-email-helpers.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
decisions:
  - "220-02: account_access_mail_settings reads the settings row through a scalar subselect, so a project with no settings row answers `branding: {theme: null, logo: null}` rather than dropping the member"
  - "220-02: the RLS proof of D-05/D-10 is pgTAP 78 against the existing policies (no policy change); the refusal of an UPDATE is asserted by its affected-row count and by the column read back as postgres"
metrics:
  duration: about 12 min of execution plus a 1-min targeted E2E run
  completed: 2026-12-15
  tasks: 3 of 3
  files: 7
---

# Phase 220 Plan 02: account_access_mail_settings answers the mail branding subset Summary

Migration `00028_account_mail_branding.sql` re-issues the service-role-only `account_access_mail_settings` so that its answer is `{ defaultLocale, overrides, branding }`, with `branding` exactly `{ theme, logo }`. `theme` is the stored `customization.theme.light` when it is an object and `logo` is `customization.publisherLogo.path` when it is a string; each is JSON null otherwise, including for a project with no settings row. Nothing else of the customisation is answered. The new pgTAP file 78 pins that subset and proves, against the unchanged policies, that non-holders of `project.edit_app_settings` cannot write branding through `app_settings` or Storage while a project admin and a project editor can.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | d7dc32225 | test(220-02): add failing pgTAP for the account-mail branding subset and branding write refusals [db] |
| 1 GREEN | 95650f86a | feat(220-02): account_access_mail_settings answers the light theme and logo path [db] |
| 2 | 0058c82b2 | docs(220-02): database skill texts name the mail branding subset and the branding write authority |
| 3 | none | run artefacts only: `tests/e2e-runs/220-02-candidate-mail` |

## What was built

- **Task 1, RED** (`yarn db:reset` + `yarn workspace @openvaa/supabase test:db`, 86 files): 78 failed 12/39 — tests 1-4 (key sets, `branding.theme` = stored light theme with tint and overrides, `branding.logo` = light path) and 13-20 (the type-check nulls: theme as a string, light theme as an array, logo path as a number, publisher logo JSON null, a non-object customisation, `{}`, a NULL customisation, no settings row). 63 failed 1/30 (test 21, the top-level key set). The leak assertions (5-12), the unknown project NULL (21), the anon/authenticated 42501 calls (22-23) and all 16 write-authority assertions (24-39) passed on the old function, as expected: they pin the existing policy, since D-10 adds no policy.
- **Task 1, GREEN:** `schema/502-email-helpers.sql` and migration 00028 carry the same function text: nested `CASE` over `jsonb_typeof` (customisation object → member object → light theme object / path string), so no JSON operator sees a value of another type. Signature, `LANGUAGE sql STABLE`, `search_path = ''`, non-definer, and the REVOKE from PUBLIC/anon/authenticated + GRANT to service_role are unchanged and restated. The manifest entry is `00028_account_mail_branding.sql` with sha256 `f5ab8f6fbe7fbdd8eeb5bb6bcbdbd643af4baeaee80b275a329957ea8a56644f`, which matches `sha256sum`. pgTAP: 86 files, 3922 tests, PASS. `check:schema-equivalence` EQUAL; `assert:migrations-frozen`: 28 migrations match the manifest; `db:lint:sql` exit 0, with 0 errors and 3 warnings, the existing unindexed foreign keys on tables this plan does not touch. `git diff 302-rls.sql 400-storage.sql`: empty.
- **Task 2:** `yarn db:types` (after a `db:reset` that drops the pgTAP helpers, using the workspace CLI 3.3.0) produced no diff, since the function returns `jsonb`. `generatedTypesTestHelpersGate.test.ts` passes 2/2. `openvaa-stack-up` restored the stack (3 Edge Functions OPTIONS 200, imgproxy healthy). schema-reference's row for the function and a new rls-policy-map assertion-index row name the branding subset and pgTAP 78.
- **Task 3:** targeted run below.

## E2E

Run `tests/e2e-runs/220-02-candidate-mail`, `--project candidate-mail`, head `0058c82b2`: `wrapper-exit` 0, not void, restore ok. 5 expected, 0 unexpected, 0 flaky, 0 skipped, 0 did not run, across 3 projects (`data-setup-base` 1, `candidate-mail` 3, `data-teardown-base` 1).

Deltas against `tests/e2e-runs/219-full-2/results.json` (1059 tests, 141 projects): 0 for each of the three projects; no title changes (the spec file and title sets match per project). Against `tests/e2e-runs/220-01-perm-closed-project` (1059/1059, the same per-project counts as 219-full-2), the delta is also 0. No new E2E test (the plan adds none). As the plan states, plan 05's `perm-closed-project` run takes over the whole-suite coverage of the widened answer.

## Gates

`yarn build` (14/14), `yarn lint:check` (exit 0), `yarn format:check` (clean), `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings, 2750 files), `yarn test:unit` (27/27 tasks), `yarn assert:comment-hygiene` (0 violations), plus the plan's own gates: pgTAP (3922 pass), `check:schema-equivalence` (EQUAL), `assert:migrations-frozen`, `db:lint:sql` (exit 0), `db:types` (no diff), the helpers gate (2/2), and Prettier on the skill files.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] 63's whole-answer assertion for a project without settings**
- **Found during:** Task 1
- **Issue:** the plan said to change only 63's top-level key-set assertion, but 63 also compares the whole answer for a project with no settings row (`'{"defaultLocale": "sv", "overrides": {}}'`). That assertion fails once the answer gains `branding`.
- **Fix:** the expected value now includes `"branding": {"theme": null, "logo": null}`, and the description says so. The header paragraph of 63 now names the `branding` member and points to 78 instead of saying that nothing else of the customisation is answered. The `NOT LIKE` leak assertions are unchanged. Committed with GREEN, because it describes the new answer.
- **Commit:** 95650f86a

**2. [Rule 2 - Coverage] Extra non-vacuity and shape cases in 78**
- 78 also pins a publisher logo stored as JSON null, a customisation that is not an object, a NULL customisation, the overrides answered beside the branding, and a final count showing that only the holders' two uploads exist under the branding path. The plan count is 39.
- **Commit:** d7dc32225

## Known Stubs

None.

## Threat Flags

None. The change is the named members T-220-08 lists; EXECUTE remains service_role-only and is pinned in 78 by 42501 calls for anon and authenticated.

## Self-Check: PASSED

- FOUND: apps/supabase/supabase/migrations/00028_account_mail_branding.sql, apps/supabase/supabase/tests/database/78-account-mail-branding.test.sql
- FOUND commits: d7dc32225, 95650f86a, 0058c82b2
- FOUND: tests/e2e-runs/220-02-candidate-mail/wrapper-exit = 0, no VOID marker
