---
phase: 282
status: complete
requirements-completed: [STRUCT-01, STRUCT-02, STRUCT-03, STRUCT-04, STRUCT-05]
requirements-open: [CORE-03, IO-01]
---
# Phase 282 summary: Elections, Constituency Groups and Constituencies

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted.

**Delivered**
- **Database (282-01):** migration `00050` and `514-structure-rpcs.sql`. A parent cycle is refused for every writer (`OV014`). For a signed-in user, so is a removed link, group or nomination shape that stored nominations contradict (`OV015`). Four functions save a row with its links, preview a delete, delete as previewed and write an import. pgTAP `99d`.
- **Format (282-02):** `openvaa-structure` v1 in `@openvaa/app-shared` holds the three collections. A collection may add checks across fields.
- **Pages (282-03):** list, new and edit pages for each collection, with Import and Export on each list. `lib/server/admin/collectionRoutes.ts` makes a page's `load` and `actions` from its description, so a new collection's server files are a few lines each.
- **Docs (282-04):** the Admin App, data import and publishers' guides, and the component and database skills.

**Deviations**
- IO-01 is built here for these three collections, ahead of Phase 285, because the links make one file of them. Phase 285 keeps its criterion on links the file leaves out: today a given list is the row's whole list, and the preview shows the change to it but asks no separate consent.
- CORE-03 stays open: image field (283), row selection and filters besides the search. The structure's lists need none of them.
- Colours, subtypes and custom data are moved by an import only.
- A question that applies only to the deleted election or constituency blocks the delete, because an empty scope means everywhere.

**Found and fixed**
- With no elections stored, the root layout showed its error page in every app, the Admin App's login included, so no project could be set up from empty. Admin routes now open without elections and constituencies; the voter side is unchanged.
- The import preview showed lists as JSON, the questions' too. It now lists the texts with commas.

**For later phases**
- The Admin routes use `id` for the row, since `electionId` and `constituencyId` are search parameters that `buildRoute` keeps.
- `admin_import_questions` could use `private.import_versions_checked` (285).
- The previewed delete covers the electoral structure alone; 283 needs one for the entities.

**Changes to shared files**
- `routes/+layout.svelte`, `lib/server/http/bodySizeHandle.ts`, `lib/routes/route.ts`, `lib/analytics/pageviewRoutes.ts`, `lib/admin/features.ts`.
- New message namespace `adminApp.structure` in seven languages. The translations other than English are the author's and need a reader.

**Checks**
- pgTAP 5246 passed on a freshly reset database; database lint clean; schema and migrations equal.
- `yarn build`, `yarn check:voter-bundle` and `yarn test:unit` pass. The steps of `yarn lint:check` pass; the migration freeze guard failed first, on the missing manifest entry of `00050`, and it and the guards after it were run one by one after the fix.
- A browser run from an empty project, with a script that is not kept: structure created, edited and seen by a voter, a cycle and a contradicted nomination refused, a delete with its counts, and JSON, CSV and XLSX exports imported into an empty project with the same result.
- axe on 12 page states at 1280 and 390 px: no violations and no sideways scroll.
- Browser tests at `186034c44`: `admin-questions` 103 and `admin-a11y-scan` 24, all passed. The full suite and new specs wait for the milestone's end.
