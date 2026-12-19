# 243-02 phase full E2E run — 243-full

## Expected total (written before the run)

- Baseline: the last full run on record, `/home/user/voting-advice-application/tests/e2e-runs/242-full`
  (STATE.md), head `32d4a3a23`, an ancestor of this HEAD (`git merge-base --is-ancestor` exit 0).
  `counts`: total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0.
- No later closing full run supersedes it: `*-full*` directories exist only under
  `/home/user/voting-advice-application/tests/e2e-runs/` (`242-full`, `240-full`); none under
  `/home/user/wt-241/tests/e2e-runs/` or `/home/user/wt-244/tests/e2e-runs/`.
- Deltas of plans committed since `32d4a3a23` and contained in HEAD: 243-01 0, 243-02 0; Phase 241
  plans 241-01…241-04 0 (no spec change; 241-01's pin check records `delta: +0`); Phase 244 plan
  244-01 0 (package code only). Measured: `git diff --stat 32d4a3a23..HEAD -- tests/` prints nothing, so
  no spec, fixture or Playwright config changed between the baseline and this HEAD.
- **Expected: passed 1028, skipped 0, failed 0, flaky 0, didNotRun 0; every project and title equal
  to `242-full`.**

## The run

Command, from `/home/user/wt-243`, backgrounded, one lock hold (acquired 2026-12-13T10:08:45Z):

```
flock -o /tmp/claude-0/openvaa-stack.lock bash -c 'yarn db:reset \
  && .planning/workstreams/admin-content/phases/243-question-integrity-guards/scripts/applied-gate.sh 243-full has 00028 \
  && (docker ps --format "{{.Names}}" | command grep -qx supabase_edge_runtime_openvaa-local || (yarn db:stop && yarn db:start)) \
  && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/243-full --no-db-reset --no-watch'
node tests/scripts/e2e-evidence.mjs tests/e2e-runs/243-full
```

- Run directory: `/home/user/wt-243/tests/e2e-runs/243-full`
- HEAD tested (`tests/e2e-runs/243-full/head`): `ee1234fa1a34d4c07b0573a9dca8aa78cca9a8fb` (243-02 Tasks 1
  and 2 committed; the working tree differed only by this evidence file and the gate's appended line)
- Gate line of the hold (`evidence/243-applied-versions.txt`), the migration versions the run tested:
  `2026-12-13T10:09:02Z ee1234fa1 243-full has:00028 applied=00001,…,00028 files=00001,…,00028 verdict=ok`
  (28 versions, `00028` once, no `00029` on this branch yet)
- Wrapper exit (`wrapper-exit`): **0**; no `VOID-host-suspend.txt`; preflight failures 0, successes 1;
  restore ok (edge runtime running, four functions answer OPTIONS 200)
- Playwright: `1028 passed (48.4m)`, 3 workers (`E2E_SLOW_HOST=1`)

## Totals

`summary.json` `counts`: total 1028, passed **1028**, failed 0, flaky 0, skipped 0, didNotRun 0.

Expected 1028 passed, 0 skipped (above): **met.**

## Per-project reconciliation against 242-full

`byProject` of both runs compared with `durationMs` removed: 138 projects in each, the same names,
**0 projects differ** in total, passed, failed, flaky, skipped or didNotRun. Every project's delta is 0.

Titles (project | file | suite path > title, from each run's `results.json`): 1028 in each, **0 removed,
0 added**. No title change.

## Verdict

Green, complete, not void: `243-full` (1028/1028 at `ee1234fa1`) is the new last full run on record.
