---
phase: 217-theme-derivation-foundation
plan: 01
subsystem: app-shared
tags: [color, wcag, oklch, contrast]
requires: []
provides:
  - "`@openvaa/app-shared` exports `RGB`, `rgbToHex`, `parseColorString`, `LUM_F`, `luminance`, `setLuminance`, `adjustContrast`, `calcContrast`"
  - "`hexToOklch`, `oklchToHex`, `Oklch` (Ottosson matrices, 24-step chroma gamut clamp)"
affects: [217-03, 217-05]
tech-stack:
  added: []
  patterns: ["pure colour maths in packages/app-shared/src/utils/color"]
key-files:
  created:
    - packages/app-shared/src/utils/color/{rgb,rgbToHex,parseColorString,luminance,adjustContrast,oklch,index}.ts
    - packages/app-shared/src/utils/color/contrast.test.ts
    - packages/app-shared/src/utils/color/oklch.test.ts
  modified:
    - packages/app-shared/src/index.ts
key-decisions:
  - "Moved verbatim: rgb.ts, rgbToHex.ts, parseColorString.ts, luminance.ts, adjustContrast.ts; the only change is parseColorString's log import (`../../logging/logger`). The frontend originals are deleted in plan 05, so plans 02-04 carry two copies inside the phase only."
  - "OKLCH uses Björn Ottosson's published sRGB ⇄ OKLab matrices; gamut handling is a binary search on chroma (24 steps) at fixed L and H until every linear channel is in [0, 1] (1e-6 tolerance)."
  - "Claude's discretion: the colour utilities move into app-shared in this phase; no runtime dependency added (culori not installed)."
requirements-completed: []
duration: 6min
completed: 2026-12-12
---

# Phase 217 Plan 01: Colour maths in app-shared Summary

**`@openvaa/app-shared` now carries the WCAG 2.x contrast maths and a hex ⇄ OKLCH converter with a chroma gamut clamp, the base `deriveTheme` builds on.**

## Accomplishments
- Five WCAG modules copied into `packages/app-shared/src/utils/color/`; `diff` against the frontend copies prints nothing for `rgb.ts`, `rgbToHex.ts`, `luminance.ts`, `adjustContrast.ts`, and only the `log` import line for `parseColorString.ts`.
- `oklch.ts`: `hexToOklch` (hex only: a regex rejects `rgb()` before parsing), `oklchToHex` (lowercase `#rrggbb`, gamut-clamped).
- Tests: `contrast.test.ts` (reference ratios 21, 8.33, 4.60, 4.56; luminance bounds; parse forms; `adjustContrast` lifts `#888888` to ≥ 4.5 on white and returns a passing colour unchanged) and `oklch.test.ts` (reference values for `#2546a8`, `#d1ebee`, white, black; exact round trip of all 18 palette literals; ≤ 1 step per channel for 200 seeded random colours; out-of-gamut `{0.7, 0.4, 30}` clamps with hue within 2° and L within 0.01). 48 tests, red first then green.

## Task Commits
1. **Task 1 + Task 2** (one commit, as both are a single new module directory) — `19e0a634d` feat(217-01)

## Verification
- `yarn workspace @openvaa/app-shared vitest run src/utils/color` — 2 files, 48 passed
- app-shared `typecheck`, `lint` — exit 0; `yarn build --filter=@openvaa/app-shared` — exit 0; `yarn assert:comment-hygiene` — 0 violations
- `grep -rn "hexToOklch\|oklchToHex" apps tests` — nothing: no served change; browser proof is plan 06's full run.
- `grep -c culori packages/app-shared/package.json` — 0

## Deviations from Plan
- Both tasks landed in one commit rather than one per task (the second task only adds a module and its export to the same new directory). No behavioural deviation.

## Issues Encountered
None.

## Self-Check: PASSED
