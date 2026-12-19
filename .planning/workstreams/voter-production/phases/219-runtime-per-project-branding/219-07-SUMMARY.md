---
phase: 219-runtime-per-project-branding
plan: 07
subsystem: frontend / logo and data colours
tags: [branding, theme, logo, dark-mode, contrast, tdd]
status: complete
requires:
  - 219-04 (AppCustomization theme as ResolvedTheme)
provides:
  - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte — light/dark logo file chosen by `prefers-color-scheme` through `<picture>`
  - apps/frontend/src/lib/utils/color/ensureColors.ts — ensureColors(colors, backgrounds?), STATIC_CONTRAST_BACKGROUNDS, contrastBackgroundsOf, recolorForTheme, type ContrastBackgrounds
  - UniversalDataProvider adjusts colours against the theme its own getAppCustomization read
  - the five data-providing layouts (voter located and nominations, contestant entity, admin question-info and argument-condensation) recolour for the project theme
affects: [219-08, 219-09, 219-10]
tech-stack:
  added: []
  patterns:
    - "Theme-dependent recolouring happens where data is provided to the data root, in the layouts' untracked update functions, never in a load"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts
    - apps/frontend/src/lib/utils/color/ensureColors.ts
    - apps/frontend/src/lib/utils/color/ensureColors.test.ts
    - apps/frontend/src/lib/api/base/universalDataProvider.ts
    - apps/frontend/src/lib/api/base/universalDataProvider.test.ts
    - apps/frontend/src/routes/(voters)/(located)/+layout.svelte
    - apps/frontend/src/routes/(voters)/nominations/+layout.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.svelte
    - apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/afterSave.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/question-info/+layout.svelte
    - apps/frontend/src/routes/admin/(protected)/argument-condensation/+layout.svelte
decisions:
  - "219-07: AppLogo's `<img>` always carries the light file and the `<source>` always the dark one; `inverse` changes only the source's media (dark scheme normally, light scheme when inverse), which swaps the files between schemes"
  - "219-07: recolorForTheme re-ensures colours that the provider already adjusted for the build-time theme; it does not go back to the stored value"
metrics:
  duration: about 30 min of execution plus a 64-min targeted E2E run
  completed: 2026-12-14
---

# Phase 219 Plan 07: Logo by colour scheme and data colours on the project's backgrounds Summary

`AppLogo` now leaves the light/dark choice to the browser through `<picture><source media="(prefers-color-scheme: …)">`, with no `darkMode` read and no invert filter, and entity, category and election colours are contrast-adjusted against the project's own base-300 in each scheme: by the universal provider once it has read a theme, and at the five layouts that provide question and entity data to a data root, without touching any load.

## Tasks

| # | Task | Commits | Files |
|---|------|---------|-------|
| 1 | AppLogo on `<picture>`, no darkMode | 3d9293bc8 | `AppLogo.svelte`, `AppLogo.svelte.test.ts` |
| 2 | ensureColors against the project's backgrounds | 8e24b786b, b4ddbc3fd (test typing) | `ensureColors.ts`, `ensureColors.test.ts`, `universalDataProvider.ts`, `universalDataProvider.test.ts` |
| 3 | Recolour at every provide site, loads untouched | 344913812 | the five layouts, `afterSave.svelte.test.ts` |
| 4 | Targeted E2E | none (run artefacts only) | `tests/e2e-runs/219-07-perm-closed-project` |

## What was built

- **AppLogo**: `const { appCustomization, t } = getAppContext()`. With a light and a dark file: `<picture><source media={darkFileMedia} srcset={urlDark} /><img src={url} …></picture>`, where `darkFileMedia` is `(prefers-color-scheme: dark)`, or `(prefers-color-scheme: light)` for `inverse`. So a normal logo shows the dark file in the dark scheme and an inverse logo shows it in the light scheme, which is what the removed `darkMode.current` branch chose. With only a light file: a plain `<img>`, in both schemes. Without a logo: the OpenVAA logo, as before. The size classes are kept and the `invert` / `dark:invert` classes are gone. The alt text precedence is unchanged.
- **ensureColors**: `ensureColors(colors, backgrounds = STATIC_CONTRAST_BACKGROUNDS)`. `contrastBackgroundsOf(theme)` gives `{ light: theme.light['base-300'], dark: theme.dark['base-300'] }`, or `undefined` without a theme. `recolorForTheme(objects, theme)` returns the same array without a theme, and otherwise re-ensures each `color` against the theme's backgrounds, keeping an object without a colour as it is. Output is still a hex colour or `''` (T-219-01).
- **UniversalDataProvider**: a private `#contrastBackgrounds` set by `getAppCustomization` from the customization's theme; `ensureColors` passes it. A rejected customization read leaves the build-time backgrounds. The root `+layout.ts` reads the customization before `getElectionData` on the same provider, so election colours follow the project theme there.
- **Layouts**: `(located)` `updateAsync` and `nominations` `update` read `ctx.appCustomization.current.theme` in the untracked function and provide recoloured `questionData.categories` and `nominationData.entities`. The contestant entity layout reads the theme inside the `setDataRoot` updater (untracked) and provides recoloured categories; `questionsKey` is still computed from the unrecoloured snapshot. The two admin layouts hold the admin context whole (`adminCtx`) and recolour categories in `update`. No `appCustomization` is destructured.

