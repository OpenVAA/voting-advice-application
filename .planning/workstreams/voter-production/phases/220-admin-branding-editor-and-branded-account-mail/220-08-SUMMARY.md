---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 08
subsystem: frontend (admin branding route, server side)
tags: [branding, admin, form-actions, authorization, uploads, optimistic-concurrency, d-11]
status: complete
requires:
  - 220-01 (`evaluateTheme`)
  - 220-03 (`StoredPosterSchema`, localized poster alt)
  - 220-06 (`themeInputFromFields`, `themeFormValues`, `BRANDING_GROUPS`, `issuesOutsideGroup`, `checkImageUpload`, `describeFontUpload`, `brandingObjectPath`, `referencedBrandingPaths`)
  - 220-07 (`getBranding`, `saveBranding`, `uploadBrandingObject`, `removeBrandingObjects`)
provides:
  - "`ROUTE.AdminAppBranding` (`/admin/(protected)/branding`) and its pageview entry"
  - "`#lib/admin/branding/brandingAction.type.ts`: `BrandingNotice`, `BrandingActionSuccess`, `BrandingFileRefusal`, `BrandingActionFailure` (browser-safe)"
  - "`#lib/server/branding/requireBrandingEditor.ts`: `requireAdminAction`, then `callerMayOnProject('project.edit_app_settings')`; 401/403 `{ type: 'forbidden' }`"
  - "`#lib/server/branding/brandingActions.ts`: `loadBranding`, `saveColours`, `saveFont`, `saveImage`, `removeImage`, `reset` over an injected `BrandingWriter`; `BrandingActionResult`, `BrandingPageData`"
  - "`routes/admin/(protected)/branding/+page.server.ts`: `load` and the five actions, each gated before the form read"
affects: [220-09, 220-10, 220-11]
tech-stack:
  added: []
  patterns:
    - "Route actions as a thin gate + form read over a logic module that takes `{ writer, projectId, form }` and answers `{ ok, status, data }`, mapped to `fail(status, data)` in the route"
    - "Fresh object paths are chosen before upload and the whole row is validated with them, so one validation covers the pre-upload check and the write"
key-files:
  created:
    - apps/frontend/src/lib/admin/branding/brandingAction.type.ts
    - apps/frontend/src/lib/server/branding/requireBrandingEditor.ts
    - apps/frontend/src/lib/server/branding/requireBrandingEditor.test.ts
    - apps/frontend/src/lib/server/branding/brandingActions.ts
    - apps/frontend/src/lib/server/branding/brandingActions.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/branding/page.server.test.ts
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/api/adminWriter.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.ts
    - apps/frontend/src/lib/server/branding/brandingUpload.test.ts
decisions:
  - "220-08: the branding gate is `requireAdminAction` (shared decision untouched) followed by `callerMayOnProject('project.edit_app_settings')`; a throw while asking fails closed to 403. Its refusal body is `{ type: 'forbidden' }` (401 for no session, 403 otherwise)"
  - "220-08: every action reads the row afresh and answers 409 when its version differs from the posted `expectedVersion` (empty = null) before any file check or upload; the writer's conditional update is the second line"
  - "220-08: the fresh `<uuid>.<ext>` paths are chosen before upload and the next row validated with them (instead of placeholder paths validated twice); uploads run only after that validation passes, and an upload failure removes the earlier uploads of the same save and answers 500"
  - "220-08: an issue outside the saved group answers `invalidStored` (D-11) before any in-group issue; a `font.stylesheetUrl` issue answers `file`/`stylesheetUrl`; other in-group issues answer `invalid` with the validator's paths"
  - "220-08: `referencedBrandingPaths` reads an unvalidated row (string paths where a valid row holds them), so the objects of an invalid stored member are still found when it is replaced or reset"
  - "220-08: `toPublicAssetUrl` is re-exported from the `#lib/api/adminWriter.ts` selector, because ESLint bans importing `#lib/api/adapters/**` outside the adapter boundary"
  - "220-08: saveImage keeps a stored image's other fields (width, height, focal point, a logo's string alt) only while its light path is kept; a poster's alt is always the posted one, by supported locale, blanks dropped"
metrics:
  duration: about 15 min
  completed: 2026-12-15
  tasks: 2 of 2
  files: 12
---

# Phase 220 Plan 08: Branding route server side Summary

The `/admin/branding` route now has its load and its five form actions. The page itself is plan 10. Every action starts with `requireBrandingEditor`, before the request body is read. The gate runs the shared `requireAdminAction` decision, then asks `project.edit_app_settings`, the permission the `app_settings` policies ask for. With no session it answers 401, without the permission 403, both as `{ type: 'forbidden' }`.

After the gate, the action logic in `brandingActions.ts` does the following:
- It reads the stored row afresh and refuses a form loaded on another version with 409.
- It merges one group into the row, as is, and validates the whole result with `validateStoredCustomization`.
- It writes the result on the loaded version through the writer's conditional update.

`saveColours` refuses a palette that fails contrast with 400 and the failures from `evaluateTheme`, the function the grid uses. A field that is not a colour is refused with 400 and the field's name. An invalid member outside the group being saved refuses the save with `invalidStored`, naming every such member, and nothing is written (D-11). Saving the group that holds the invalid member replaces it.

`saveFont` and `saveImage` check every posted file before anything is uploaded: type and size by bytes, SVG safety, WOFF2 faces and metrics. They also choose fresh branding paths and validate the whole next row with those paths. When an upload fails or the write does not land, the new uploads are removed. After a write lands, the objects the previous row referenced and the new one does not are removed (D-06). `reset` removes a group's members and their objects (D-04). `removeImage` on a light image removes the dark variant too.

