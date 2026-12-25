---
phase: 291
status: complete
requirements-completed: [LIST-01, LIST-02, LIST-03, LIST-04, LIST-05, LIST-06, LIST-07]
requirements-open: []
---
# Phase 291 summary: Official Nomination List

Started on the coordinator's go-ahead (2026-12-24), not the operator's own; it waits for the operator's review. On the branch, no pull request, nothing deployed, fictional data only.

**Delivered**
- **Official nomination list** in the Admin App: a CSV or Excel file, columns suggested from its headers, a choice of what to match by, and the rows in eight groups with one button each to confirm, correct or add all or the selected ones.
- Likely candidates for a row that is not matched for certain, any other candidate by search, or a new candidate; a counterpart for a constituency or party the list calls something else.
- Stored nominations the list does not have, apart, with an explicit removal of their confirmation.
- The bank sign-in keeps the personal identity code and the birth date in `private.identity_identifiers`; the contestant's page shows them on a recorded look-up.
- Migration 00058.

**Behaviour changes**
- A bank sign-in now stores two personal identifiers. The privacy statement says both are stored and are deleted with the account; the guides no longer say they are not stored.

**Success criteria** (local stack, real browser)
1. A sheet with every state was sorted correctly, and nothing had been written.
2. Five rows were confirmed with one action, with their party, and count as published.
3. The same sheet again: every row already confirmed, but for the one listed twice.
4. The nomination missing from the sheet stayed confirmed until it was selected.
5. Rows were matched by identity code. Of two candidates with one birth date, the row with the full name was matched and the row with the surname alone asked. The bank sign-in spec shows the two identifiers stored and absent from the account's token data; database tests show that no API role reads the table and that the audit row holds only counts.
6. The same candidates matched from a CSV by code, a CSV by birth date with other name order, case and date formats, and an Excel file with real dates.

**Limits to know**
- A deployment must deploy `identity-callback` and `contestant-admin` with the migration. A candidate who signed in before is matched by identifier only after the next sign-in.
- The privacy statement also names calculating the age on election day as a purpose, the operator's earlier wording; the code does not do that.
- A bank provider with another identifier needs its claim named in `claimConfig.ts`.
- The texts other than English are the author's and need a reader.

**Checks**
- Frontend unit tests: 18945 passed. Edge Functions: 2434 passed. Shared package: 955 passed. Infrastructure: 1150 passed. pgTAP: 120 files, 5555 tests, PASS. Build, `yarn lint:check`, `yarn db:lint:sql` and `yarn check:voter-bundle` pass.
- Browser tests: `bank-auth` 16 passed, `admin-contestants` 50, `admin-a11y-scan` 24, `contestant-identity-provider` 34 (its setup and spec run with `--no-deps`, since the project otherwise pulls in the whole suite's chain of 1051 tests). A first run with that chain was stopped by hand after 660 of 1051 tests; the wrapper also marked it void (host stall of 11 s), so it is not evidence. `contestant-identity-provider-matrix` was not run; the full suite at the milestone's end covers it.
- axe found nothing on the page in any state, on desktop and at phone width.
