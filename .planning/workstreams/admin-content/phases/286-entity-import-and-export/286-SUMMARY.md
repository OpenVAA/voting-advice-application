---
phase: 286
status: complete
requirements-completed: [IO-02, IO-03, IO-05, IO-06, IO-07, IO-08]
requirements-open: [CORE-03]
---
# Phase 286 summary: Entity Import and Export

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted. No mail was sent.

**Delivered**
- Import and Export on the contestant, alliance and faction lists. One JSON, CSV or XLSX file makes entities, nominations, answers and invitations in one commit; the registration codes are downloaded once.
- `/admin/project-file`: a whole project's content in one JSON file, which imported into another project shows voters the same.
- Migration 00053: `admin_entity_reach`, `admin_import_entities`, `admin_import_project`, and a generated `external_id` for every entity, stored ones included.
- `exportProject` and `importProject` in `$extension-server`, which take a writer of an explicit project. A document may hold any of the collections.
- Exports list rows in a fixed order, so the same content makes the same file.

**Limits, measured on the local database (check, plan and commit)**
- 5 000 rows, 5 MB for entities, 12 MB for a project. The database stops an import at 50 s and undoes it.
- 4 900 candidates with nominations, 2 450 emails and 2 450 codes: 32 s; with 30 short answers each 49 s, which is close to the limit. A hosted database may be slower and was not measured. A larger import is split by the admin.

**Deviations**
- A project file leaves out images, app settings, translation overrides and accounts. Settings and overrides follow in 287 and 288.
- An import adds and changes nominations and never removes one.
- A server-side import of one collection is a project document that holds only it; there is no function per collection.
- The new texts other than English are the author's and need a reader.

**Checks**
- An integration test, also in CI's `dev-seed-integration` job, fills a project, searches its export for codes, identifiers and addresses, imports it into another project and compares what an anonymous voter reads: 5 passed, through `exportProject` and `importProject`.
- Frontend unit tests: 17624 passed and 6 failed in the whole run; the 6 were fixed and pass on their own, and the whole run was not repeated. pgTAP: 5382 tests, one failed, fixed and passing on its own. Typecheck, `yarn lint:check`, the build and `yarn check:voter-bundle` pass.
- A browser run with a script that is not kept: one CSV made 4 candidates, 4 nominations and 4 invitations; no mail; the same file again changed nothing; axe found nothing on six views.
- Browser tests at `d20eaa6f9`: `admin-contestants` 50, `admin-questions` 103, `admin-a11y-scan` 24 passed. The later commit moves one statement of the pages' commit into a function that both ways of importing use; the unit and integration tests cover it. The full suite and new specs wait for the milestone's end.
