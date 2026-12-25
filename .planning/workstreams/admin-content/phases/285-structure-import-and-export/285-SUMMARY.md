---
phase: 285
status: complete
requirements-completed: [IO-01, IO-04]
requirements-open: [CORE-03]
---
# Phase 285 summary: Structure Import and Export

Started on the coordinator's go-ahead (2026-12-24), not on the operator's own; every change is on the branch and can be reverted.

**Delivered**
- A structure file that leaves out stored links no longer removes them. The preview names them, opens the unchanged rows when that is where they are, and offers **Also remove the links the file leaves out**. The choice plans the import again, and the server's commit plans with the same choice.
- The rule belongs to a transfer (`rules.linkKeys`), so entity import (286) can use it. Question scopes are replaced as before.
- `structureTransfer.svelte.test.ts` goes from a file to the server's commit in JSON, CSV and XLSX.
- The Admin App, data import and publishers' guides and `admin-kit.md`.

**Deviations**
- One choice covers every left-out link of the file; it is not made link by link.
- Links are named by external id, as the change table names them.
- `admin_import_questions` keeps its own version check; moving it to `private.import_versions_checked` would only tidy it.
- The database is unchanged: Phase 282's function already writes everything or nothing.
- The new texts other than English are the author's and need a reader.

**Checks**
- Admin App, server and translation unit tests 6648 passed; the ten new tests passed again after the last edit, to the test itself. Typecheck, ESLint and Prettier on the changed files, the build and `yarn check:voter-bundle` pass.
- A browser run with a script that is not kept, on the demo data: the structure exported in each format and imported into an emptied project came back the same; two left-out links were kept, then removed by choice; a file with one bad row (JSON and CSV; XLSX in the unit test) named the row and wrote nothing. axe on the preview, both ways: no violations.
- Browser tests at `cb1062cc5`: `admin-questions` 103 passed; `admin-a11y-scan` 24 passed. The full suite and new specs wait for the milestone's end.
