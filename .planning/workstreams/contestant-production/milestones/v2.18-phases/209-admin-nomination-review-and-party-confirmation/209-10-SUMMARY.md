---
phase: 209-admin-nomination-review-and-party-confirmation
plan: 10
subsystem: frontend
tags: [admin, svelte5, sveltekit, form-actions, dialogs, i18n, nominations, queue, image-upload]
requires:
  - phase: 209-02
    provides: admin_nomination_actions link / create / reject / confirm / merge / delete / approve-name / reject-name, and created_entity_id/type/version
  - phase: 209-06
    provides: EntityProfileFields (prop-driven, testIdPrefix, color and image props)
  - phase: 209-07
    provides: NominationActionSchema, adminWriter.uploadEntityImage
  - phase: 209-09
    provides: the ?/apply form action and hidden form, ActionResultReport, rowSubject, data.parents
provides:
  - "#lib/admin/pendingTasks/components: ResolveRequestDialog, CreatePartyDialog, RowActions"
  - "ResolveRequestDialog.type.ts: RequestGroupRow, ParentChoices, SubmitNominationAction, UploadPartyImage"
  - "pending-tasks ?/uploadPartyImage form action, answering { type: 'saved', version }"
  - "the queue's Actions column (only under mayResolve) and single-row posts through ?/apply"
  - "adminApp.pendingTasks.columns.actions / createParty / resolve / row strings in seven locales"
affects: [209-14, 209-16]
tech-stack:
  added: []
  patterns:
    - "A page-level dialog opened with an exported open(row), so it outlives the reload of the row it was opened for"
    - "The apply form's post answered as a promise: the enhance callback settles the caller's results"
    - "Create first, then upload the logo to the created id at the created version; a failed upload leaves the party"
key-files:
  created:
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte.test.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/RowActions.svelte
    - apps/frontend/src/lib/admin/pendingTasks/components/RowActions.type.ts
    - apps/frontend/src/lib/admin/pendingTasks/components/RowActions.svelte.test.ts
  modified:
    - apps/frontend/src/lib/admin/pendingTasks/components/index.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.server.test.ts
    - apps/frontend/src/routes/admin/(protected)/pending-tasks/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.pendingTasks.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "The resolve dialog is hosted by the page and opened through RowActions' onResolve, so the logo-failure message survives the queue reload"
  - "The party logo is posted with fetch + deserialize to ?/uploadPartyImage, which runs requireAdminAction first and fixes the type to organization"
  - "Confirm, Remove, Approve and Reject confirm inline beside the row; Merge asks in a modal"
requirements-completed: [ADMIN-05, ADMIN-08]
duration: ~70min
completed: 2026-12-05
---

# Phase 209 Plan 10: Single-row resolution dialogs Summary

**The pending-tasks queue's single-row decisions: a resolve dialog that links a requested group's chosen members to any party, creates the party with the profile's own fields (and uploads its logo after the create), or rejects where the election allows it; and per-row Confirm, Merge, Remove, Approve and Reject, all posted through plan 09's `?/apply` form and report.**

## Performance

- **Started:** 2026-12-05T01:05Z
- **Tasks:** 2 of 2
- **Files:** 9 created, 7 modified (plus 7 catalogues)

## Accomplishments

