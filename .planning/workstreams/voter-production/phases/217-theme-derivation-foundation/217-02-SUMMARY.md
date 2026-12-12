---
phase: 217-theme-derivation-foundation
plan: 02
subsystem: frontend
tags: [typography, tailwind, guard]
requires: []
provides:
  - "Font weights 400/700 only in markup and theme; `apps/frontend/fontUtilities.test.ts` guard"
affects: [219]
tech-stack:
  added: []
  patterns: ["source-token guard reading the allowed set from app.css @theme"]
key-files:
  created:
    - apps/frontend/fontUtilities.test.ts
  modified:
    - apps/frontend/src/lib/components/controller/WarningMessages.svelte
    - apps/frontend/src/lib/components/controller/InfoMessages.svelte
    - apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte
    - apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte
    - apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
    - apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte
key-decisions:
  - "Mapping by today's rendered weight: font-semibold on the five h3 sites (WarningMessages:31, InfoMessages:30, FeatureJobs:83,104, question-info:220) → font-bold (h1-h4 are font-bold in @layer base); on the span at question-info:198 → font-normal; font-medium everywhere (JobDetails:89 badge, 118,120,123,125,129,131,144 spans, question-info:228 span) → font-normal. Each site was read before editing; none renders at a weight other than the mapping assumes."
  - "font-mono (JobDetails:99, CopyLinkDialog:137) removed rather than given a theme family."
  - "The guard is a source-token test, not a Tailwind compile."
requirements-completed: [THEME-03]
duration: 15min
completed: 2026-12-12
---

# Phase 217 Plan 02: Font-weight scale Summary

**Every `font-*` class under `apps/frontend/src` now has a theme utility: the 15 dead weight classes are rewritten to the weight they render at, `font-mono` is dropped, and a guard test fails on any future dead class.**

## Accomplishments
- Guard red on the pre-change tree with exactly 17 offenders (9 `font-medium`, 6 `font-semibold`, 2 `font-mono`), each listed as `path:line font-<name>`; green after the swaps (3 tests: allowed-set parse, scanner self-check, the scan).
- Six markup files: class-token swaps only.

## Task Commits
1. **Task 1 + Task 2** — `ed2d8c08d` feat(217-02) (the red guard is not committed on its own, per the plan)

## Verification
- `cd apps/frontend && yarn vitest run` — 431 files passed, 1 skipped; 12233 tests passed, 33 skipped
- `yarn workspace @openvaa/frontend check` — 0 errors, 0 warnings; `lint` — 0 errors (1 pre-existing warning in `IdentityProviderGate.svelte.test.ts:605`, untouched)
- `yarn assert:comment-hygiene` — 0 violations
- `grep -rEn "font-(medium|semibold|mono)\b" apps/frontend/src --include=*.svelte --include=*.ts --include=*.css` — nothing

### Per-project baseline (`tests/e2e-runs/217-02-list.txt`)
`npx playwright test -c tests/playwright.config.ts --list --grep-invert @probe`: **Total 1027 tests in 157 files**, 138 projects. Compared project by project with `tests/e2e-runs/s936-on-stack-1/results.json` (1027 expected): 0 differences.

| project | s936-on-stack-1 | this branch |
|---|---|---|
| admin-access | 17 | 17 |
| a11y-smoke | 24 | 24 |
| contestant-a11y-scan | 45 | 45 |
| contestant-entry-scan | 45 | 45 |
| voter-dark-mode | 1 | 1 |
| voter-prefs-tracking | 26 | 26 |

### E2E
- `tests/e2e-runs/217-02-admin-access` — **interrupted, not evidence**: exit 143 after 10 minutes (182/872), killed by the executing agent's own background-command time limit, not by a test. Its restore was cut off after `db stop`; `openvaa-stack-up` was rerun.
- `tests/e2e-runs/217-02-admin-access-2` — run as `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/217-02-admin-access-2 --no-db-reset --no-watch --project admin-access'` at `d502d73ca` (clean `apps packages tests`; app-shared dist rebuilt first): **exit 0, no void marker, 872 passed of 872 (closure of 118 projects), 0 failed, 0 flaky, 0 skipped, 44.3 min**. `admin-access` 17 = baseline 17 (delta 0).

## Deviations from Plan
None in the code.

## Issues Encountered
The first targeted run was interrupted by a tool time limit (see E2E); rerun green under a new run-dir.

## Self-Check: PASSED