The load answers `mayEdit` false and reads nothing for a caller without the permission. For a holder it answers:
- the version and the colour form's values
- a font summary
- the image URLs and the raw poster alt objects
- whether each group is customized
- every issue of the stored row

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | Route, gate, contract, load, saveColours and reset | dcb208993 (red), a6d89ff54 (green) | `route.ts`, `pageviewRoutes.ts`, `brandingAction.type.ts`, `requireBrandingEditor{,.test}.ts`, `brandingActions{,.test}.ts`, `+page.server.ts`, `page.server.test.ts`, `adminWriter.ts`, `brandingUpload{,.test}.ts` |
| 2 | saveFont, saveImage and removeImage | 2eda2f1e5 (red), 499682721 (green) | `brandingActions{,.test}.ts`, `+page.server.ts`, `page.server.test.ts` |

## Verification

- **RED.** Task 1's test commit failed with 3 test files failing on the missing modules. Task 2's test commit ran 31 failing tests (`saveFont`/`saveImage`/`removeImage` are not functions, and the three route actions are absent); the Task 1 tests stayed green.
- **Tests:** requireBrandingEditor 5, brandingActions 47, route 17, brandingUpload 25 (+1: an unvalidated row). On each refusal path the tests assert that the upload fake was never called: fontFile, fontWeights, the 400+700 `invalid`, fileType, svgUnsafe, a dark image with no light one, a 409 before upload, and `invalidStored`. The gate is pinned to run before the form read for all five actions, and the admin writer is not built on refusal.
- **Acceptance greps:**
  - `await requireBrandingEditor(event)`: 2 after Task 1, 5 after Task 2. The `^\s+(saveColours|saveFont|saveImage|removeImage|reset):` count is 5.
  - `git diff --stat apps/frontend/src/lib/server/admin/` is empty.
  - `validateStoredCustomization` appears 5 times in `brandingActions.ts`, and `luminance|calcContrast` 0 times.
- **Gates:** all green.
  - `yarn build`, `yarn lint:check`, `yarn format:check`: 0.
  - Frontend `check`: 0 errors, 0 warnings. Frontend `lint`: 0.
  - `yarn assert:no-session-in-loads`, `yarn assert:project-scoped-queries`, `yarn assert:adapter-casts`, `yarn assert:comment-hygiene`: 0 violations.
  - `yarn test:unit`: 27/27 tasks. The frontend has 450 files passed and 1 skipped, and 12810 tests passed and 33 skipped. That is +74 against 220-07: 70 new tests here, plus the route-parametrised cases the new route adds.

## E2E

E2E deltas: none. No run was made, as the plan specifies. No test project reaches `/admin/branding`; its browser proof is plan 11. The shared admin decision is untouched. The other served-module edits are additive and inert: a new `ROUTE` key, its pageview entry, and a re-export added to `#lib/api/adminWriter.ts`. The count stays 1059 tests over 141 projects, as in `tests/e2e-runs/219-full-2`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] No URL helper reachable outside the adapter**
- **Found during:** Task 1
- **Issue:** `parseStoredImage`/`parseStoredPoster`/`toPublicAssetUrl` live under `#lib/api/adapters/**`, and the ESLint boundary forbids importing that tree from server or route code.
- **Fix:** `toPublicAssetUrl` is re-exported from the `#lib/api/adminWriter.ts` selector, which the boundary allowlists. The load builds `url`/`urlDark` with it. The poster alt is answered raw, so `parseStoredPoster` is not needed.
- **Commit:** a6d89ff54

**2. [Rule 1 - Bug] Replaced objects of an invalid stored member would be orphaned**
- **Found during:** Task 1
- **Issue:** `referencedBrandingPaths` was typed for a validated customization. The previous row is unvalidated, and an out-of-shape font (`faces` not an array) would throw.
- **Fix:** It now reads either a validated or an as-read row. It collects the string paths where a valid row holds them and ignores everything else. Its existing tests pass unchanged, and one new test covers an out-of-shape row.
- **Files modified:** `apps/frontend/src/lib/server/branding/brandingUpload.ts`, `brandingUpload.test.ts`
- **Commit:** a6d89ff54

**3. [Refinement] Real paths instead of placeholder paths for the pre-upload validation**
- The plan validates with placeholder paths, uploads, and then validates again with the real paths. Here the fresh paths come from `brandingObjectPath` before the upload and are validated once. The order is unchanged: every refusal comes before any upload, the write follows the uploads, and deletion follows the write.

**4. [Rule 2 - Missing critical] Upload failure cleanup and unknown inputs**
- If an upload fails partway, the uploads already made in that save are removed and the action answers 500.
- An unknown `group`, `slot`, `variant` or `fontSource` answers 400 `invalid` before anything is written.

## Threat Flags

None beyond the plan's register.
- T-220-02 and T-220-04c are mitigated: the gate runs before the form read in all five actions, and the writer's `forbidden` answers 403.
- T-220-10 is mitigated: the whole value is validated, and D-11 is enforced.
- T-220-07 is mitigated: the early version check and the conditional write.
- T-220-11 is mitigated: uploads happen after every check, new uploads are removed when the write does not land, and removal is limited to the previous row's branding paths that the next row drops.
- T-220-22 is mitigated: `stylesheetUrl` is refused through the validator.
- T-220-SV stays accepted.

## Known Stubs

None. The route has no `+page.svelte` yet (plan 10).

## Self-Check: PASSED

- All 7 created files and 5 modified files are present.
- Commits dcb208993, a6d89ff54, 2eda2f1e5 and 499682721 are on `feat/voter-production-readiness`.