- `ResolveRequestDialog`: every member listed checked, labelled by contestant and constituency; Link to a party chosen from the project's parties (alliances for an organizations' request), named in the current locale; Create; Reject with an optional reason only when the group is not `parent_required`; every submit disabled with no member checked; a parent list that could not be read is said, and no link is offered.
- `CreatePartyDialog`: `EntityProfileFields type="organization"` with `nameEditable`, `requiredLocale={defaultLocale}`, `color`, `image` (parties only) and `testIdPrefix="admin-create-party-"`; the requested name prefilled under the project's default locale (from `data.page.default_locale`, never a literal). Submitting sends `create` with trimmed `name`, a non-empty `short_name` and `color: { normal }` when set. After a `done` result with `created_entity_type: 'organization'` and a held file it calls `onUploadImage(id, version, file)`. A failed upload keeps the dialog open with "The party was created, but its logo was not saved" and a link to the party's Admin App page, and offers only Close; a create that did not land uploads nothing and shows the outcome.
- `RowActions`: per kind, D-55/D-58/D-63; Remove absent for a parent-required placeholder; Merge chooses from the parties of the placeholder's type other than itself; nothing rendered without `mayResolve`.
- The page: an Actions column only under `data.mayResolve`; `apply` now answers its results as a promise (the enhance callback settles them), so a single row's action shares the hidden form, the report, the focus and the reload. The resolve dialog is the page's.
- `?/uploadPartyImage`:

  ```
  91:  uploadPartyImage: async (event) => {
  92:    const denied = await requireAdminAction(event);
  93:    if (denied) return denied;
  94:    const form = await event.request.formData();
  ```

  then a canonical uuid `id`, a non-blank `expectedVersion` and an accepted image (jpeg/png/webp/gif/avif, 1 byte to 5 MiB), else 400; `uploadEntityImage('organization', id, file, version)`; `saved` → `{ type: 'saved', version }`, `changed` → 409, `forbidden` → 403, `failure` → 500.

## Task Commits

1. **Task 1 RED:** `cefb4fa74` test(209-10): add failing tests for the resolve and create-party dialogs
2. **Task 1 GREEN:** `45aa37c87` feat(209-10): the resolve-request and create-party dialogs (with the seven catalogues and the regenerated key type for both tasks)
3. **Task 2 RED:** `265bd31ef` test(209-10): add failing tests for the row actions and the party logo upload
4. **Task 2 GREEN:** `70b431fef` feat(209-10): row actions and the party logo upload on the pending-tasks page

## Checks

- Component tests: 34 in `src/lib/admin/pendingTasks/components` (Resolve 8, Create 8, RowActions 9, plus plan 09's 9), all green.
- Page server tests: 35 (13 new for `uploadPartyImage`); page tests: 4 (1 new, 1 extended).
- Whole frontend unit suite: 398 files passed, 1 skipped; 11283 tests passed, 33 skipped (after `paraglide:compile`, `generate:translation-key-type`, `svelte-kit sync`).
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `yarn lint:check`: exit 0 (one pre-existing frontend warning in `IdentityProviderGate.svelte.test.ts`, out of scope).
- `yarn assert:comment-hygiene`: 0 violations. `yarn assert:i18n-catalog-namespaces`: 0 violations (1069 keys).
- Acceptance greps: `<EntityProfileFields` in `CreatePartyDialog.svelte` 1; `onUploadImage` 4; `'(fi|en|sv)'` 0 in both dialogs; `RowActions` in the page ≥ 1; `parent_required` in `ResolveRequestDialog.svelte` present.

## Targeted E2E

Command, on a clean `apps packages tests` tree at HEAD `70b431fef` (`worktree-status.txt` lists only `.planning/config.json`):
`flock "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up; bash tests/e2e-runs/209-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/209-10-admin-access --no-db-reset --no-watch --project admin-access'`

**Result:** wrapper exit 0, not void (no `VOID-host-suspend.txt`). 779 tests passed in 45.6 min, with 0 failed, 0 flaky, 0 skipped and 0 that did not run. Preflight: 1 success, 0 failures. Restore: ok.

**What the run covers:** as in plan 09, no existing project drives `/admin/pending-tasks` (plan 14 adds `admin-nomination-review`, the browser proof of this plan, including the logo upload). `admin-access` is the Admin App's gated project and pulls 116 of the 136 projects; the catalogue additions are served on every route.

**Comparison with `208.1-full`:** every one of the 116 projects has the same count as in `208.1-full` (delta 0); no title appears that is not in the baseline. The 147 baseline tests outside the `admin-access` closure were not run and none drives a route this plan changed. `admin-account-flows.spec.ts:161` did not recur.

| Project | 208.1-full | 209-10-admin-access | Delta |
|---|---|---|---|
| projects run (116) | 779 | 779 | 0 |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] A row-hosted resolve dialog would unmount on the reload**
- **Found during:** Task 2 design.
- **Issue:** the page reloads the queue after every `done`; a group whose members were all linked leaves the table, so a dialog in its cell would vanish before the logo upload could report a failure (D-67).
- **Fix:** the page hosts one `ResolveRequestDialog` and `RowActions` calls `onResolve(row)`. `RowActions` therefore takes `mayResolve` and `onResolve` instead of `defaultLocale`. See the operator decision.
- **Commits:** `45aa37c87`, `70b431fef`

