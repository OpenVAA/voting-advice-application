# The v2.23 review stack

`feat/multi-tenant-foundations` (PR #960) cut into 13 stacked draft PRs by path, with the `ship-review-stack` procedure. The operator approved the split on 2026-12-23. Fixes land on the source branch, never on a slice, and the slices are re-cut from it.

- `partition.tsv`: slices 02 to 13 with their pathspecs, and the catch-all, which must come out empty.
- `cut.sh <base> <target> <out.tsv>`: builds the stack as unreferenced commits and proves the top slice identical to the target. Needs `STACK_TMP`, a scratch directory.
- Slice 01 is a pure move by rule: `apps/frontend/src/routes/admin/(protected)/` to `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/`, 55 files with unchanged blobs. The edits to those pages are in slice 07, so these paths are in both slices on purpose. Every other path is in exactly one.
- Branches: `ship/v2.23-<id>-<name>`. A slice's current tip is `git rev-parse <branch>`; it is not written here, because this directory is inside slice 13.

After PR #961 merges, #960 is rebased and its migrations renumbered, and every slice is re-cut.

## Secret scan (2026-12-23)

Scope: every line the branch adds, `.planning/` included. No matched value is written here.

| Method | Result |
|---|---|
| 19 regex rules over 153,113 added lines | No secret. Hits are the local stack's default Postgres URL (21), placeholder account ids, credentials on placeholder hosts in tests that refuse them, and test literals |
| trufflehog 3.95.2 with the repository's own detector, unverified results included, on the changed areas; `.env` templates left out | 11 findings, none a secret: URLs with credentials on placeholder hosts, two project ids beside the word "privacy", the mock OIDC key and a unit test already in the base |

## Checklist sweep

No separate disposition was written. The `openvaa-review` lenses cover slices 01 to 12; slice 13 has the secret scan alone.
