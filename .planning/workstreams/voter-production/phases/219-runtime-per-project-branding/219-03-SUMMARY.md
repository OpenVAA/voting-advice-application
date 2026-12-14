---
phase: 219-runtime-per-project-branding
plan: 03
subsystem: supabase / get_public_app_settings
tags: [migration, pgtap, security-definer, anon, branding, tdd]
requires:
  - 219-01 (spike; no input consumed by this plan beyond the phase decisions)
provides:
  - migration 00027_public_branding.sql: get_public_app_settings answers `customization` {favicon, font, publisherLogo, publisherName, theme}
  - pgTAP 38-get-public-app-settings.test.sql pins the widened answer (36 assertions)
affects: [219-04, 219-08]
tech-stack:
  added: []
  patterns:
    - "Anon definer answer names each member it returns; never the column. Per-member CASE: object as stored (plus JSON null where the app schema is nullable), else the JSON string \"invalid\""
key-files:
  created:
    - apps/supabase/supabase/migrations/00027_public_branding.sql
  modified:
    - apps/supabase/supabase/schema/106-app-settings.sql
    - apps/supabase/supabase/schema/301-auth-functions.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/38-get-public-app-settings.test.sql
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
    - .claude/skills/database/rls-policy-map.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
decisions:
  - "219-03: get_public_app_settings answers `customization` with exactly theme, font, favicon, publisherLogo, publisherName. Each is answered as stored when it is an object; favicon and publisherLogo, nullable in StoredCustomizationSchema, also when JSON null; otherwise \"invalid\". A JSON-null theme, font or publisherName is \"invalid\" because the app schema does not allow null there"
  - "219-03: a customization column that is not a JSON object answers all five members null (explicit jsonb_typeof guard before each `->`)"
  - "219-03: posters, translation overrides and the FAQ stay out (they may hold unpublished content); publisherName is in as the logo's accessible name"
metrics:
  duration: ~30 min of execution plus the E2E run
  completed: 2026-12-14
  tasks: 2
  files: 10
---

# Phase 219 Plan 03: Pre-Launch Branding Through get_public_app_settings Summary

Migration 00027 re-issues `public.get_public_app_settings(uuid)`. Its answer now carries a `customization` object with exactly five members: `theme`, `font`, `favicon`, `publisherLogo` and `publisherName`. Anon and grant-less callers can therefore read a closed project's branding subset. Each member is answered as stored when it is an object (and, for the two nullable images, when it is a JSON null), and as `"invalid"` otherwise. Posters, translation overrides, the FAQ and any unknown root never leave the database. The signature, SECURITY DEFINER, the empty search_path and both grants are unchanged. The frontend does not read the new member yet; plan 04 does.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | pgTAP pin (RED), then the function, migration and manifest (GREEN) | 806214e47 (RED), 9713d9cfb (GREEN) | 38-get-public-app-settings.test.sql, schema/106-app-settings.sql, schema/301-auth-functions.sql, migrations/00027_public_branding.sql, migrations.manifest.json |
| 2 | Types and the texts that describe the function | 747ed56cb | .claude/skills/database/{SKILL,schema-reference,rls-policy-map}.md, developers-guide app-settings page |

### RED (806214e47, before the function changed)

`plan (36)`. 13 of 36 failed:

- 12: the answer has exactly the top-level keys access, analytics, contestantApp and customization (have `{access,analytics,contestantApp}`)
- 13: the customization member has exactly the keys favicon, font, publisherLogo, publisherName and theme (have NULL)
- 14: anon reads the five branding members of the closed project B exactly as stored (have NULL)
- 20: anon reads the four values and the branding of the open project A, and they are A's own and not B's
- 22: a signed-in caller with no grants gets, for the closed project B, the answer anon gets
- 23 and 30: the two whole-answer literals in Section 5 (no `customization` member)
- 31: a theme stored as a string, a font as a number and a favicon as a list are answered "invalid", a JSON-null logo as null, and the valid publisher name as stored (have NULL)
- 32: a JSON-null theme or font, a logo stored as a string and a publisher name stored as a list are answered "invalid", a JSON-null favicon as null (have NULL)
- 33: a customization stored as a list instead of an object answers every branding member null (have NULL)
- 34-36: the three all-null literals (no project values, no row, unknown id)

Test 15, "no translation override, FAQ entry, poster or unknown customization root ... appears anywhere in the answer", passed in RED, as it should: the old function returned no customization at all. It guards against a GREEN that copies the column, and it is non-vacuous because the fixture stores `leak-` markers in each excluded member.

### GREEN (9713d9cfb)

- `yarn db:reset` then `supabase test db`: 85 files, 3883 tests, all pass (re-verified in the resumed session). Before that reset, 66 test 56 and 67 test 78 failed: both count rows of `admin_audit_log` across all projects and saw rows left by the killed E2E run. The plan's own `db:reset` step clears them. `07-rpc-security.test.sql` passes with no change (`git diff --stat` on it is empty).
- `yarn check:schema-equivalence`: EQUAL (schema/ and migrations/ build the same database).
- `yarn assert:migrations-frozen`: 27 migrations, the frozen ones match the manifest. The manifest sha256 of 00027 equals `sha256sum` of the file.
- `yarn db:lint:sql`: exit 0, "No schema errors found". The advisors print 3 warnings about unindexed foreign keys (`constituency_group_constituencies.constituency_id`, `election_constituency_groups.constituency_group_id`, `nominations.created_by`). These were there before this plan and are unrelated to it.