**2. [Rule 3 - Blocking] `apply` had no answer for its caller**
- **Issue:** plan 09's `apply` sent the plan and returned nothing, but the dialogs need the action's result (the create's id and version for the logo, the outcome for a refusal).
- **Fix:** `apply` returns a promise its enhance callback settles with the results, or `undefined` when the call did not land; `BulkActionBar` still receives a void callback.
- **Commit:** `70b431fef`

**3. The logo post uses `fetch` + `deserialize`,** not a second enhanced form. It sends the same `x-sveltekit-action` request to the same action. See the operator decision.

**4. Catalogue strings for both tasks landed in Task 1's GREEN commit,** so that commit type-checks; Task 2 added no further key.

## Issues Encountered

None. Each RED run failed as expected and each GREEN run passed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-209-41:** `NominationActionSchema` bounds the fields server-side; `validate_entity_color` and `is_localized_string` in the database.
- **T-209-42:** the controls render only under `mayResolve`; `?/apply` and the RPC refuse a non-holder regardless.
- **T-209-43:** every name is bound to an input or rendered as text; `@html` appears 0 times in the three components.
- **T-209-43a:** `requireAdminAction` before the form is read (quoted above), `isCanonicalUuid`, `isAcceptedImage`, the version guard of `uploadEntityImage`, the type fixed to `organization`.

## TDD Gate Compliance

- **Task 1:** RED `cefb4fa74` precedes GREEN `45aa37c87`.
- **Task 2:** RED `265bd31ef` precedes GREEN `70b431fef`.

## Notes for Later Plans

- **Plan 14 (E2E):** test ids:
  - row controls (inside `admin-pending-tasks-row`, in the `admin-pending-tasks-cell-actions` cell): `admin-pending-tasks-row-resolve`, `-confirm`, `-merge`, `-delete`, `-approve`, `-reject-name`; the inline prompts add `-prompt`, `-confirm` and `-cancel` (so `admin-pending-tasks-row-confirm-confirm`); reasons `admin-pending-tasks-row-delete-reason`, `-reject-name-reason`; merge dialog `admin-pending-tasks-row-merge-dialog`, `-merge-parent`, `-merge-confirm`, `-merge-cancel`.
  - resolve dialog: `admin-pending-tasks-resolve` with `-member` (a label holding the checkbox), `-parent`, `-no-parents`, `-link`, `-create`, `-reason`, `-reject`, `-cancel`.
  - create dialog: `admin-create-party` with `-submit`, `-cancel`, `-close`, `-problem`, `-logo-failed`; fields `admin-create-party-profile-name` (container; the default locale's input has `lang="<locale>"`), `-profile-short-name`, `-profile-color`, `-profile-color-hex`, `-profile-image-upload`.
  - The multilingual name field shows the UI locale and the required (default) locale; the others appear after the translations toggle.
  - A single-row result lands in the same `admin-pending-tasks-result` report, with focus on its heading.
  - Record `git diff --stat cefb4fa74~1 HEAD -- <this plan's files>` before the covering run.
- **Plan 16 (docs/skills):** document `ResolveRequestDialog`, `CreatePartyDialog` (create → upload order) and `RowActions`, the `?/uploadPartyImage` contract, and the page-hosted dialog pattern. Candidate cleanup: share `isAcceptedImage` with the contestant page.

## Self-Check: PASSED

- FOUND: the nine created files under `apps/frontend/src/lib/admin/pendingTasks/components/` (`ResolveRequestDialog`, `CreatePartyDialog`, `RowActions`: `.svelte`, `.type.ts`, `.svelte.test.ts`)
- FOUND: `tests/e2e-runs/209-10-admin-access/results.json` (wrapper-exit 0, restore ok)
- FOUND commits `cefb4fa74`, `45aa37c87`, `265bd31ef`, `70b431fef`
- No tracked file was deleted between `cefb4fa74~1` and `70b431fef` (`git diff --diff-filter=D` empty).
