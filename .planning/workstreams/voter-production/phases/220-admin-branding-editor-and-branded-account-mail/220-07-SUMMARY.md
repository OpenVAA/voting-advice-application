---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 07
subsystem: frontend (admin writer)
tags: [branding, admin, app_settings, storage, optimistic-concurrency, rls]
status: complete
requires:
  - 220-06 (`brandingObjectPath` builds the paths the upload method accepts)
provides:
  - "`SupabaseAdminWriter.getBranding()`: the raw `customization` with the row's `updated_at` as version (null with no row)"
  - "`SupabaseAdminWriter.saveBranding(customization, expectedVersion)`: conditional update / insert answering `saved | changed | forbidden | failure`"
  - "`SupabaseAdminWriter.uploadBrandingObject({ path, bytes, contentType })` and `removeBrandingObjects(paths)`, confined to `<project>/project/branding/`"
  - "`BrandingReadOutcome`, `BrandingSaveOutcome` re-exported from `#lib/api/adminWriter.ts`"
affects: [220-08]
tech-stack:
  added: []
  patterns:
    - "Silent RLS UPDATE denial (0 rows) told apart from a lost update by asking `user_can` for the write's permission"
    - "The admin writer test mock's `insert`/`update` answer chainable write builders (`insertChain`, `updateChain`) settling with `<table>_insert` / `<table>_update`"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts
    - apps/frontend/src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts
    - apps/frontend/src/lib/api/adminWriter.ts
decisions:
  - "220-07: a branding object path is accepted only as a single file name directly under `<projectId>/project/branding/` (non-empty, no `/`), so `..` and nested paths are refused by upload (throw) and ignored by removal; the prefix is spelled inline rather than imported from `#lib/server/branding`, which client-reachable adapter code must not import"
  - "220-07: a save reply whose row carries no string `updated_at` answers `failure` (logged as `reply`), not `saved`"
  - "220-07: a duplicate insert (23505) answers `changed` without a log record; a refused insert (42501) and any other error are logged by call and code"
metrics:
  duration: about 15 min
  completed: 2026-12-15
  tasks: 2 of 2
  files: 3
---

# Phase 220 Plan 07: Admin writer branding read, conditional save and object storage Summary

The admin writer, built per request on the caller's verified session, can now serve the branding page. `getBranding()` reads the project's `app_settings` row through `scopedFrom` and returns the `customization` unvalidated (D-11), with the row's `updated_at` as its version, or `version: null` when the project has no row. A column that is not an object is answered as `{}`. `saveBranding()` updates the row only while `updated_at` still equals the expected version and selects `updated_at` back. When no row matches, it asks `user_can` for `project.edit_app_settings`, because RLS refuses an UPDATE silently: true answers `changed` and false answers `forbidden`. With no version it inserts the row: 23505 answers `changed` and 42501 answers `forbidden`. `uploadBrandingObject` stores bytes in `public-assets` with `upsert: false`, the given content type and `STORED_IMAGE_CACHE_CONTROL`, and throws before any call for a path outside this project's branding prefix. `removeBrandingObjects` removes only this project's branding files, in one best-effort call, and logs a failure as `{ step: 'remove-branding' }` only. No route calls these methods yet.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | getBranding and saveBranding | 7e79877d0 (red), 36fcf947e (green) | `supabaseAdminWriter{,.test}.ts`, `adminWriter.ts` |
| 2 | uploadBrandingObject and removeBrandingObjects | fd644238a (red), 7dd61dd3e (green) | `supabaseAdminWriter{,.test}.ts` |

## Verification

- RED: task 1's commit ran with 12 failing tests (`getBranding`/`saveBranding is not a function`) and 52 passing, so the reworked mock left every existing test green. Task 2's commit ran with 6 failing and 64 passing.
- Writer tests: 70 green (+18: 12 branding row, 6 branding objects).
- The tests pin these behaviours. The update carries `eq('project_id', <project>)` and `eq('updated_at', <version>)` and selects `updated_at`. The insert carries the project column. The failure log is `{ call, code }` and never contains the customization. Out-of-prefix paths are refused: another project's branding path, a content-table path, the bare prefix, `../` traversal and a nested path.
- Acceptance greps: 2 `async saveBranding|async getBranding`, 0 `from('app_settings')`, 1 `upsert: false`.
- Gates: `yarn assert:project-scoped-queries` 0 violations. `yarn assert:adapter-casts` 0 violations. Frontend `check` 0 errors, 0 warnings. `yarn build` 0. `yarn lint:check` 0. `yarn format:check` 0. `yarn assert:comment-hygiene` 0 violations. `yarn test:unit` 27/27 tasks; the frontend has 447 files passed and 1 skipped, and 12736 tests passed and 33 skipped (+18 against 220-06).

## E2E

E2E deltas: none (no served change). The new methods have no caller, and the only other change is to the unit-test mock. No run was made, as the plan specifies. The count stays 1059 tests over 141 projects, as in `tests/e2e-runs/219-full-2`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing critical] Stricter branding path predicate**
- **Found during:** Task 2
- **Issue:** A prefix check alone would accept `<p>/project/branding/../candidates/x/y.jpg` (T-220-11 over-deletion) and the bare prefix.
- **Fix:** A path must be one non-empty file name with no `/` directly under `<projectId>/project/branding/`. Tests cover traversal, nesting and the bare prefix.
- **Commit:** 7dd61dd3e

**2. [Rule 2 - Missing critical] Reply shape checked before `saved`**
- **Found during:** Task 1
- **Issue:** The plan did not say what to answer for a returned row without a version.
- **Fix:** A row with no string `updated_at` answers `failure`, logged as `reply`. A test covers it.
- **Commit:** 36fcf947e

**3. [Rule 3 - Blocking] Test mock write builders**
- The existing mock's `insert` resolved a promise directly and had no `update`. Both now return chainable write builders (`eq`/`select`/`single`, thenable). Existing `insert` tests still pass unchanged.

## Threat Flags

None beyond the plan's register. T-220-07, T-220-04b, T-220-11 and T-220-21 are mitigated as planned.

## Known Stubs

None.

## Self-Check: PASSED

- The 3 modified files are present.
- Commits 7e79877d0, 36fcf947e, fd644238a and 7dd61dd3e are on `feat/voter-production-readiness`.
