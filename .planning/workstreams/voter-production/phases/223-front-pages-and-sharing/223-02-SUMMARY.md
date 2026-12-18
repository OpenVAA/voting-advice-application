---
phase: 223-front-pages-and-sharing
plan: 02
subsystem: supabase
tags: [db, migration, rpc, pgtap, branding, posters]
requires: []
provides:
  - get_public_app_settings answers customization.poster, contestantPoster, adminPoster, shareImage
  - migration 00035_public_posters.sql (manifest line appended)
affects: [223-03 frontend seam (copies the four members for closed projects), 223-07 admin login poster, 223-09 OG tags on a closed project]
tech-stack:
  added: []
  patterns: [00033 migration shape (WHAT IT ADDS / CHANGES / LEAVES, full CREATE OR REPLACE, unchanged grant)]
key-files:
  created:
    - apps/supabase/supabase/migrations/00035_public_posters.sql
  modified:
    - apps/supabase/supabase/schema/106-app-settings.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
key-decisions:
  - "The four poster images follow the publisher-logo rule: an object or a JSON null as stored, any other value \"invalid\""
  - "Partner logos replace the posters as the stored member pgTAP 38 uses to prove nothing else leaks (the `leak-` marker), beside translation overrides, the FAQ and an unknown root"
metrics:
  duration: ~35min
  completed: 2026-12-18
  tasks: 2
  files: 8
---

# Phase 223 Plan 02: The posters and the share image are public before launch Summary

Migration 00035 extends the anon-executable definer RPC `get_public_app_settings` with the project's `poster`, `contestantPoster`, `adminPoster` and `shareImage` (D-07, A2), so the entry screens of a project closed for voters can show its posters and a link to it can preview with its share image; translation overrides, the FAQ and the partner logos stay private, pinned by pgTAP 38.

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | pgTAP first, then schema, migration, manifest | d5ca7268e (RED, [db]), 7790441b9 (GREEN, [db]) |
| 2 | Regenerated types | no commit: `yarn db:types` produced no diff |

## Verification

- RED: after `yarn db:reset` on the pre-change migrations, pgTAP 38 failed 16 of its 40 tests (13-18, 24, 26-27, 34-40); every other file passed.
- GREEN: after `yarn db:reset` with 00035, `yarn workspace @openvaa/supabase test:db`: 88 files, 3983 tests, all pass (38 now `plan (40)`: +4 assertions, one per poster image).
- `yarn assert:migrations-frozen`: 35 migrations in the manifest, frozen migrations match.
- `yarn check:schema-equivalence`: EQUAL (schema files vs migrations).
- `yarn db:lint:sql`: exit 0; 0 errors, 3 warnings, all the pre-existing unindexed foreign keys.
- `yarn db:types`: no diff in `packages/supabase-types` on a freshly reset database. (Run right after `test:db` it adds the pgTAP helper functions `create_test_data`, `set_test_user`, `test_id` and others, which the test run leaves in the database; that diff was discarded and the types regenerated after a reset.)
- E2E: none. Expected delta 0 against 222-full-6 (nothing served reads the new members until plan 03).

## pgTAP 38 contract changes

- Project B stores all four images; each is pinned as stored (4 new assertions), the key set is exactly `adminPoster, contestantPoster, favicon, font, poster, publisherLogo, publisherName, shareImage, theme`, and the `leak-` check now covers overrides, FAQ, a `partnerLogos` array and an unknown root.
- Invalid answers: a poster stored as a list, a share image as a string, a Contestant App poster as a number and an admin poster as a boolean are `"invalid"`; JSON-null admin poster, poster and share image are null.
- The all-null answers (nothing declared, no row, unknown id) gain the four members, all null; the "declares nothing" case now hides a `partnerLogos` array instead of a poster.
- Project A's answer includes its stored poster.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Docs accuracy] Database skill docs described the five-member answer**
- **Found during:** Task 1 (grep for stale "five branding members")
- **Issue:** `.claude/skills/database/SKILL.md`, `schema-reference.md` and `rls-policy-map.md` still said the RPC answers five branding members and that the posters stay out.
- **Fix:** Updated to nine members, six images nullable, partner logos private.
- **Commit:** 7790441b9

## Threat mitigations

- T-223-02: only four named image members added; pgTAP pins the exact key set and that overrides, FAQ, partner logos and unknown roots never appear.
- T-223-02b: the all-null answer stays identical for no row, nothing declared and unknown id (three pgTAP assertions).

## Self-Check: PASSED

- `apps/supabase/supabase/migrations/00035_public_posters.sql` exists; commits d5ca7268e and 7790441b9 are on the branch.
