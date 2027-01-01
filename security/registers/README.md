# Registers

One row per requirement, one verdict per row. The requirement texts are the standards' own (ASVS and AISVS are CC BY-SA 4.0, © OWASP Foundation), copied at the versions `../STANDARDS.md` names.

| Column      | Meaning                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verdict`   | `pass`, `fail`, `partial`, `not applicable` or `deployment` (only a deployment's operator can meet it). Empty: not yet judged.                                   |
| `evidence`  | A file and line, a test, a configuration value, or a command and its output. Required for every verdict but `not applicable`, which gives its reason in `notes`. |
| `finding`   | The finding's number in `../FINDINGS.md`, for `fail` and `partial`.                                                                                              |
| `judged_at` | The commit the verdict was judged at.                                                                                                                            |

## The commits in `judged_at`

- `6be8b3771` is the tree the audit read. A row judged there describes the code before the fixes; `../FINDINGS.md` holds the present state of its finding.
- `11f3ddf80` is the end of the first fixes, built on 2026-12-27.
- `f8c7ef46a` is the tree the rows of the later fixes were re-judged at on 2026-12-29.
- `e92228db0` is the commit of `akita-ship-wip` the work was moved onto.

The first three are on the audit's working branch and are not in `main`'s history; the last is. A verdict judged at one of the first three is re-judged against a commit of `main` at the first review after the merge (`../POLICY.md` § 9.4).
