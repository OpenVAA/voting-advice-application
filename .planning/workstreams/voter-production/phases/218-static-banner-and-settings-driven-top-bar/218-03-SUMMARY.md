---
phase: 218-static-banner-and-settings-driven-top-bar
plan: 03
subsystem: docs, tests
tags: [docs, visual-regression, e2e]
requires:
  - phase: 218-02
    provides: the phase's last code commit aeee14f43
provides:
  - "Generated component docs for PosterImage and the top-bar actions"
  - "The two folded todos closed with resolutions"
  - "A green visual check in the pinned container (no re-baseline needed)"
  - "The phase's full E2E run: 1027 of 1027"
requirements-completed: [BAR-01, BAR-02]
completed: 2026-12-13
---

# Phase 218 Plan 03: Docs, todos, visual check and the full run Summary

**The generated component docs include the new components and the docs build passes. Both folded todos are closed. The visual project is green without a re-baseline, and the full suite is green on the phase's tree: 1027 of 1027, with per-project counts identical to 217-full.**

## Task Commits
1. **Task 1 (docs and todos)**: `222746dc9` docs(218-03) with fixup `d35b60efa` (the resolution text the first commit missed); `a91b62b99` docs(218-03), the generated pages (`yarn workspace @openvaa/docs generate:docs`; `yarn docs:components` alone writes only to the scripts' temp directory). `yarn workspace @openvaa/docs build`: exit 0.
2. **Task 2 (visual)**: no commit. `yarn build`; `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0` (its process group stopped afterwards); `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/218-03-visual-check` at `a91b62b99`: exit 0, 8 passed (4 visual), 0 unexpected, 0 flaky. **The baselines did not differ, so none was regenerated.** D-08 expected a re-baseline, but the four baselines (voter results and contestant preview, desktop and mobile) cover neither the front page nor the admin login, and the header on them already had the default `base-300` look. Before and after are identical.
3. **Task 3 (full suite)**: `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/218-full --no-db-reset --no-watch` at `a91b62b99` on a clean tree: **exit 0, no `VOID-host-suspend.txt`, 1027 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, 52.6 min.** Judged against 217-full (1027) plus summed deltas (plan 01: 0, plan 02: 0) = 1027: met. Per-project counts for all 138 projects: 0 differences. One title pin changed in plan 01 (`contestant-entry-phone`, the Admin App login's illustration check).
