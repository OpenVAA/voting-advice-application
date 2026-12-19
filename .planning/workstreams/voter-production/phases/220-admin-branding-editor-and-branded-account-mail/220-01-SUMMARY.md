---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 01
subsystem: app-shared
tags: [branding, theme, contrast, fonts, woff2, app-shared, dev-seed, tdd]
status: complete
requires:
  - 217 (deriveTheme, THEME_CONTRAST_PAIRS, checkThemeContrast)
  - 219-05 (readWoff2Metrics in dev-seed)
provides:
  - packages/app-shared/src/settings/theme/contrastPairs.ts — ContrastResult, measureThemeContrast (checkThemeContrast = its failing results)
  - packages/app-shared/src/settings/theme/deriveTheme.ts — SchemeContrast, ThemeEvaluation, evaluateTheme (non-throwing); deriveTheme throws from it
  - "@openvaa/app-shared/fonts — Node-only subpath: readWoff2Metrics, readSfntMetrics, parseFvarWghtRange, WOFF2_MAX_BYTES, ReadFontMetrics"
affects: [220-06, 220-08, 220-09]
tech-stack:
  added: []
  patterns:
    - "A Node-only module of app-shared is a second tsup entry with its own `exports` subpath, never re-exported by the main barrel"
key-files:
  created:
    - packages/app-shared/src/fonts/index.ts
  moved:
    - packages/dev-seed/src/fonts/readWoff2Metrics.ts -> packages/app-shared/src/fonts/readWoff2Metrics.ts
    - packages/dev-seed/tests/fonts/readWoff2Metrics.test.ts -> packages/app-shared/src/fonts/readWoff2Metrics.test.ts
  modified:
    - packages/app-shared/src/settings/theme/contrastPairs.ts
    - packages/app-shared/src/settings/theme/contrastPairs.test.ts
    - packages/app-shared/src/settings/theme/deriveTheme.ts
    - packages/app-shared/src/settings/theme/deriveTheme.test.ts
    - packages/app-shared/package.json
    - packages/app-shared/tsup.config.ts
    - packages/app-shared/README.md
    - packages/dev-seed/src/brandingAssets.ts
decisions:
  - "220-01: evaluateTheme measures each scheme with measureThemeContrast and takes its failures from checkThemeContrast (itself the failing results of measureThemeContrast), so deriveTheme still reaches checkThemeContrast with the scheme label, as the existing 217 test pins"
  - "220-01: app-shared's tsup build sets `splitting: false` with the second entry, so dist/index.js stays one self-contained file (no shared helper chunk)"
metrics:
  duration: about 20 min of execution plus a 55-min targeted E2E run
  completed: 2026-12-15
  tasks: 3 of 3
  files: 13
---

# Phase 220 Plan 01: measureThemeContrast, evaluateTheme and the @openvaa/app-shared/fonts subpath Summary

app-shared now exposes the contrast check the branding editor's live grid needs without a second implementation: `measureThemeContrast` reports every pair of `THEME_CONTRAST_PAIRS` with its ratio, minimum, `passes` and `override`, `checkThemeContrast` is its failing results, and `evaluateTheme` derives both palettes and measures them without throwing on contrast, with `deriveTheme` now `evaluateTheme` plus the `ThemeContrastError` throw. The woff2 metrics reader moved from dev-seed into the Node-only `@openvaa/app-shared/fonts` subpath, which the main barrel does not re-export, and dev-seed imports it from there.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 RED | eac9fbe00 | test(220-01): add failing tests for measureThemeContrast and evaluateTheme [package] |
| 1 GREEN | e61b0de08 | feat(220-01): measureThemeContrast and a non-throwing evaluateTheme [package] |
| 2 | 167bf03ce | refactor(220-01): move readWoff2Metrics to the Node-only @openvaa/app-shared/fonts subpath [package] |
| 3 | none | run artefacts only: `tests/e2e-runs/220-01-perm-closed-project` |

## What was built