### Task 2

- `yarn db:types`: **no diff** in `packages/supabase-types/` (the signature is unchanged, `Returns: Json`). There is nothing to commit and no `[supabase-types]` tag.
- `grep -rn "four values\|exactly four" .claude/skills/database apps/supabase/supabase/schema | grep -i public_app_settings`: no hits.
- Prettier check passes on the touched markdown.

## Deviations from Plan

1. **[Rule 2 - correctness] Non-object column guard.** `customization` is nullable and unvalidated, so it may hold a list. Each `-> 'member'` read is wrapped in `CASE WHEN jsonb_typeof(v.customization) = 'object'`, and pgTAP pins the behaviour: a list column answers all five null, with no `"invalid"` and no content. In practice `->` on a non-object already yields NULL, so the guard makes the intent explicit rather than changing the result.
2. **Extra assertions beyond the plan's bullets:** a whole-answer `leak-` marker check (test 15), a second invalid-shape case covering JSON null for the non-nullable members and a string logo (test 32), and the non-object column case (test 33). Project A gained a `customization` too (its own `publisherName` and a leak-marked poster), so the A/B separation covers the branding.
3. **Formatting fold-in.** Prettier's SQL formatter wrapped the two new `ARRAY[...]` literals in the RED file. The reformatting is in the GREEN commit 9713d9cfb, not the RED one. No assertion changed.
4. **Commit tags.** Every commit is tagged `[db]`. No `[supabase-types]` tag was needed because `db:types` produced no diff.
5. **Docs sentence ahead of serving.** As the plan asks, the developers' guide now says a closed project's entry screens are branded from the subset. The frontend reads the subset from plan 04 on, so the sentence is true only once 04 lands, within this phase.
6. **A targeted E2E run despite "No E2E run".** The plan expected no served change, and the frontend copies only the four settings values out of the answer. Following the operator brief (one targeted green run after the last code commit), I ran the one project whose tests call the changed function: `perm-closed-project`. It is the terminal node of the suite, so its dependency closure runs every leaf. See § E2E.

## Checks

- `yarn lint:check`: exit 0. It includes `assert:migrations-frozen`, `assert:rpc-nullability` and `assert:comment-hygiene`.
- `yarn format:check`: exit 0.
- `yarn assert:comment-hygiene`: 2943 files, 0 violations.
- `yarn workspace @openvaa/frontend check`: 2744 files, 0 errors, 0 warnings.
- `yarn workspace @openvaa/frontend test:unit supabaseDataProvider`: 1 file, 131 tests, unchanged and green.
- I did not run `yarn test:unit` across all workspaces, because no package changed (`packages/supabase-types` has no diff).

## E2E

**BLOCKED: no green targeted run yet.** Baseline: `tests/e2e-runs/221-full-2` (1041/1041).

| Run dir | Result | Counts |
|---------|--------|--------|
| 219-03-perm-closed-project | killed by a container restart at 470/1041; not evidence | none |
| 219-03-perm-closed-project-2 | exit 1, no VOID marker | 498 passed, 1 failed, 542 did not run |
| 219-03-perm-closed-project-3 | exit 1, no VOID marker | 498 passed, 1 failed, 542 did not run |

In both runs the failure is `[voter-portrait-cache] results portraits are renditions served from the browser cache on a second load`. `waitForPortraits` timed out after 10 s with the 13 `<img>` elements still incomplete, and the 542 tests downstream did not run.

Root cause, environment rather than tree:
- Storage logged every one of its 254 `render/image` requests during run 3 as `ABORTED REQ`, and none returned.
- A fresh probe upload rendered with `000` after 60 s. On the idle host, `wget http://supabase_imgproxy_openvaa-local:5001/health` times out from both the storage and kong containers, but answers from the host.
- The raw table still holds `-A PREROUTING -d 172.18.0.11/32 ! -i br-719f818502fe -j DROP` (and the same for .13). These rules are left over from a Docker bridge that no longer exists. imgproxy is now 172.18.0.11 on `br-05084346082d`, so the rule drops all container traffic to it: the nft counter shows 21,496 packets dropped.
- The host is fresh after the restart. The 221-full-2 baseline ran with imgproxy reachable.

The fix is to delete the two stale raw PREROUTING rules. The auto-mode permission classifier denied it, so it needs the user's approval. Then the targeted run must be repeated under a new run dir, and its deltas recorded here.

Deltas against 221-full-2: none expected; this plan adds, renames and changes no spec or fixture.

There are no new or rewritten E2E tests, so no red-first run applies. There are no title pins and no new storage keys (`privacyAllowlists.ts` is untouched).

## Known Stubs

None. The `customization` member is consumed by plan 04 (the closed-project picker in `supabaseDataProvider.ts`).

## Threat Flags

None beyond the register:

- **T-219-06:** each member is named and the key set is pinned at every level, with leak-marked overrides, FAQ, posters and an unknown root stored beside the branding members.
- **T-219-06b:** a single all-null literal, now asked of a customization that still holds non-branding members.
- **T-219-E:** shape unchanged, and the 07 census is green and untouched.
- **T-219-05:** accepted; the frontend re-validates in plan 04.

## Requirements

BRAND-01 and BRAND-03 stay open. This plan makes the pre-launch subset readable, and serving it (plan 04 onward) closes them.
