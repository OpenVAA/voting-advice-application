# 241-full-r3: Phase 241 closing full run (includes 241-11)

- Run: `tests/e2e-runs/241-full-r3` (worktree `/home/user/wt-241`, gitignored), made through `scripts/e2e-hold.sh` by the orchestrator at HEAD `989130835` (241-11's last commit; code identical to 241-11's last code commit `33067efff`).
- Gate: `2026-12-13T20:04:54Z HEAD=989130835 run=241-full-r3`, applied 00001–00029, in `241-applied-versions.txt`.
- Result: wrapper exit 0, no VOID marker, identity-provider prepare/restore ok. total 1042, passed 1042, failed 0, flaky 0, skipped 0, didNotRun 0. 54.3 min.
- Expected: 1042 = `241-full-r2` (1042) + 241-11's summed delta 0 (241-11 targeted runs: admin-access +0, admin-a11y-scan +0).
- Against `241-full-r2` (`tests/e2e-runs/241-full-r2`): 139 projects in both, every project's total/passed/failed/flaky/skipped/didNotRun equal; 1042 titles in both, 0 added, 0 removed.
- Why a third full run: CLAUDE.md has the phase's final plan, or its verification, make the closing full run; `241-full-r2` predates 241-11's change, so this run is the phase's closing full run.
