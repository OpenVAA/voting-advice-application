---
phase: 283
status: complete
requirements-completed: [ENT-01, ENT-02, ENT-03, ENT-04, ENT-05]
requirements-open: [CORE-03]
---
# Phase 283 summary: Organizations, Candidates, Alliances and Factions

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted.

**Delivered**
- **Database (283-01):** migration `00051` and `515-admin-entity-rpcs.sql`. Three functions save an entity with its answers, preview a delete and delete as previewed, each with its audit rows. New audit action `entity.delete`. pgTAP `99e`.
- **Format and writers (283-02):** `openvaa-entities` v1 in `@openvaa/app-shared`. The admin writer uploads images with a save, lists an alliance's members and reads whether voters see an entity.
- **Pages (283-03):** Alliances and Factions with list, new and edit pages; Add and Edit all details for candidates and parties. The described editor gained colour, image, answers to information questions and a note on what voters see. The confirmation dialog of the contestant page shows the same note.
- **Docs (283-04):** the Admin App guide, the app-shared README, and the component and database skills.

**Deviations**
- The image and the answers are added after the entity is created: its editor opens again for them.
- Factions and alliances have no answers in the database, so their editors show none.
- An alliance's members are read from the nominations and changed there (284).
- `custom_data` is moved by an import only (286).
- An entity under whose nomination others are listed is not deleted; their nominations are moved or removed first.
- CORE-03 stays open: row selection and filters besides the search.
- Every previewed delete, the structure's included, now goes through one writer method; `getStructureDeletion` and `deleteStructureRow` are gone.

**Changes to shared files**
- `Input` passes `name` to its image control. `routes` constants, `pageviewRoutes.ts`, `features.ts`, `bodySizeHandle.ts` (an entity editor's save takes images).
- New message namespace `adminApp.entities` in seven languages. The translations other than English are the author's and need a reader.

**Checks**
- pgTAP 5288 passed on a freshly reset database; database lint clean; schema and migrations equal.
- `yarn lint:check`, the frontend build and `yarn check:voter-bundle` pass. `yarn test:unit`: every package passed; one failure in the menu's test, which now lists the two new pages, was fixed and that file run again.
- A browser run with a script that is not kept: one entity of each type created, given an image, a colour and answers, confirmed, found in its list and deleted. No file of the deleted candidate and party was left, and every step was in the audit log.
- axe on the list, new and edit pages of each type, a contestant page and the delete dialog, at 1280 px: no violations. The two edit pages opened at 390 px had no sideways scroll.
- Browser tests at `9ca3fdc59`: `admin-contestants` 50, `admin-a11y-scan` 24 and `admin-nomination-review` 50, all passed. The full suite and new specs wait for the milestone's end.
