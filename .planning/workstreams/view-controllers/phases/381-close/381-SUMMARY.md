# Phase 381: Close

**Closed 2027-01-02.** Requirements CLOSE-01 to CLOSE-03. The audit is `v2.30-MILESTONE-AUDIT.md`, with one gap: CCON-07 waits for PR 1052.

## Found by the full suite, and fixed

- Opening the results counted as two page views, because the results' address was corrected after the move. A link and a button now lead to the corrected address at once (26f7c141d).
- The list of cookies the privacy tests allow lacked the selection's cookie (26f7c141d).
- A navigation that a newer one replaced was reported as a client error (d204f0d33).

## Added at the close

- Browser tests of the shared-link notice, which phase 374 left for here: nothing chosen, and another constituency chosen, in `perm-not-located-2e2cg`.

## Evidence

- Full browser suite: run 1 was stopped, run 2 had 3 failures, run 3 had 1, run 4 on d204f0d33 passed 1,513 of 1,513.
- Visual project on d204f0d33: 8 of 8, no baseline changed.
- `perm-not-located-2e2cg` with the two new tests: 7 of 7.
- On the merge with PR 1048, before the two fixes: 24,650 unit tests, pgTAP 151 files with 6,707 tests, `db:lint:sql` 0 errors, no drift in the types. After the fixes the unit tests of the changed parts ran again and passed.
- `yarn lint:check`, which holds the typechecks and the repository assertions, passes on the final code.
