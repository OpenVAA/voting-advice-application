---
phase: 210-launch-runbook
plan: 08
subsystem: operations
tags: [launch-runbook, docs, gap-closure, ops-04, review-fix]
status: complete

requires:
  - phase: 210-07
    provides: "the approved runbook at 4c6ec4f64 with its prose corrections, and 210-VERIFICATION.md's SC1 gap (WR-03, WR-04, WR-05)"
provides:
  - "the runbook's production checks 4 and 5 bound to an exported PUBLIC_PROJECT_ID (\\getenv + \\bind), the export at the head of the section"
  - "the rollback's digest read with its status read on its own line and the output kept in ~/running-image.txt"
  - "the shared sign-in budget stated as not yet measured, and listed under What this procedure does not cover"
  - "evidence/210-08-command-changes.md: CMD_HASH_APPROVAL, CMD_HASH_FIX and the command diff, for plan 210-10's re-approval"
  - "210-REVIEW-DISPOSITION.md: WR-03, WR-04, WR-05 fixed, with the ledger table"
affects: [plan-210-10, phase-210-verification, launch]

actuals:
  tokens: 4900
  tasks: 2
  commits: 3
plan_head_before: 7acee0059ac34af869e3578c0ce2ee98220d0e31
plan_head_after: 77fa0e59492ce1dda04204f30f41ad5a7eec349a
requirements-addressed: [OPS-04]
requirements-completed: []

key-files:
  created:
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-08-command-changes.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
    - .planning/workstreams/contestant-production/phases/210-launch-runbook/210-REVIEW-DISPOSITION.md

decisions:
  - "210-08-A: checks 4 and 5 run as psql here-documents with ON_ERROR_STOP, \\getenv and \\bind, the form the sitting ran on production; an unset or empty id fails with exit 3 and `invalid input syntax for type uuid`, which check 4's Expected names"
  - "210-08-B: the approved commands changed in exactly three places (the export block, checks 4 and 5, the digest read); CMD_HASH_FIX=3d0936b3… replaces CMD_HASH_APPROVAL=68f99610… and goes back to the operator in plan 210-10"

metrics:
  started: 2026-12-11T13:28:01Z
  completed: 2026-12-11T13:33:00Z
  duration: "about 5 min by the host clock from the ledger record (context reading before it not counted)"
---

# Phase 210 Plan 08: The runbook's WR-03, WR-04 and WR-05 fixes Summary

The launch runbook's production checks 4 and 5 now bind an id exported at the head of their section, the rollback reads `running-image-digest.sh`'s status on its own line with the output kept in `~/running-image.txt`, and the shared sign-in budget reads as not yet measured. The changed commands are recorded before and after, with both command hashes, for the operator's re-approval.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `7aed9a4b3` | docs(210-08): export the project id before the production checks and bind it in checks 4 and 5 |
| 2 (page) | `e6eb53c61` | docs(210-08): read the running digest's status directly, and the budget as not yet measured |
| 2 (record) | `77fa0e594` | docs(210-08): the runbook's changed commands, and WR-03 to WR-05 fixed |

Each commit carries only its own files (`git show --stat --format=`: one page, one page, the two planning files). The `.planning` commit passed the hook; no `--no-verify` was used.

## Command record

```
APPROVAL_HEAD=4c6ec4f64778858efbb685ccddd2dc4c8b4055a5
FIX_HEAD=e6eb53c61951f5a8f492f3b288488ac50b06ab9c
CMD_HASH_APPROVAL=68f99610d0782ac12d75def50a3e424b334d73661030e58827fd416b5c0a8191
CMD_HASH_FIX=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420
WHEN_LINES_CHANGED=0
REMOVED_COMMAND_LINES=5
ADDED_COMMAND_LINES=23
```

The diff of the command extract touches only the new export block, checks 4 and 5, and the digest read (`evidence/210-08-command-changes.md`). The extract recomputed on the page at HEAD hashes to `CMD_HASH_FIX`. `CMD_HASH_FIX` is also the hash at `77fa0e594` and at the SUMMARY commit, because no later commit touches the page.

## Checks

Task 1 (run before its commit, and the diff check again against the commit):

- `export_lines=2` (lines 82 and 176), `spliced=0`, `bound=2` (lines 120, 133), `stop_on_error=2`, `invalid input syntax for type uuid` once
- `diff_exit=0`, `when_lines_changed=0`
- `prettier_exit=0`, `links_exit=0`, `build_exit=0`

Task 2:

- `piped_digest=0`, `status_line=1`, `digest_file=1`, `measured_claim=0`, `not_yet=1`, `treated_shared=2`
- `page_ref_words=0`, `page_uuids=0`, `planning_refs=0`
- `fixed_rows=3`, `open_rows=13`, the frontmatter holds `disposition: fixed` 3 times
- the record holds the four `CMD_HASH_`/count lines above
- `prettier_exit=0`, `links_exit=0`, `build_exit=0`

Checks 4 and 5 were also run read-only on the local stack as committed, extracted from the page's blocks: with the id exported, exit 0 (check 4 printed the local seed's `en`, check 5 `f`); with it empty, check 4 exited 3 with `invalid input syntax for type uuid: ""`; with it unset, both exited 3 with `invalid input syntax for type uuid: ":project_id"`. The page's sentence names only the common part of the message, so it holds for both forms.

E2E: no served change. The plan changes one page of `apps/docs`, which no Playwright project serves or drives, and `.planning/` files; no file under `apps/frontend`, `apps/supabase`, `packages`, `tests` or `infra` changed, so no targeted run is owed and `210-full-5` (1018/1018 at `c9e7db150`) stands. Plan 210-10 Task 3 checks that at the end of the round.

## Deviations from Plan

None in substance. Two notes on form:

- The record file carries one line the plan did not name, `ADDED_COMMAND_LINES=23`, beside `REMOVED_COMMAND_LINES=5`, and a short section with the local read-only check of checks 4 and 5.
- The disposition body sentence reads "Of the 16 findings of `210-REVIEW.md` (0 critical, 6 warnings, 10 info), 3 are `fixed` and 13 are `open` until triaged", so the severity counts read as the totals of all sixteen rather than of the thirteen open ones. The ledger sits under the heading, then the 170 legend line, then that sentence.

## Operator decisions

None added. The re-approval of the changed commands is plan 210-10's, against `evidence/210-08-command-changes.md`.

## Notes for later plans

- Plan 210-10: show the operator the diff block and `CMD_HASH_FIX=3d0936b3b6945f6638066b6883739fc64bf10364ef600b577355190953fc7420`, and recompute the extract's hash at the head shown with the awk form in the record. Any later commit that touches a command line or a When line of the page changes that hash.
- REMOVED_COMMAND_LINES is 5 (2 from checks 4 and 5, 3 from the digest read: its comment and the two-line pipe).
- OPS-04 is not ticked here; `requirements.mark-complete` was not run.

## Known Stubs

None. The page's `<project id>`, `<repository>` and `<last good commit>` are placeholders by design (no production ref or id on a public page).

## Self-Check: PASSED

- FOUND: apps/docs/src/routes/(content)/developers-guide/deployment/contestant-app-launch/+page.md
- FOUND: .planning/workstreams/contestant-production/phases/210-launch-runbook/evidence/210-08-command-changes.md
- FOUND: .planning/workstreams/contestant-production/phases/210-launch-runbook/210-REVIEW-DISPOSITION.md
- FOUND: 7aed9a4b3, e6eb53c61, 77fa0e594 (ancestors of HEAD)
