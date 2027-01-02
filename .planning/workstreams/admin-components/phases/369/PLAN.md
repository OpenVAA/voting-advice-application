# Phase 369: merge the base, checks, full suite, pull request

Closed 2027-01-02.

- Merged `akita-ship-wip` at 4ba4951f2 (c3ea8ff76): 11 commits, no migrations, one conflict in `tests/tests/utils/e2eRunPosture.test.ts`, resolved with the base's version.
- `admin-a11y-scan` scans `/admin/try` (42 tests).
- Build, svelte-check, `yarn lint:check`, full unit run (27 of 27 tasks) pass on the merged tree.
- Full browser suite, run `p369-full`: 967 passed, 1 failed (`perm-voter-tools.spec.ts:506`, a tab's text ended in a space after its count; from 95bd7c1eb), fixed in 48c425bed with a unit assertion. Run `p369-full-2` on 48c425bed: 1,501 passed, exit 0.
- One draft pull request against `akita-ship-wip` for v2.28 and v2.28.1 together.

## Open: migration numbers

This branch keeps its 00001-00107 as applied on one hosted database, so against the base it renames 00086-00112 and changes eight of them. Another hosted database has the base's 00001-00093. Before the merge one numbering has to win and the other database's migration history has to be repaired. Asked the operator.
