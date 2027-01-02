# Phase 369: merge the base, checks, full suite, pull request

Closed 2027-01-02.

- Merged `akita-ship-wip` at 4ba4951f2 (c3ea8ff76): 11 commits, no migrations, one conflict in `tests/tests/utils/e2eRunPosture.test.ts`, resolved with the base's version.
- `admin-a11y-scan` scans `/admin/try` (42 tests).
- Build, svelte-check, `yarn lint:check`, full unit run (27 of 27 tasks) pass on the merged tree.
- Full browser suite, run `p369-full`: 967 passed, 1 failed (`perm-voter-tools.spec.ts:506`, a tab's text ended in a space after its count; from 95bd7c1eb), fixed in 48c425bed with a unit assertion. Run `p369-full-2` on 48c425bed: 1,501 passed, exit 0.
- One draft pull request against `akita-ship-wip` for v2.28 and v2.28.1 together.

## Migration numbers, settled 2027-01-02

The operator ruled that the base's numbers win and that the other hosted database's list is repaired. The base then took 00113-00121 (#1048), so this branch's migrations are 00122-00130, with the review's database fixes in 00130. A database that applied this branch's earlier numbering needs its list renumbered before its next push; the script for it is written and was tried on a copy, which ended equal to a fresh database apart from one column's position.

## The review and its fixes

The branch was reviewed as the stack #1053 to #1061: 294 findings. All were fixed as recommended, with the operator's own choices for six, and the fixed tree was reviewed again (15 small findings, fixed). The source branch keeps one `fix:` commit per wave; the slices are re-cut from it, one commit each.
