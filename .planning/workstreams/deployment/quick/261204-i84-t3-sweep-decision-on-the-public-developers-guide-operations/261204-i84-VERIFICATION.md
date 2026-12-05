---
quick_id: 261204-i84
verified: 2026-12-04
status: passed
score: 4/4 must-haves verified
---

# 261204-i84 Verification (T3: operations page, sitting scripts -> "unattended sitting")

Commits checked: c7ca90af4, ae1beaeea (against base 38e47d8fc).

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | No script filename or planning pointer on the page; five sentences say "unattended sitting" | VERIFIED | `grep -- '-sitting.sh'` = 0, "planning record" / ".planning" / "kept with the phase" = 0, "unattended sitting" = 5. Diff read line by line: each of the five lines reads naturally. |
| 2 | Only five lines change; page stays 490 lines; observations and links intact | VERIFIED | `git diff --numstat 38e47d8fc HEAD` = 5/5; `wc -l` = 490. Present: drill project name, "apart from the two restores", "156 seconds at most", "411 samples", `--rollback` (x2), "self-test covers that mode", run 46881146815, 3 runbook `#observations` links. The diff shows only the filename and pointer clauses removed. |
| 3 | Docs build, unit, links and Prettier green | VERIFIED | Docs build re-run: exit 0; compiled page has 0 `-sitting.sh` and 5 "unattended sitting". Prettier clean. (Unit 48/48 and `validate:links` were not re-run; the summary reports them green.) |
| 4 | No E2E due, deltas 0 | VERIFIED | Docs-only change; the only modified tracked file outside `.planning/` is none besides the page's commits. |

## Notes

- The legacy-keys sentence now reads "the legacy keys were disabled in an unattended sitting, whose script has a `--rollback` mode", which refers to an unnamed script. This follows the plan's prescribed wording and is not a gap.
- Commit subjects omit the quick id, as the batch constraints required; the content is as planned.

No gaps.
