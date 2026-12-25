# Phase 285 context: Structure import and export

**Goal:** elections, constituency groups and constituencies move in and out as files. Requirements IO-01 and IO-04. Started on the coordinator's go-ahead (2026-12-24), a reversible choice.

Phase 282 built the file format, the dialogs and the all-or-nothing write, so the phase adds what its criteria still lack.

## Decisions
- **D-01 Links are kept by default.** A file's list of links is joined with the stored one. The preview names the links the file leaves out, and one checkbox removes them all.
- **D-02 The planner decides, not the database.** `admin_import_structure` still takes whole lists. The browser and the server plan with the same choice, which the commit posts as `removeLinks`.
- **D-03 The rule is a transfer's own** (`rules.linkKeys`), so Phase 286 can use it. A question's scope lists are not links and are replaced as before.
- **D-04 `#CLEAR` stays an explicit removal** of every link of a row.
