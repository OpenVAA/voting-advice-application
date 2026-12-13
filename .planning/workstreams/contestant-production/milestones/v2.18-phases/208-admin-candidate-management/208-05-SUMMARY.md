---
phase: 208-admin-candidate-management
plan: 05
subsystem: database, frontend
tags: [supabase, pgtap, version-guard, OV007, contestant, data-writer, svelte5]
requires:
  - 208-01 (admin_update_entity, the OV007 guard idiom)
  - 208-04 (migration 00014, so this plan's migration is 00015)
provides:
  - public.upsert_answers(entity_type, uuid, jsonb, timestamptz, boolean DEFAULT false), returning { answers, updated_at }; the 4-argument overload dropped
  - public.update_entity_properties(entity_type, uuid, jsonb, timestamptz), SECURITY INVOKER, column whitelist, lock first, version guard
  - private.entity_write_refused (not found / OV007 / 42501 after a guarded write that wrote no row)
  - get_entity_user_data.updated_at (14th output column)
  - EntityUserData.version; SetAnswersResult and UpdateEntityPropertiesResult with version, changed and (properties) locked arms
  - utils/entityImageUpload.ts (uploadEntityImage, ALLOWED_IMAGE_EXTENSIONS), the one image upload path both writers use
  - EntityUserDataState: chained versions, { type: 'changed' } from saveAnswers and save()
affects: [208-06, 208-07, 208-08, 208.1]
tech-stack:
  added: []
  patterns:
    - "Version-guarded contestant write: UPDATE … AND updated_at = p_expected_version, then a shared refusal helper reads the row as the caller to tell not-found, OV007 and 42501 apart"
    - "Client chaining: the version is read when a queued write's turn comes and the version it answers is stored before the next write runs"
key-files:
  created:
    - apps/supabase/supabase/migrations/00015_entity_version_guard.sql
    - apps/supabase/supabase/tests/database/68-entity-version-guard.test.sql
    - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.test.ts
  modified:
    - apps/supabase/supabase/schema/503-entity-rpcs.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/10-schema-migrations.test.sql
    - apps/supabase/supabase/tests/database/21-entity-organization.test.sql
    - apps/supabase/supabase/tests/database/33-entity-type-collision.test.sql
    - apps/supabase/supabase/tests/database/36-entity-identity.test.sql
    - apps/supabase/supabase/tests/database/55-answers-lock.test.sql
    - packages/supabase-types/src/database.ts
    - packages/supabase-types/src/database.overrides.ts
    - packages/supabase-types/RPC-NULLABILITY.md
    - scripts/assert-project-scoped-queries.mjs
    - apps/frontend/src/lib/api/base/dataWriter.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.integration.test.ts
    - apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts
    - apps/frontend/src/lib/server/contestant/identityProviderRegistration.test.ts
    - apps/frontend/src/routes/api/contestant/identity-provider/+server.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.type.ts
    - apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.test.ts
decisions:
  - "OPERATOR FLAG (orchestrator resolution 2): the row-version guard is accepted as locked. It refuses a contestant's save after ANY write to the row, disjoint fields included (an admin confirming the entity refuses the contestant's next autosave once). UX: the draft is kept, the entity is reloaded with its new version, the save resolves `changed`, one action re-saves; versions are chained through #enqueue so a contestant's own consecutive writes are never refused"
  - "upsert_answers is dropped and recreated with p_expected_version timestamptz as the 4th parameter before p_overwrite boolean DEFAULT false; NULL version is 22023; returns { answers, updated_at }; no overload is left (pg_proc count 1, asserted)"
  - "update_entity_properties whitelist = intersection of the writer's ENTITY_PROPERTY_COLUMNS and the column grants: candidate first_name, last_name, image; organization name, short_name, image, color. A candidate's short_name is not written by the app and is refused 22023"
  - "Refusal order on both contestant RPCs: NULL version (22023), then the lock (OV002 unless project.edit_entities), then the guarded UPDATE; on no row private.entity_write_refused reads the row as the caller: not visible -> 'Entity not found or access denied: <id>' (P0001), visible with another updated_at -> OV007, visible with the same updated_at -> 42501"
  - "A readable row the caller does not edit is now 42501 ('<fn>: the entity cannot be edited by the caller') instead of the not-found P0001: org_a (open project) for a candidate editor in pgTAP 10 and 33; unreadable rows (candidate_a2 has no nomination, project B rows) keep P0001"
  - "Property writes under the lock resolve a new `{ type: 'locked' }` arm (the table update had no locked arm: it was a PGRST116 throw); the state maps it to `failure` with the staged properties kept"
  - "SetAnswersResult = { type: 'saved', answers: LocalizedAnswers | UNVERIFIED_ANSWERS, version: string | undefined } | { type: 'changed' }; version is undefined only when the reply holds none, and answers is then unverified"
  - "getEntityUserData throws when the row holds no version (no write could be made from it); updateEntityProperties throws when a stored write's reply holds no version"
  - "The identity-provider names endpoint (server) reads the organization's version through getEntityUserData immediately before update_entity_properties; its dependency type is OrganizationNamesWrite (no version), the route adds it"
  - "EntityUserDataState keeps the version it last wrote over an init of the same entity (like #written), so a refresh read that began before a write does not hand the next write an older version; reloadEntityData replaces it"
  - "upsert_answers is now REVOKEd from PUBLIC and anon (it was granted to authenticated only through PUBLIC's default before), matching get_entity_user_data"
metrics:
  duration: "~95 min"
  completed: 2026-12-02
  tasks: 3
  files: 25
---

# Phase 208 Plan 05: Contestant-side row-version guard Summary

A contestant's answer write and property write now carry the entity row's `updated_at`, and the database refuses a write over a newer row with OV007 and stores nothing. The writer reports that refusal as `changed`. The contestant state chains each write's returned version into the next one, and on `changed` it keeps the draft and reloads the entity. The lock (OV002) is always asked before the version.

## What was built

**Task 1: SQL, migration 00015, pgTAP, types** (`30c8beaaf`)
- `503-entity-rpcs.sql`:
  - `get_entity_user_data` returns `updated_at`.
  - `upsert_answers` takes the required version, guards its UPDATE and returns `{ answers, updated_at }`.
  - New `update_entity_properties`: SECURITY INVOKER, per-type whitelist, shape checks, lock first, then the guarded UPDATE. It returns the given columns plus `updated_at`.
  - New `private.entity_write_refused`: the one statement of the not-found / OV007 / 42501 refusal order.
  - Grants: EXECUTE to authenticated, revoked from PUBLIC and anon.
- Migration `00015_entity_version_guard.sql`:
  - Header in the WHAT IT ADDS / CHANGES / LEAVES style.
  - Drops `upsert_answers(entity_type, uuid, jsonb, boolean)` and `get_entity_user_data(uuid, entity_type, uuid)`. The second is dropped because a RETURNS TABLE column change cannot be made with CREATE OR REPLACE.
  - The body is the schema blocks byte for byte. Manifest sha256 `bcbc2974f4f5d733ca4b0a158fd3fda580fa7f6bdb6f04160fb3359bc97ce679`.
- pgTAP:
  - New `68-entity-version-guard` (34 assertions, `VERSION-GUARD: `). `pg_temp.backdate` moves a row's version an hour back with `set_updated_at` disabled, because `now()` is constant within the file's transaction. It covers:
    - a write, then a chained write, then a stale write refused OV007 with nothing stored, for both RPCs;
    - a stale property write and a stale answer write after an `admin_update_entity` rename;
    - 22023 for a NULL version, an unknown key, a candidate `short_name`, a wrong shape and a faction;
    - 42501 for a readable row the caller does not edit, given its current version;
    - P0001 for a row the caller cannot read;
    - OV001 for a renamed confirmed candidate;
    - under `locked`: OV002 with the current and with a stale version, rows unchanged, and the project admin admitted on both RPCs;
    - grants, prosecdef, one signature each, and `get_entity_user_data.updated_at`.
  - Existing files 10, 33, 36 and 55 pass the version through `pg_temp.version_of`, a fixture-owner read. File 10 also asserts the new signature and that only one `upsert_answers` exists. File 21's output-column count is now 14.
- Types:
  - `database.ts` regenerated.
  - `RPC-NULLABILITY.md` gives row 14, `updated_at`, the disposition "no change needed"; the derived region was refreshed.
  - The `database.overrides.ts` doc names `updated_at`.
- `assert-project-scoped-queries.mjs`: `update_entity_properties` is dispositioned as scoped by identity.

**Task 2: Writer** (`aa2f15e4c`, TDD: 40 tests red before, green after)
- `EntityUserData.version` is the exact `updated_at` string from the database. The writer never parses it; no `new Date` touches a version.
- `SetAnswersOptions` and `SetPropertiesOptions` take `expectedVersion` through `WithExpectedVersion`.
- `REFUSAL_CODES.entityChanged = 'OV007'`, and `isEntityChangedRefusal`.
- `_setAnswers` sends `p_expected_version` and reads `{ answers, updated_at }`.
- `_updateEntityProperties` calls `rpc('update_entity_properties', …)` and keeps the property-to-column mapping, name normalisation, image upload and read-back parsing. It maps OV001 to `nameRefused`, OV002 to `locked` and OV007 to `changed`.
- `utils/entityImageUpload.ts` holds the upload helper and `ALLOWED_IMAGE_EXTENSIONS`. Its tests pin the path shape `<project>/<table>/<id>/<uuid>.<ext>` and the whitelist.
- The integration test (`supabaseDataWriter.integration.test.ts`) passes stored versions and asserts the chain and the stale `changed`.

**Task 3: State** (`fe12c23db`, TDD: 19 tests red before, green after)
- `#versionAtTurn` reads the version when a queued write runs, and `#recordVersion` stores the version each stored write answers. A save writes the answers, then the other properties, then the names, and each write carries the previous one's version.
- On `changed`:
  - the draft and the staged properties are kept;
  - `reloadEntityData` runs, which now also stores `version`; if the reload fails, the last good data is kept and the result is still `changed`;
  - the result is `{ type: 'changed' }`;
  - answers stored earlier in the same save stay stored.
- A `locked` property result resolves `failure`.
- `SaveAnswersResult` and `SaveUserDataResult` gain a documented `changed` arm.
- Consumers: `answerAutosave` stores only on `success`. The profile page's `else` branch and both questions pages' `!== 'success'` are failure paths. No consumer shows `changed` as saved, so no consumer edit was needed. Plan 07 gives `changed` its own state.

## Verification (commands as run)

- `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up …; yarn db:reset …; bash tests/e2e-runs/208-db-check.sh; yarn workspace @openvaa/supabase test:db …'`: up 0, reset 0, check 0. The first run failed 3 assertions on the visibility of `candidate_a2` and `org_a` (fixed below). Then `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh; yarn workspace @openvaa/supabase test:db …'`: **PASS, Files=76, Tests=3382** (3347 + 34 new + 1 in file 10).
- `yarn db:types`: exit 0. `yarn check:schema-equivalence`: **EQUAL**. `yarn db:lint:sql`: 0 errors, plus the same 3 pre-existing FK-index warnings.
- `node scripts/assert-migrations-frozen.mjs`: 15 migrations, green. `assert-rpc-return-nullability.mjs`: 0 violations. `assert-project-scoped-queries.mjs`: 0 violations. `assert-adapter-casts.mjs`: 0 violations.
- `cd apps/frontend && yarn vitest run` (whole suite): **376 files, 10179 passed, 33 skipped (the integration file), 0 failed**.
- `yarn workspace @openvaa/frontend check`: **0 errors, 0 warnings**. `TURBO_ENV_MODE=loose yarn lint:check`: exit 0, with only pre-existing warnings in files this plan does not touch.
- Integration file against the local stack, under the lock, with `CONTESTANT_WRITER_INTEGRATION_REQUIRED=1`: 29 passed and 4 failed. All 4 failures are in the invitation-code contract (`account-access check-code` / `code-sign-in` non-2xx, then `claim_invitations` permission denied). None touches the code this plan changed. They are logged in `deferred-items.md`. Every writer, version and property case passed.
- `TURBO_ENV_MODE=loose yarn lint:check` covers prettier on the touched TS. `npx prettier --check` on the touched SQL is clean. The pre-existing unformatted 64, 65 and 66 pgTAP files and `assert-project-scoped-queries.mjs` were not reformatted.
- Comment-hygiene grep over `git diff ae6af3191 -- apps packages scripts`: no output.
- Acceptance greps: `entityChanged: 'OV007'` 1; `rpc('update_entity_properties'` 1; `scopedFrom(table).update` 0; `new Date(…version|updated_at)` 0; `p_expected_version` in 503 is 24; `DROP FUNCTION public.upsert_answers` in 00015 is 1; the pg_proc `upsert_answers` count of 1 is asserted in pgTAP 10. The consumer grep for `'changed'` in `answerAutosave` and the profile page finds nothing, so neither maps `changed` to a saved state.

## E2E

This plan makes no E2E run, as decided. Its browser proof is plan 07's covering `perm-closed-project` run, and this plan's E2E test-count delta is 0. Before 07's run starts, record that `git log --oneline fe12c23db..HEAD -- <this plan's files>` lists only 07's commits.

Every contestant spec drives this write path (RESEARCH Pitfall 4). 208-06's covering run follows before 07, and it already exercises the new signature through the contestant specs.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `get_entity_user_data` returns a TABLE, not jsonb**
- The plan assumed a jsonb object and CREATE OR REPLACE. Adding an output column changes a RETURNS TABLE type, which PostgreSQL refuses to do in place. The migration therefore drops and recreates the function, with its REVOKE and GRANT. pgTAP 21's column count is 14. `RPC-NULLABILITY.md` and `database.overrides.ts` record the new column.
- Commit: `30c8beaaf`

**2. [Rule 1] Visible rows are now 42501, not P0001**
- The decided refusal order makes a readable row with the current version a 42501. Three existing assertions expected the not-found P0001 for `org_a`: pgTAP 10 (×2, candidate editor and organization editor) and 33. They now expect 42501 and their comments say why. `candidate_a2` has no nomination, so other callers cannot read it, and it keeps P0001.
- Commit: `30c8beaaf`

**3. [Rule 2] A shared refusal helper**
- `private.entity_write_refused` states the not-found / OV007 / 42501 order once for both RPCs. It is SECURITY INVOKER, executable by authenticated.

**4. [Rule 3] A server caller of `updateEntityProperties`**
- `identityProviderRegistration` and its route (`/api/contestant/identity-provider`) write an organization's names on the server. The route now reads the version through `getEntityUserData` just before it writes, and the library's dependency type is `OrganizationNamesWrite`.
- Commit: `aa2f15e4c`, with its test stub's `version` in `fe12c23db`.

**5. [Rule 3] `entityImageUpload.ts` is a guarded adapter source**
- `assert-project-scoped-queries.mjs` refuses an adapter source that is in neither list, so the new file was added to `GUARDED_SOURCES`.
- Commit: `fe12c23db`

**6. [Rule 1] Writer reply narrowing**
- A typecheck error in the writer was fixed in the Task 3 commit. `isPlainObject` narrowed the reply to `unknown` values, which `Json` does not accept. The reply is now narrowed structurally, without a cast.
- Commit: `fe12c23db`

**7. Not changed: pgTAP 19**
- File 19 has no `upsert_answers` call; its line 1600 is only a comment. OV001 through the new RPC is asserted in 68 instead.

## Known Stubs

None.

## Threat Flags

None beyond the register.
- T-208-21: guarded UPDATE plus OV007 on both RPCs, NULL version refused, pgTAP 68.
- T-208-21b: lock first, then OV007 only for a newer visible row, else 42501. Both are tested under `locked`.
- T-208-22: INVOKER, whitelist equal to the column grants' intersection, OV001 still enforced and tested.
- T-208-24: the old overload is dropped and the count is asserted.

The one widening is `update_entity_properties` as a new API function. Like `upsert_answers`, it is executable by authenticated and gated by RLS and column grants.

## Self-Check: PASSED

- The created files exist: `00015_entity_version_guard.sql`, `68-entity-version-guard.test.sql`, `entityImageUpload.ts` and `entityImageUpload.test.ts`.
- Commits `30c8beaaf`, `aa2f15e4c` and `fe12c23db` are present in `git log`.

## State bookkeeping notes

- ADMIN-04 is not marked complete; the requirement closes with the phase's last plan. `requirements.mark-complete` was not run.
