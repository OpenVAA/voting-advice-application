---
phase: 217-theme-derivation-foundation
plan: 03
subsystem: app-shared
tags: [theme, daisyui, wcag, oklch, zod]
requires:
  - phase: 217-01
    provides: calcContrast, luminance, parseColorString, hexToOklch, oklchToHex
provides:
  - "`deriveTheme(input): ResolvedTheme`, `ThemeContrastError` (`failures`)"
  - "`THEME_CONTRAST_PAIRS`, `checkThemeContrast(palette, scheme, overridden?, pairs?)`, `formatContrastFailure`, `TEXT_CONTRAST_MINIMUM`, `NON_TEXT_CONTRAST_MINIMUM`"
  - "`THEME_VARIABLES`, `themeDeclarations(palette)`"
  - "`HexColorSchema`, `ThemeColorInputSchema`, `ThemeInputSchema`"
  - "`THEME_INPUT_KEYS`, `PALETTE_KEYS`, `DERIVED_KEYS` and the types `ThemeInputKey`, `PaletteKey`, `DerivedKey`, `ThemeColorInput`, `ThemeInput`, `ResolvedPalette`, `ResolvedTheme`, `ThemeScheme`"
affects: [217-04, 219, 220]
tech-stack:
  added: []
  patterns: ["derive, then check; never clamp given colours", "one palette-key → CSS-variable map"]
key-files:
  created:
    - packages/app-shared/src/settings/theme/{themeKeys,themeInput.schema,themeVariables,contrastPairs,deriveTheme,index}.ts
    - packages/app-shared/src/settings/theme/{themeInput.schema,themeVariables,contrastPairs,deriveTheme}.test.ts
    - packages/app-shared/src/settings/schemaParity.type.ts
  modified:
    - packages/app-shared/src/index.ts
key-decisions:
  - "Constants: BASE_200_RATIO 1.11, BASE_300_RATIO 1.25, LINE_RATIO 1.4, chroma factors 0.015 / 0.03 (C = min(C(tint), factor·L)), 40 bisection steps; a base is light when its WCAG luminance ≥ 0.18, and its ladder then darkens. Module constants with TSDoc, not exported."
  - "Content colour: #000000 or #ffffff, whichever contrasts more; no lightness walk."
  - "The pair table extends D-06's list with success/info/error rows, progress-label-color (text on base-100) and progress-color (non-text on base-100): 36 text pairs + 6 non-text pairs."
  - "HexColorSchema now lives (exported) in themeInput.schema.ts; staticSettings.schema.ts still has its private copy until plan 04 imports it."
  - "Error contract as planned: ThemeContrastError with readonly failures; message `deriveTheme: the <scheme> scheme fails '<fg>' on '<bg>': <r>:1, below <min>:1` + ` (override '<key>')` + ` and N more`."
  - "Alias contents follow the alias: an override of success/info/error has its *-content chosen against the overridden value unless that content is overridden too."
  - "Derived dark (light-only input): a failing derived dark palette is not constructible while the lightness walk can end at black or white (each reaches ≥ 4.58:1 on any base), so the `dark (derived)` label is asserted by wrapping `checkThemeContrast` in a pass-through `vi.fn` (vi.mock of ./contrastPairs) and by `checkThemeContrast(palette, 'dark (derived)')` on a hand-made failing palette."
requirements-completed: []
duration: 25min
completed: 2026-12-12
---

# Phase 217 Plan 03: deriveTheme Summary

**One pure `deriveTheme` in `@openvaa/app-shared` turns six brand colours per scheme into the checked 23-key light and dark palette; `THEME_VARIABLES` is the one key → CSS variable map.**

## Derived default palette (both schemes, all 23 keys)

Inputs: light `#2546a8 #666666 #0a716b #333333 #ffffff #a82525`, tint `#d1ebee`; dark `#6887e3 #8c8c8c #11a8a0 #cccccc #000000 #e16060`, tint `#1f2324`. Drifted keys marked **(drift)**; ratios are against base-100.