## TDD record

- **Task 1 RED:** 11 of 12 AppLogo cases failed (`Cannot read properties of undefined (reading 'current')`, the fake context no longer serving `darkMode`). **GREEN:** 12/12.
- **Task 2 RED:** 5 new ensureColors cases failed (the backgrounds argument ignored; `contrastBackgroundsOf` / `recolorForTheme` not functions); the provider's theme case failed (`{ normal: '#000000', … }` against the expected re-adjusted pair). **GREEN:** 49/49 and 8/8.
- The RED states were run but not committed separately; each task is one `feat` commit holding its tests and code.

## Gates

| Gate | Result |
|------|--------|
| `yarn build` | green |
| `yarn lint:check` | green (the dev-seed `ctx` unused-arg warnings are pre-existing) |
| `yarn format:check` | green |
| `yarn workspace @openvaa/frontend check` | 2750 files, 0 errors, 0 warnings |
| `yarn test:unit` | green, 27/27 turbo tasks; frontend 443 files (1 skipped), 12636 tests passed, 33 skipped |
| `yarn assert:comment-hygiene` | 0 violations |
| Plan greps | `darkMode` 0 in AppLogo and its test; `invert` 0 in AppLogo; `prefers-color-scheme` ≥ 1; `contrastBackgroundsOf` in the provider; both exports in ensureColors; `recolorForTheme` ≥ 1 in each of the five layouts; no `const { … appCustomization` in them; `git diff --stat 692119295` of every listed load, the two admin `+layout.ts` / `+layout.server.ts` pairs and `layout.tracking.test.ts` is empty, so their `parent()` counts are unchanged |

## E2E

The plan's one targeted run is `--project perm-closed-project`, whose closure is every project of the suite. That covers every project that reaches the header logo (every route) and the five recoloured data layouts: `voter-journey`, `voter-journey-mobile`, `a11y-smoke`, `voter-dark-mode`, `voter-results-redraw`, `voter-nominations`, the contestant question projects, `contestant-a11y-scan`, `admin-access` and the admin projects. The plan adds, renames and removes no E2E test, so no red-first run applies. No new browser storage key is written.

| Run dir | Head | Result |
|---------|------|--------|
| `tests/e2e-runs/219-07-perm-closed-project` | 344913812 | **Green.** `wrapper-exit` 0, no `VOID-host-suspend.txt`, 2026-12-14T12:41:35Z to 13:45:59Z (Playwright 1.06 h). 1041 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight 1 success, 0 failures; stack restore ok. |

**Deltas against `tests/e2e-runs/219-06-perm-closed-project/results.json`:** 0 for every one of the 138 projects (total 1041 to 1041). Comparing the two files finds no title removed and no title added; there are no title pins. Selected counts: a11y-smoke 24, voter-journey 3, voter-journey-mobile 1, voter-dark-mode 1, voter-results-redraw 5, voter-nominations 1, contestant-a11y-scan 45, admin-access 17, perm-closed-project 22. Phase 219's summed deltas through 219-07 stay 0.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The plan's `inverse` pairing did not swap the files**
- **Found during:** Task 1
- **Issue:** the action's `srcset={inverse ? logoSrc : logoSrcDark}` with `media={inverse ? light : dark}` and `<img src={inverse ? logoSrcDark : logoSrc}>` shows the light file in the light scheme and the dark file in the dark one for both values of `inverse`, contrary to the action's own requirement that `inverse` swap them and to the removed `darkMode` logic.
- **Fix:** the source always offers the dark file and the `<img>` always the light one; only the media changes, as the behavior list states (`(prefers-color-scheme: light)` for `inverse`). A test pins the inverse pairing.
- **Commit:** 3d9293bc8

**2. [Rule 3 - Blocking] A test's fake app context lacked `appCustomization`**
- **Found during:** the frontend unit run after Task 3
- **Issue:** `afterSave.svelte.test.ts` mounts the contestant entity layout over a fake app context with no `appCustomization`, so the new theme read threw in 4 cases.
- **Fix:** the fake carries `appCustomization: { current: {} }`, as the real context always does.
- **Commit:** 344913812

**3. [Rule 1 - Bug] svelte-check typing of the recolorForTheme test**
- A mixed literal array in the new test did not infer a common element type; the uncoloured object is typed. Commit b4ddbc3fd.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-219-01 (hex-or-empty output kept), T-219-04 (re-adjusted per scheme, ratio asserted in unit tests), T-219-R (loads untouched, `layout.tracking.test.ts` unchanged and green, `voter-results-redraw` green in the run).

## Self-Check: PASSED

- FOUND: every modified file listed in key-files
- FOUND: commits 3d9293bc8, 8e24b786b, b4ddbc3fd, 344913812
- FOUND: a green `tests/e2e-runs/219-07-perm-closed-project` (wrapper-exit 0, 1041 passed, no VOID marker)
