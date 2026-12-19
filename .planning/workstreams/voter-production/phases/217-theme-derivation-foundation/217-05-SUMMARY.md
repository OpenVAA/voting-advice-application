---
phase: 217-theme-derivation-foundation
plan: 05
subsystem: frontend, tests
tags: [refactor, color]
requires:
  - phase: 217-01
    provides: the colour maths in app-shared
provides:
  - "One copy of the WCAG maths, in @openvaa/app-shared, used by deriveTheme, the frontend and the E2E helpers"
affects: [217-06]
key-files:
  deleted:
    - apps/frontend/src/lib/utils/color/{rgb,rgbToHex,parseColorString,luminance,adjustContrast}.ts
  modified:
    - apps/frontend/src/lib/utils/color/{toHexColor,ensureColors,ensureColors.test}.ts
    - apps/frontend/src/lib/utils/color/PreviewColorContrast.svelte
    - tests/tests/utils/nonTextContrast.ts
key-decisions:
  - "toHexColor, parseColors, ensureColors, PreviewColorContrast and staticTheme stay in the frontend and import from @openvaa/app-shared."
requirements-completed: []
duration: 15min
completed: 2026-12-12
---

# Phase 217 Plan 05: One copy of the colour maths Summary

**The frontend and the E2E non-text-contrast helper now import the colour maths from `@openvaa/app-shared`; the five frontend copies are deleted.**

## Pre-deletion check
`diff apps/frontend/src/lib/utils/color/<f> packages/app-shared/src/utils/color/<f>` printed nothing for `rgb.ts`, `rgbToHex.ts`, `luminance.ts`, `adjustContrast.ts`; for `parseColorString.ts` only line 1 differs (`import { log } from '@openvaa/app-shared';` vs `'../../logging/logger'`).

## Task Commits
1. **Task 1** — `5f9c79b9c` refactor(217-05). **This is plan 05's last code commit** (plan 06 diffs the served tree against it).

## Verification
- `ls apps/frontend/src/lib/utils/color/`: `PreviewColorContrast.svelte ensureColors.test.ts ensureColors.ts parseColors.ts staticTheme.ts toHexColor.test.ts toHexColor.ts`
- `grep -rn "apps/frontend/src/lib/utils/color" tests` — nothing; the only remaining mention anywhere is a GitHub link to `ensureColors.ts` (which still exists) in the docs.
- app-shared build; frontend unit 12244 passed (33 skipped); `yarn test:unit:tests` 24 files / 536 passed; `yarn typecheck:tests` exit 0; `check` 0 errors 0 warnings; lint 0 errors (1 pre-existing warning); `assert:comment-hygiene` 0; `assert:declared-imports` 0.

### E2E (at `5f9c79b9c`, clean tree, under the lock)
| run-dir | exit | void | closure passed / total | project (baseline) |
|---|---|---|---|---|
| tests/e2e-runs/217-05-contestant-entry-scan | 0 | no | 47 / 47 | 45 (45) |
| tests/e2e-runs/217-05-contestant-a11y-scan | 0 | no | 55 / 55 | 45 (45) |

`voter-prefs-tracking` (also imports the helper) is proven by plan 06's full run.

## Deviations from Plan
None.

## Self-Check: PASSED
