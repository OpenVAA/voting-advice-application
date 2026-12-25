---
phase: 288
status: complete
requirements-completed: [TRANS-01, TRANS-02, TRANS-03, TRANS-04]
requirements-open: [CORE-03]
---
# Phase 288 summary: Translation Overrides

Approved by the operator (decision card, 2026-12-24). On the branch, no pull request, nothing deployed.

**Delivered**
- `/admin/texts`: every text of the apps and the account mails, searched by what it says or by key, and a page that rewords one in each project language.
- One set of rules refuses a rewording that drops a parameter, breaks a plural form, uses new HTML tags or does not fit a mail. A stored one that breaks a rule is flagged.
- A translator's sheet (XLSX, CSV, JSON) with one column per language, exported and imported with a preview.
- Stored texts whose key the apps no longer have are listed and can be removed.
- Migration 00055: `admin_save_text_overrides`.

**Behaviour changes outside the new pages**
- An override counts only in its own language. A text reworded in one language used to replace the other languages' texts too.
- The Estonian privacy text lost stray backslashes before a closing quotation mark.
- A view transition that the next one skips no longer leaves an unhandled rejection.

**Deviations**
- The catalogue is in no client file. The new pages' own labels are in the message chunk that all apps share, as every Admin App page's are, so the voter's download grows by those.
- An empty cell in a sheet changes nothing; `#CLEAR` returns to the shipped text.
- The texts other than English are the author's and need a reader.

**Checks**
- Frontend unit tests: 18329 passed in the whole run; after later wording and comment changes the affected folders were run again, 8293 passed. pgTAP: 117 files, 5424 tests, PASS. Edge Function, dev-seed and shared package tests, `yarn lint:check`, `yarn db:lint:sql`, the build and `yarn check:voter-bundle` pass.
- Every shipped text in every language passes the page's own rules (a unit test).
- A browser run with a script that is not kept covers a rewording in two languages seen in the Voter App, the refusals, a stored broken text, two admins at once, removal, and the sheet; axe found nothing. A sheet that changes 2215 texts is checked in 3 s and saved in about 1 s on the local stack.
- Browser tests: `admin-a11y-scan` 24 passed. It does not open the new pages; the full suite and new specs wait for the milestone's end.

**To mind**
- `claude/project-thread-h0zeo4` (the SaaS work) also has a migration 00049; whoever lands second renumbers. It depends on the Admin App opening on a project with no elections.
