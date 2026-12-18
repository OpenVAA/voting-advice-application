---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 10
subsystem: testing
tags: [e2e, full-run, playwright, a11y, admin-kit]
requires:
  - phase: 241-admin-kit-and-existing-pages-migrated
    provides: plans 241-01..09 (admin kit, migrated pages, admin-a11y-scan project, markup guard, bundle measurement)
provides:
  - "Phase 241's full E2E run: 241-full (241-full-r2), 1042/1042 at 405d88855, the new last full run on record"
  - "Per-project reconciliation of 139 projects against 244-full and 243-full"
  - "Admin App page inventory mapped to passing scans; U-13 disposition"
affects: [242, 245, admin-content close]
tech-stack:
  added: []
  patterns: [expected total committed before the full run, judged per project with project-pins.mjs]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-10-full-run.md
  modified:
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-applied-versions.txt
key-decisions:
  - "Baseline 244-full (1028/1028 at bc2547025), the newest complete green full run; equal to 243-full in all 138 projects"
  - "The first run, 241-full, was cut off by a container restart (exit 143, no results.json, no void marker). It is not evidence and was made again in full as 241-full-r2 on the unchanged tree"
  - "Last full run on record: 241-full (1042/1042) at 405d88855, run dir tests/e2e-runs/241-full-r2"
requirements-completed: [KIT-02, KIT-03, KIT-04, KIT-06]
duration: ~2h50m (two 53-min runs, a stack recovery)
completed: 2026-12-13
---

# Phase 241 Plan 10: Phase full-suite E2E run Summary

**Phase 241's closing full run, `241-full-r2`, passed 1042 of 1042 tests at `405d88855`. That equals the committed expected total (`244-full`'s 1028 plus 241-09's `admin-a11y-scan` +14). All 139 projects reconcile, and every Admin App page has passing light and dark scans.**

## Performance

- **Started:** 2026-12-13T16:15Z
- **Completed:** 2026-12-13T19:10Z
- **Tasks:** 2/2
- **Files modified:** 2 (evidence only; no source change)

## Accomplishments

- Static gates on the pulled tree (`8602d60b6`), all exit 0: `yarn lint:check` (with the markup guard), `yarn workspace @openvaa/frontend check` (3926 files, 0 errors, 0 warnings), `yarn test:unit` (frontend: 440 files passed and 1 skipped; 12349 tests passed and 33 skipped; every other workspace green), `yarn typecheck:tests`, `yarn assert:admin-kit-markup`, `yarn assert:a11y-scan-wiring`. The frontend unit suite was also run on its own (`yarn workspace @openvaa/frontend test:unit`): exit 0, with the same counts.
- The expected total, **1042** (139 projects), was committed and pushed (`405d88855`, 16:37:50Z) before either run started (`241-full` at 16:38Z, `241-full-r2` at 18:06Z). Baseline: `244-full` (`/home/user/wt-244/tests/e2e-runs/244-full`, 1028/1028 at `bc2547025`). The only change outside `.planning/` since then is 241-09's.
- `241-full-r2` (`/home/user/wt-241/tests/e2e-runs/241-full-r2`, HEAD `405d88855df754bad619b2bd66b4c0dbbdbd4a03`): wrapper exit 0, 1042 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, 53.4 min. It is not void. The applied versions were 00001..00029 with `verdict=OK`, and the stack restore was ok.
- `project-pins.mjs` over all 139 projects exits 0 against both `244-full` and `243-full`. The only delta is `admin-a11y-scan +14`. ADDED is exactly the 14 `axe accessibility scan — admin-<name>` / `(dark)` titles, and REMOVED is empty. All 139 rows of the per-project table match.
- Page inventory: all 11 `apps/frontend/src/routes/admin/**/+page.svelte` files, plus the set-password gate, map to passing scans in light and dark. `admin-a11y-scan` covers the seven protected pages, and `admin-account-flows` covers the four entry pages and the gate.
- U-13 is recorded with the 241-09 numbers. `bits-ui` is in 0 client files, and there are 0 kit markers in the voter closure. The voter closure is +4,585 raw / +1,082 gzip against the pre-phase build (the catalogue accounts for +4,344 of it), and `app.css` is −718 raw. The operator may still ask for the pre-emptive ban. U-18, U-19 and U-08's own-persona wiring are listed as operator-overrulable.

## Task Commits

1. **Task 1: Sync, static gates, and the expected total written down before the run** - `405d88855` (docs)
2. **Task 2: The full run, judged project by project; page inventory and U-13 disposition** - `60b2f3f55` (docs)

## Files Created/Modified

- `evidence/241-10-full-run.md`: the baseline, delta table, expected per-project counts, both runs, the reconciliation table, title pins, page inventory, U-13 and the verdict.
- `evidence/241-applied-versions.txt`: the hold's applied-version lines for `241-full` and `241-full-r2` (both `verdict=OK`).

## Decisions Made

See the `key-decisions` field in the frontmatter. Summed phase delta: **+14** (`admin-a11y-scan`).

## Deviations from Plan

### Environment issues (no repository change)

**1. `241-full` interrupted by a container restart**
- **Found during:** Task 2
- **Issue:** The session's container restarted while the run was at 1028/1042 (perm dataset teardowns). The wrapper got SIGTERM: `exit` was 143, there was no `results.json` and no `summary.json`, and no void marker was written. No test had failed or retried before the kill.
- **Handling:** The run is not evidence, because it is neither void nor red: it was killed partway. The suite was run again in full as `241-full-r2` on the unchanged tree (HEAD `405d88855` both times), and that run was judged.

**2. [Rule 3 - Blocking] Stale Docker raw-table rule blocked the stack after the restart**
- **Found during:** Task 2 (bringing the stack back up under the lock)
- **Issue:** `openvaa-stack-up` failed twice on `supabase_rest`'s health check. PostgREST (172.18.0.9) timed out reaching the db, while every other container reached it. A raw PREROUTING rule from a bridge that no longer existed (`-d 172.18.0.9/32 ! -i br-c897b01b77d0 -j DROP`) dropped all traffic to that address.
- **Fix:** I deleted that single rule. The third stack-up succeeded, and every remaining raw rule names the current bridge.
- **Files modified:** none (host firewall state only).

---

**Total deviations:** 2 environment issues, 0 source changes.
**Impact on plan:** None on the verdict. The judged run is a complete, green run of the unchanged tree.

## Issues Encountered

None beyond the two environment issues above.

## Next Phase Readiness

- Last full run on record: **241-full (1042/1042) at `405d88855`**, run dir `/home/user/wt-241/tests/e2e-runs/241-full-r2`. It is the baseline for the next plan's deltas.
- STATE.md, ROADMAP.md and REQUIREMENTS.md were not modified by this plan (the orchestrator owns them).

## Self-Check: PASSED

- FOUND: evidence/241-10-full-run.md
- FOUND: tests/e2e-runs/241-full-r2/summary.json (wrapperExit 0, 1042/1042)
- FOUND: commit 405d88855, commit 60b2f3f55
