---
phase: 281
status: complete
requirements-completed: [CORE-01, CORE-02, CORE-04, CORE-08]
requirements-open: [CORE-03]
---
# Phase 281 summary: Shared Collection Tooling

Started on the coordinator's go-ahead (2026-12-23), not on the operator's own; every change is on the branch and can be reverted.

**Delivered**
- **Row versions (281-01):** migration `00049` puts `enforce_row_version` on the seven remaining content tables; pgTAP `99c`.
- **Interchange core (281-02):** `@openvaa/app-shared` derives a format's document schema, import schema, table form, export and `bulk_import` items from its fields. The question format is described with it; format v1 files are unchanged.
- **Import and export flow (281-03):** `lib/admin/collections/import/` holds the planner, the session and the dialogs, which take a `TransferDescription`. The questions bind their own.
- **Collections (281-04):** `defineAdminCollection` and `defineCollectionTransfer` describe a collection; `CollectionPage`, `CollectionEditor` and `lib/server/admin/collectionPages.ts` make its list, editor, export and import. `SupabaseCollectionAdminWriter` reads and writes the rows. `AdminTable` and `CollectionList` sort by column, with the sort in the address.
- A made-up sample collection with a field of every editable type gets all four from its description, in unit and component tests with axe checks.

**Deviations**
- The questions' tests needed more than new import paths: small binding helpers, a `description` prop in the dialog tests, and two renamed fields (`categoryName(s)` to `referenceName(s)`, `stored` to `checked`). What they assert is unchanged.
- CORE-03 stays open: the editor has no image field, and the collection list no row selection or filters besides the search. Phase 282 adds what its collections need.
- An import's commit takes the function that writes it. The generic all-or-nothing write in the database is Phase 285's.
- The sample collection has no route, so its pages are proved in component tests, not in a browser. The first routes are Phase 282's.

**Found and fixed**
- 281-03 had dropped the category from the message when a stored category refuses an export or an import. Fixed in 281-04, with a test.

**For later phases**
- Checks across fields, such as a start before an end, go into the page's own code in 282.
- `authenticated` lacks column grants for `sort_order`, `organization_id`, `external_id` and `project_id` on the entity tables; 283 needs them.

**Changes to shared files**
- `scripts/assert-project-scoped-queries.mjs`: the new writer file is guarded.
- The downstream contract page lists `AdminTableProps.sort`.
- `routes/admin/**/questions/+page.svelte`: `postAction` moved to `lib/admin/utils/postAction.ts`.
- `EditorForm`: a `leave(href)` method.
- New message namespace `adminApp.collections` in seven languages. The translations other than English are the author's and need a reader.

**Checks**
- pgTAP 5201 passed; database lint clean; schema and migrations equal.
- `yarn build`, `yarn lint:check`'s steps and `yarn check:voter-bundle` pass. The lint steps ran one by one, the failed guards again after their fix.
- `yarn test:unit`: every suite passes (frontend 16783 passed, 51 skipped).
- Browser tests at `dd0ea59e9`: `admin-questions` 103, `admin-a11y-scan` 24, `admin-contestants` 50, `admin-nomination-review` 50, all passed. The full suite waits for the milestone's end.
