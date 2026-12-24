# v2.20 review stack

The branch `feat/voter-production-readiness`, cut by path into 14 stacked draft PRs. `slices.tsv` is the partition: id, branch, subject, pathspecs. Base: `akita-ship-wip`.

- Fixes go to `feat/voter-production-readiness` first. Then re-cut, bottom-up, with `.claude/skills/ship-review-stack/sources/build-slice.sh`, one call per row.
- The in-between states are not expected to build. Only the top slice is a real state, and its tree must equal the source branch's: `verify-identity.sh`.
- Slice 14 contains this directory, so any later commit under `.planning/` makes the top slice differ from the branch until the next re-cut. The cut's commit ids are in the PR bodies and `git rev-parse <slice-branch>`, not here.
