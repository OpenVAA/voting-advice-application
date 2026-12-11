---
phase: quick-261211-txy
plan: 01
quick_id: 261211-txy
subsystem: docs (launch runbook, authentication page)
tags: [runbook, rollback, auth-rate-limit, docs]
status: complete
requires: [phase 210 verification advisories WR-07, WR-09]
provides:
  - rollback in three blocks (read, plan, apply) that test their own preconditions
  - sign-in budget stated as measured (email, staging 2026-12-09) and open (code sign-in, two-client check) on both pages
  - stubbed whole-paste check of the rollback blocks under bash and zsh
  - re-approval sheet with the new command-extract hash
affects: [operator re-approval of the launch runbook]
tech-stack:
  added: []
  patterns: [stubbed whole-paste shell check with stub-only PATH]
key-files:
  created:
    - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/rollback-blocks-check.sh
    - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-command-changes.md
    - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/deferred-items.md
    - .planning/workstreams/contestant-production/quick/261211-txy-fix-phase-210-advisories-wr-07-enforce-r/261211-txy-SUMMARY.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/authentication/+page.md
decisions:
  - "261211-txy: the rollback's block comments carry no apostrophe or semicolon, so they add nothing to the interactive-zsh comment hazard of the pinned lines"
  - "261211-txy: the interactive zsh without INTERACTIVE_COMMENTS hazard of the pinned rollback lines is deferred to the operator's re-approval (deferred-items.md)"
metrics:
  started: 2026-12-11T19:46:35Z
  completed: 2026-12-11T19:56:00Z
  duration: ~10 min
  tasks: 3
  files: 4
estimate:
  tokens: 40000
  tasks: 3
actuals:
  tokens: 10696
  tasks: 3
  commits: 4
plan_head_before: 8a13b115b4199eadd43f63410998e4186453e42e
plan_head_after: aa2141cccbad707fdf9d8fed3c20b379ab27917b
---

# Quick 261211-txy Plan 01: Phase 210 advisories WR-07 and WR-09 Summary

The launch runbook's rollback is now three blocks (read both digests, plan, apply) that refuse with a `STOP:` line when the running digest or the earlier digest is missing, proven by a stubbed whole-paste check under bash and zsh (red 5 of 7 on the old block, green 7 of 7); and the runbook and the authentication page now state the same measured half of the sign-in budget (email sign-in, staging, 2026-12-09) and open half (code sign-in, two-client check).

## Approval status

CMD_HASH_SHOWN=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
CMD_HASH_WR09=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
CMD_HASH_WR07=3b31bc93a95e1de8cf9c926313d6776cee8bee13361f2e922391d80991b101cb
REAPPROVAL=required

The rollback commands changed by WR-07 have not been re-approved; the operator must re-approve them before launch.

WR-09 changed prose only: the extract hash at `WR09_HEAD` (`ec9ccb4ee`) equals `CMD_HASH_SHOWN`, recomputed also at the re-approved head `98ff102ae`. The full sheet, with the extract diff (9 lines removed, 51 added, 0 `**When:**` lines changed, all inside § Incident: rolling back), is `261211-txy-command-changes.md`.

WR-08 stays open on the pre-launch todo (`.planning/todos/pending/2026-11-20-189-pre-launch-auth-checks-on-the-production-project.md`); this task did not touch it.

## Harness

- Red, against the page at `ec9ccb4ee` (WR09_HEAD): `cases=7 failed=5` (structure: one block; bash and zsh digest-fail and ecr-fail: the plan ran). The two `ok` cases passed on the old block, as expected.
- Green, against the page at `acacdd0d7` (WR07_HEAD): `cases=7 failed=0`, exit 0.
- Mutations checked against scratch copies of the page: an `exit 1` added to block 2 (5 fail), `status=$?` in place of `s=$?` (structure fails), `R=` replaced with a stale `sha256:` value (both digest-fail cases fail).

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | WR-09: measured and open halves of the sign-in budget | ec9ccb4ee | both docs pages |
| 2a | Stubbed whole-paste check (red) | 325f6c152 | rollback-blocks-check.sh |
| 2b | Rollback split into read, plan, apply blocks (green) | acacdd0d7 | runbook page |
| 3 | Re-approval sheet | aa2141ccc | 261211-txy-command-changes.md |

## Verification

- Task 1 tracer: `TRACER_OK` (docs build exit 0 with both edits compiled, `Total findings: 0`, Prettier clean, hash equal to `CMD_HASH_SHOWN`).
- Task 2 structure gates: 3 bash blocks in the rollback section, 6 `STOP:` lines, 0 exit/return/`set -e` lines, 0 `status=` assignments; `**When:**` count 14 at both heads and 0 changed lines in the diff.
- Task 3: `SHEET_OK` (new hash recorded and different, `CMD_HASH_WR09` equal to `CMD_HASH_SHOWN`, `REAPPROVAL=required`, no `REAPPROVAL_DATE`, final build with `STOP:` compiled, links clean, Prettier clean on both pages).
- `git log 8a13b115b..HEAD` holds exactly the four `quick-261211-txy` commits; each commit lists only its named paths; no file under `apps/frontend`, `packages`, `tests`, `apps/supabase` or `infra` changed, so no E2E project applies. None of the unrelated dirty files was staged.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Block comments that would break an interactive zsh paste**
- **Found during:** Task 2, an extra probe pasting the joined blocks into `zsh -f -i`
- **Issue:** The first draft's new comments carried apostrophes ("the read's", "block 2's") and a semicolon. In an interactive zsh without `INTERACTIVE_COMMENTS` (zsh's default) `#` is not a comment, so an apostrophe opens a quote that swallows the following lines.
- **Fix:** Reworded the new comments without apostrophes or semicolons before the page commit.
- **Files modified:** runbook page
- **Commit:** acacdd0d7

### Deferred

**Interactive zsh without INTERACTIVE_COMMENTS (pre-existing, out of scope).** The lines the plan pinned unchanged break a paste into such a shell: the trailing comments of `CLUSTER=` and `SERVICE=` turn those assignments into a command named `#`, and the apostrophe in "The earlier image's digest" opens a quote. The probe showed no plan and no apply in any mode (fails closed), but the success path does not work there and the failure modes print no `STOP:`. With `setopt interactivecomments`, and under interactive bash, all seven probe cases passed. Recorded in `deferred-items.md` and in the sheet as a decision for the operator with the re-approval. The seven-case harness tests the non-interactive `bash --norc --noprofile` and `zsh -f` the plan specified.

## Known Stubs

None. The harness's stubs are test doubles, not product stubs.

## Threat Flags

None. No new network endpoint, auth path or schema change; the docs change only the operator procedure the threat model covers (T-txy-01 to T-txy-05 mitigated as planned).

## Files created (not committed by this executor unless named in a commit above)

- `rollback-blocks-check.sh` (committed, 325f6c152)
- `261211-txy-command-changes.md` (committed, aa2141ccc)
- `deferred-items.md` (uncommitted, for the orchestrator)
- `261211-txy-SUMMARY.md` (uncommitted, for the orchestrator)

## Self-Check: PASSED

- FOUND: rollback-blocks-check.sh, 261211-txy-command-changes.md, deferred-items.md, both docs pages
- FOUND commits: ec9ccb4ee, 325f6c152, acacdd0d7, aa2141ccc (all ancestors of HEAD)
