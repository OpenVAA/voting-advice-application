---
phase: 287
status: complete
requirements-completed: [SET-01, SET-02, SET-03, SET-04, SET-05]
requirements-open: [CORE-03]
---
# Phase 287 summary: App and Project Settings

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted. No pull request, nothing deployed.

**Delivered**
- `/admin/settings`: twelve groups with what the project has changed and what contradicts, and a form for each group. Defaults are shown beside changed values and can be returned to.
- Migration 00054: `admin_save_app_settings` and `admin_save_project_settings`, which write only what changed, keep unknown members and refuse a value changed in between.
- Maintenance leaves the Admin App open, so it can be ended there.
- A test that every route parameter links are built from is registered.

**Deviations**
- The order of tabs and result sections is not editable.
- The header's style is edited as text fields.
- A stored key the app does not know inside a group such as `access` can make the app reject that group; the page does not point it out.
- The texts other than English are the author's and need a reader.

**Checks**
- Frontend unit tests: 18125 passed and 4 failed in the whole run; the 4 were lists that lacked the new pages, were fixed and pass on their own, and the whole run was not repeated. pgTAP: 116 files, 5406 tests, PASS. Typecheck, `yarn lint:check`, the build and `yarn check:voter-bundle` pass.
- A browser run with a script that is not kept covers every group, a warning, two admins at once, a refused value, a notice, maintenance, opening and languages; axe found nothing. Its first version did not check the content of the list of groups, which failed to render; that is fixed and checked.
- Browser tests: `perm-access-disable` with the projects it depends on 592 passed, `admin-a11y-scan` 24 passed. Neither opens the settings pages; the full suite and new specs wait for the milestone's end.
