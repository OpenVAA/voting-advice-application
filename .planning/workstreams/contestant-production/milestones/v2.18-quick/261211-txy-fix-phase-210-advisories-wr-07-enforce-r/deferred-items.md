# Deferred items, quick task 261211-txy

## Rollback blocks in an interactive zsh without INTERACTIVE_COMMENTS (pre-existing, out of scope)

zsh's default leaves `INTERACTIVE_COMMENTS` off, so in a plain interactive zsh (the macOS default shell, unless the user's configuration sets the option) `#` does not start a comment. A probe with the harness's stubs, pasting the joined rollback blocks into `zsh -f -i`:

- The `CLUSTER=` and `SERVICE=` lines, carried unchanged from the approved block with their trailing comments, run as a command named `#` with the assignment as its environment, so `CLUSTER` and `SERVICE` stay unset in the shell.
- The comment "The earlier image's digest, by its tag, the full commit id", also carried unchanged, opens a single quote at its apostrophe that swallows the following lines.
- Result: no plan and no apply ran in any of the three modes (fails closed), but the success path does not work and the failure modes end without a `STOP:` line.

With `setopt interactivecomments`, and under interactive bash, the same probe passed all seven cases. The comments this task added were written without apostrophes or semicolons so that they do not add to it.

The plan pinned those lines unchanged, and the defect predates this task, so it is not fixed here. Options for the operator with the re-approval: drop or move the in-block comments (the trailing comments and the apostrophe), or add a first step `setopt interactivecomments` for zsh users. The other sections of the runbook carry in-block comments too and were not probed.
