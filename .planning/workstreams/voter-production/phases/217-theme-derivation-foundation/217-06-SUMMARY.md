---
phase: 217-theme-derivation-foundation
plan: 06
subsystem: docs, tests
tags: [visual-regression, docs, e2e]
requires:
  - phase: 217-05
    provides: the phase's last code commit 5f9c79b9c
provides:
  - "217-PALETTE.md: before/after palette and contrast table"
  - "Four visual baselines regenerated in the pinned container"
  - "Docs on the input shape and the contrast guarantee"
  - "The phase's full E2E run"
key-files:
  created:
    - .planning/workstreams/voter-production/phases/217-theme-derivation-foundation/217-PALETTE.md
  modified:
    - apps/docs/src/routes/(content)/developers-guide/frontend/styling/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md
    - instance/README.md
    - packages/app-shared/src/settings/README.md
    - .claude/skills/openvaa-review/references/lenses/design.md
    - tests/tests/specs/visual/__screenshots__/visual-regression.spec.ts/{contestant-preview-desktop,contestant-preview-mobile,voter-results-desktop,voter-results-mobile}.png
requirements-completed: []
duration: 75min
completed: 2026-12-12
---

# Phase 217 Plan 06: Palette record, re-baseline, docs and the full run Summary

**The default palette's drift is tabled (five values, all pairs passing), the screenshot baselines are regenerated in the pinned container and checked green, the docs describe the input shape, and the full suite is green on the phase's tree: 1027 of 1027.**

## Task Commits
1. **Task 1 (palette table + docs)** — `dde1ae4c5` docs(217-06)
2. **Task 2 (baselines)** — `667e85d1d` test(217-06): exactly the four PNGs

## Palette drift shipped (from 217-PALETTE.md)
| scheme | variable | before | after |
|---|---|---|---|
| light | --color-base-200 | #e8f5f6 | #e8f6f7 |
| light | --color-base-300 | #d1ebee | #d1ebed |
| dark | --color-base-200 | #101212 | #0f1111 |
| dark | --color-base-300 | #1f2324 | #1a1e1f |
| dark | --line-color (as applied) | #d9d9d9 | #272727 |

All 84 pair ratios pass after derivation (lowest: light secondary on base-300, 4.60:1, unchanged; dark warning/error on base-300 4.56 → 4.84).

## Served-tree check
`git diff --stat 5f9c79b9c HEAD -- apps/frontend/src apps/frontend/vite.instanceTheme.ts packages/app-shared/src tests/tests` (before the baseline commit): only `packages/app-shared/src/settings/README.md | 3 ++-` — a README the plan's own Task 1 edits, which no build bundles or serves. No served file changed after plan 05. (After the baseline commit the diff adds only the four PNGs under `tests/tests`, which the visual project alone reads and which the full run does not include.)

## Visual re-baseline (in the pinned container)
Run under the lock as one script: `openvaa-stack-up`; `yarn build`; `PUBLIC_PROJECT_ID=00000000-0000-0000-0000-0000000000e2 yarn workspace @openvaa/frontend dev --host 0.0.0.0` in the background (its process group stopped by its own PID afterwards); `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/217-06-visual-rebaseline --update-snapshots-all`; then `tests/scripts/visual-container.sh --run-dir tests/e2e-runs/217-06-visual-check`. The pinned image `mcr.microsoft.com/playwright@sha256:eff16c30…a4a27` was already present locally (no pull). At `dde1ae4c5`.
- `217-06-visual-rebaseline`: exit 0, 8 passed (4 visual + setup)
- `217-06-visual-check`: exit 0, 8 passed

What changed in the PNGs (pixel diff against `HEAD~` versions): every changed pixel differs by at most 1 in one channel, and the changes are exactly the light base surfaces: `#d1ebee → #d1ebed` (base-300) and `#e8f5f6 → #e8f6f7` (base-200) plus their anti-aliased edges. contestant-preview-desktop 828 255 px, contestant-preview-mobile 122 148 px, voter-results-desktop 2 508 371 px, voter-results-mobile 239 543 px. Nothing else changed. (The baselines are light-scheme only, so the dark divider change has no baseline.)

## Full E2E run
`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-full --no-db-reset --no-watch'` at `667e85d1d` (clean `apps packages tests`): **exit 0, no `VOID-host-suspend.txt`, 1027 passed of 1027, 0 failed, 0 flaky, 0 skipped, no did-not-run, 52.0 min, 3 workers**. Judged against `s936-on-stack-1` (1027) + summed deltas 0 = 1027: met. Per-project counts compared for all 138 projects: 0 differences (e.g. admin-access 17, a11y-smoke 24, contestant-a11y-scan 45, contestant-entry-scan 45, voter-dark-mode 1, voter-prefs-tracking 26 — the last is the helper importer plan 05 left to this run).

## Verification
- Docs build (`yarn workspace @openvaa/docs build`) exit 0; acceptance greps: "in both places|made in both" 0; `overrides` in instance/README.md 3; `tint` in the static-settings page 1.

## Deviations from Plan
- `packages/app-shared/src/settings/README.md` (a plan 06 file) sits under `packages/app-shared/src`, so the served-tree diff is not literally empty; it is a README only.

## Self-Check: PASSED