| key | light | dark |
|-----|-------|------|
| primary | #2546a8 | #6887e3 |
| primary-content | #ffffff | #000000 |
| secondary | #666666 | #8c8c8c |
| secondary-content | #ffffff | #000000 |
| accent | #0a716b | #11a8a0 |
| accent-content | #ffffff | #000000 |
| neutral | #333333 | #cccccc |
| neutral-content | #ffffff | #000000 |
| base-100 | #ffffff | #000000 |
| base-200 | **#e8f6f7** (was #e8f5f6; 1.108) | **#0f1111** (was #101212; 1.109) |
| base-300 | **#d1ebed** (was #d1ebee; 1.249) | **#1a1e1f** (was #1f2324; 1.249) |
| base-content | #333333 | #cccccc |
| info / info-content | #0a716b / #ffffff | #11a8a0 / #000000 |
| success / success-content | #2546a8 / #ffffff | #6887e3 / #000000 |
| warning / warning-content | #a82525 / #ffffff | #e16060 / #000000 |
| error / error-content | #a82525 / #ffffff | #e16060 / #000000 |
| line-color | #d9d9d9 (unchanged; 1.412) | **#272727** (was #262626, never applied; 1.406) |
| progress-color | #333333 (was `var(--color-neutral)`) | #cccccc (same) |
| progress-label-color | #333333 (same) | #cccccc (same) |

The dark ladder differs from RESEARCH's prototype by one step (`#0f1111`/`#1a1e1f` vs `#101111`/`#1b1e1f`): this implementation's bisection lands on the hex nearer the target ratio. Light matches the prototype exactly.

Derived dark from today's light inputs alone (test fixture, not shipped): primary `#5982ea`, secondary `#868686`, accent `#3a928b`, neutral `#989898`, base-100 `#000000`, warning `#df5b53`; passes the table.

## Task Commits
1. **Task 1 + Task 2** — `8e58c6247` feat(217-03) (one commit: the barrel export is only meaningful once `deriveTheme` exists)
2. **Follow-up fix** — `d502d73ca` fix(217-03): an overridden `primary-`/`accent-`/`warning-content` carries to `success-`/`info-`/`error-content` unless the alias itself is overridden (found while writing plan 04's plugin tests; D-04 keeps the aliases' contents aliased too). Test added.

## Verification
- `yarn workspace @openvaa/app-shared test:unit` — 23 files, 381 passed (theme: 53 tests across four files)
- app-shared `typecheck`, `lint` — exit 0; `yarn assert:comment-hygiene` — 0 violations
- `grep -c "'--color-" themeVariables.ts` — 20; `line-color` appears in contrastPairs.ts only in comments
- `yarn build --filter=@openvaa/app-shared` — exit 0 (run at `d502d73ca`, after the interrupted first admin-access run, before its rerun)
- `grep -rn deriveTheme apps tests` — nothing: no served change; browser proof is plan 06's full run.

## Deviations from Plan
1. **Task 1 TDD order:** the four Task 1 modules were written before their tests, so no red run was recorded for Task 1 (Task 2's `deriveTheme.test.ts` was written and run red first). The tests were then run green.
2. **`checkThemeContrast` takes a fourth parameter `pairs`** (default `THEME_CONTRAST_PAIRS`) so the unrounded-boundary behaviour (exactly the minimum passes, 0.001 above it fails) is testable with a real measured ratio; no 8-bit colour pair has a ratio of exactly 4.5.
3. **Shared parity helpers:** `MutuallyAssignable`, `DeepRequired`, `Expect` moved to `settings/schemaParity.type.ts` (not exported from the package) so `ThemeInputSchemaParity` does not duplicate them; plan 04 makes `staticSettings.schema.ts` import them too.
4. **Three expectations of the plan corrected against measurement:**
   - line-color ratio tolerance is ±0.02, not ±0.01: a grey has 256 levels, and `#d9d9d9` (the plan's own expected value) sits at 1.412.
   - light `secondary: '#707070'` fails first on `base-200` (4.46:1), then `base-300` (also below 4.5:1); the message names the first failure in table order, `'secondary' on 'base-200'`. The test asserts both failures.
   - the passing override example `base-300: '#c8e4e8'` actually fails (secondary on it is 4.30:1); the test uses `#d6edf0`. Plan 04's plugin test uses the same corrected value.

## Issues Encountered
None blocking.

## Self-Check: PASSED