- **Task 1.** RED: 8 new cases failed on the missing exports (`measureThemeContrast is not a function`, `evaluateTheme is not a function`); the pinned `ThemeContrastError` message for a primary equal to `base-100` (`deriveTheme: the light scheme fails 'primary' on 'base-100': 1.00:1, below 4.5:1 and 6 more`, 7 failures) was measured on the pre-refactor code and passed in the RED run. GREEN: all 480 app-shared tests pass (85 in the two theme files); no existing case changed (the only removed line in the test diff is the `./deriveTheme` import line, which gained `evaluateTheme`). `contrastPairs.ts` has no `continue`; the measuring loop exists once.
- **Task 2.** `git mv` of the reader and its test (history kept). Imports inside app-shared are relative; the test reads the brand faces from `packages/dev-seed/src/assets/branding/` relative to its new location and keeps the Liberation fixture path. tsup `entry` is `{ index, fonts }`; the build writes `dist/index.js` and `dist/fonts.js` (types `dist/fonts/index.d.ts`), matching the new `"./fonts"` export. `dist/index.js` contains no `zlib`; `src/index.ts` names neither `zlib` nor `fonts`. `node -e "import('@openvaa/app-shared/fonts')…"` from `packages/dev-seed` exits 0. README section and package description name the subpath as Node-only. app-shared 492 tests (480 + the 12 moved), dev-seed 1326 passed / 5 skipped (unchanged skips, none in the reader), `assert:declared-imports` 0 violations.
- **Task 3.** Targeted run below.

## E2E

Run `tests/e2e-runs/220-01-perm-closed-project`, `--project perm-closed-project` (whole closure), head `167bf03ce`: `wrapper-exit` 0, not void, restore ok. 1059 expected, 0 unexpected, 0 flaky, 0 skipped, 0 did not run, across 141 projects.

Against `tests/e2e-runs/219-full-2/results.json` (1059 tests, 141 projects): per-project test-count delta 0 for every project; no project added or removed. Title pins: none changed (spec file and title sets identical per project).

## Gates

`yarn build` (14/14), `yarn lint:check` (exit 0), `yarn format:check` (clean), `yarn workspace @openvaa/frontend check` (0 errors, 0 warnings), `yarn test:unit` (27/27 tasks), `yarn assert:comment-hygiene` (0 violations), `yarn assert:declared-imports` (0), `yarn assert:unit-coverage` (0), app-shared and dev-seed typecheck and lint clean.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug avoidance] evaluateTheme takes its failures from checkThemeContrast**
- **Found during:** Task 1
- **Issue:** the existing 217 test "is checked under the label dark (derived)" spies on `checkThemeContrast` and asserts `deriveTheme` calls it with `light` then `dark (derived)` / `dark`. Computing the failures from `measureThemeContrast`'s results alone (the plan's wording) failed that test (measured), and the plan forbids changing existing cases.
- **Fix:** `evaluateTheme` measures each scheme with `measureThemeContrast` for the results and calls `checkThemeContrast` (the failing results of `measureThemeContrast`) for the failures, in light-then-dark order. One loop implementation; the pairs are measured twice per scheme (42 ratios, negligible). A new test asserts `failures` equals the failing results without `passes`, in order.
- **Commit:** e61b0de08

**2. [Rule 3 - Blocking/shape] `splitting: false` in app-shared's tsup config**
- **Found during:** Task 2
- **Issue:** with two entries tsup split a shared chunk of esbuild helpers that `dist/index.js` then imported.
- **Fix:** `splitting: false`, so `dist/index.js` stays self-contained as before; `fonts.js` carries its own helpers.
- **Commit:** 167bf03ce

**3. [Rule 2 - Docs] README section for the subpath**
- `packages/app-shared/README.md` gained "The Node-only `fonts` subpath". Commit 167bf03ce.

Note: esbuild writes the import as `"zlib"` (it drops the `node:` prefix), so the plan's `grep -c "node:zlib" dist/index.js` check is trivially 0; `grep zlib dist/index.js` is also 0, which is the meaningful check.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: packages/app-shared/src/fonts/readWoff2Metrics.ts, packages/app-shared/src/fonts/index.ts, packages/app-shared/src/fonts/readWoff2Metrics.test.ts
- MISSING (as intended): packages/dev-seed/src/fonts/readWoff2Metrics.ts
- FOUND commits: eac9fbe00, e61b0de08, 167bf03ce
