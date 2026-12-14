---
phase: 219-runtime-per-project-branding
plan: 06
subsystem: frontend / page head
tags: [branding, theme, fonts, favicon, theme-color, ssr, tdd]
status: complete
requires:
  - 219-02 (themeDeclarations, fontFamilyStack, SANS/SERIF/EMOJI_FONT_STACK, FontFallbackFace)
  - 219-04 (AppCustomization theme, font, favicon; ResolvedFont, ResolvedFontFace)
provides:
  - apps/frontend/src/lib/utils/color/projectThemeCss.ts — projectThemeCss, LIGHT_ROOT_SELECTOR, DARK_DATA_THEME_SELECTOR, DARK_ROOT_SELECTOR, type ProjectThemeCssOptions
  - apps/frontend/src/lib/dynamic-components/projectTheme/ — ProjectTheme (SSR head emission), ProjectThemeProps
  - root layout head: theme-color from header.background, project favicon with dark variant, static font link only without a project font
  - $app/paths test stub asset()
affects: [219-07, 219-09, 219-10]
tech-stack:
  added: []
  patterns:
    - "Server-render tests of a component in the frontend workspace: `// @vitest-environment node` makes the Svelte plugin compile the component for the server, and `render` from `svelte/server` returns its `head`"
key-files:
  created:
    - apps/frontend/src/lib/utils/color/projectThemeCss.ts
    - apps/frontend/src/lib/utils/color/projectThemeCss.test.ts
    - apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte
    - apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.type.ts
    - apps/frontend/src/lib/dynamic-components/projectTheme/index.ts
    - apps/frontend/src/lib/dynamic-components/projectTheme/ProjectTheme.svelte.test.ts
  modified:
    - apps/frontend/vite.instanceTheme.ts
    - apps/frontend/src/routes/+layout.svelte
    - apps/frontend/src/routes/layout.tracking.svelte.test.ts
    - apps/frontend/src/app.html
    - apps/frontend/src/lib/testing/__mocks__/app-paths.ts
    - apps/frontend/fontUtilities.test.ts
decisions:
  - "219-06: the static favicon is addressed with `asset('favicon.png')` from `$app/paths`; SvelteKit 3 exports `asset()` and no `assets` string from the public module"
  - "219-06: `<ProjectTheme>` sits right after the layout's own `<svelte:head>` block, so its head output follows the title, theme-color, font and favicon tags; the cascade does not depend on that order (specificity carries the override, spike Q1/Q2)"
  - "219-06: the font utility gate's class token skips a token preceded by `@`, an at-rule such as `@font-face`, which no utility class can be"
metrics:
  duration: about 85 min of execution plus a 63-min targeted E2E run
  completed: 2026-12-14
---

# Phase 219 Plan 06: SSR emission of the project theme, font, theme-color and favicon Summary

One pure builder (`projectThemeCss`) turns a project's resolved theme and font into CSS under the spike-confirmed `:root:root` / `[data-theme='dark']:root` / prefers-dark `:root:root:not([data-theme])` selectors, one head component (`ProjectTheme`) puts it into the server-rendered head with the font's preload or stylesheet link, and the root layout's head now takes `theme-color` from the header bar's shade and the favicon from the project, with the static values as fallback.

## Tasks

| # | Task | Commits | Files |
|---|------|---------|-------|
| 1 | projectThemeCss builder; Vite plugin on the shared font stacks | 89fe4d8be (test), 3fcfe434a (feat) | `projectThemeCss.ts`, `projectThemeCss.test.ts`, `vite.instanceTheme.ts` |
| 2 | ProjectTheme component and the root layout head | 6a850ec4e (test), 526645186 (fix), 60fa2e742 (feat) | `projectTheme/*`, `+layout.svelte`, `layout.tracking.svelte.test.ts`, `app.html`, `__mocks__/app-paths.ts`, `fontUtilities.test.ts` |
| 3 | Targeted E2E | none (run artefacts only) | `tests/e2e-runs/219-06-perm-closed-project` |

## What was built

- **`projectThemeCss({ theme, font })`**: with a theme, the light `themeDeclarations` under `:root:root`, then the dark ones under `[data-theme='dark']:root` and inside `@media (prefers-color-scheme: dark){:root:root:not([data-theme])}`. With a font, `--font-base` = `fontFamilyStack(family, style, fallback?)` appended to the light root rule (a font without a theme writes that rule alone). An uploaded font adds one `@font-face` per face (`url("…") format("woff2")`, weight `400` / `700` / `min max`, style, `font-display:swap`) and the fallback face (`local()` sources, `size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`). Neither gives `''`. A `<` anywhere throws `projectThemeCss: unexpected "<" in the project theme CSS`. The file holds no `--color-` literal: the one variable map is `themeDeclarations`.
- **`vite.instanceTheme.ts`**: the serif fallback list is `SERIF_FONT_STACK` and the emoji anchor is the first family of `EMOJI_FONT_STACK`, both from app-shared; `grep -c "Apple Color Emoji"` is 0. `vite.instanceTheme.test.ts` passes unedited (24/24), so the default build's `app.css` is unchanged.
- **`ProjectTheme`**: props `theme?`, `font?`, no context. In `<svelte:head>`: `{@html}` of `<style id="project-theme">…</style>` when the builder returns text (the one comment states why this `{@html}` is safe and why a markup `<style>` would not do); for an uploaded font one `<link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href={preloadUrl}>`; for a stylesheet font `<link rel="stylesheet" href={stylesheetUrl}>`.
- **Root `+layout.svelte`**: the `fontUrl` constant, its Google fallback and the two preconnects are gone (`grep -c fonts.googleapis` is 0). `<ProjectTheme theme={appCtx.appCustomization.current.theme} font={appCtx.appCustomization.current.font} />` sits outside the layout's `<svelte:head>` (the plan's awk prints `0`). In the head: `staticSettings.font.url` is linked only without a project font; the two `theme-color` metas read `(appCustomization.current.theme ?? STATIC_THEME)[scheme][appCtx.appSettings.header.background]`; the favicon is `favicon?.url ?? asset('favicon.png')`, plus a `media="(prefers-color-scheme: dark)"` link of `favicon.urlDark` when there is one. No destructuring of `appCustomization`.
- **`app.html`**: the `<link rel="icon">` is removed; `error.html` keeps its static link.

Served default head, read from the run's dev server (`http://localhost:5273/`): `theme-color` `#d1ebed` (light) and `#1a1e1f` (dark), the same `base-300` colours as before; `<link href="/fonts/inter.css" rel="stylesheet">`; `<link rel="icon" href="./favicon.png">` (the same relative form `%sveltekit.assets%` gave); no `#project-theme` (the default project has no branding) and no `fonts.googleapis`.

## TDD record

- **Task 1 RED:** `projectThemeCss.test.ts` failed to load (`./projectThemeCss` missing). **GREEN:** 9/9 after 3fcfe434a.
- **Task 2 RED:** `ProjectTheme.svelte.test.ts` failed (`Cannot find module './ProjectTheme.svelte'`). **GREEN:** 4/4 after the component. The root layout's three tracking cases failed (`Cannot read properties of undefined (reading 'current')`) until the fake context carried `appCustomization` and `header.background`; green after.

## Gates

| Gate | Result |
|------|--------|
| `yarn build` | green (turbo, all packages) |
| `yarn lint:check` | green |
| `yarn format:check` | green |
| `yarn workspace @openvaa/frontend check` | 3928 files, 0 errors, 0 warnings |
| `yarn test:unit` | green; frontend 442 files passed (1 skipped), 12625 tests passed, 33 skipped |
| `yarn assert:comment-hygiene` | 0 violations |
| Plan greps | `themeDeclarations(` ≥ 1 and `--color-` 0 in the builder; `Apple Color Emoji` 0 in the plugin; `fonts.googleapis` 0 in the layout; `rel="icon"` 0 in app.html; one `<ProjectTheme` outside the head; no `appCustomization` destructure; `git diff --stat apps/frontend/vite.instanceTheme.test.ts` empty |

## E2E

The plan's one targeted run is `--project perm-closed-project`, whose closure is every project of the suite: it includes `voter-journey`, `voter-journey-mobile`, `a11y-smoke`, `voter-dark-mode`, `voter-prefs-tracking`, `contestant-a11y-scan` and `admin-access`, every project this head change on every route serves. The plan adds, renames and removes no E2E test, so no red-first run applies. No new browser storage key is written.

| Run dir | Head | Result |
|---------|------|--------|
| `tests/e2e-runs/219-06-perm-closed-project` | 60fa2e742 | **Green.** `wrapper-exit` 0, no `VOID-host-suspend.txt`, 2026-12-14T11:22:45Z to 12:26:16Z (Playwright 1.0 h). 1041 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run. Preflight 1 success, 0 failures; stack restore ok. |

**Deltas against `tests/e2e-runs/219-04-perm-closed-project-2/results.json`:** 0 for every one of the 138 projects (total 1041 to 1041). The tally of both files finds no title gone and no title new; there are no title pins. Selected counts: a11y-smoke 24, voter-journey 3, voter-journey-mobile 1, voter-dark-mode 1, voter-prefs-tracking 26, contestant-a11y-scan 45, admin-access 17, perm-closed-project 22. 219's summed deltas through 219-06 stay 0.

The commits made on the branch during the run (35451a5f9, eb384e9f6, 6bbc44d69: 221 docs and a CI note) change nothing under `apps`, `packages` or `tests`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `$app/paths` has no `assets` export in SvelteKit 3**
- **Found during:** Task 2
- **Issue:** the plan names `${assets}/favicon.png` with `assets` from `$app/paths`; SvelteKit 3.4's public `$app/paths` exports `asset`, `resolve` and `match` only.
- **Fix:** `asset('favicon.png')`; the unit-test stub `src/lib/testing/__mocks__/app-paths.ts` gains an `asset()` (the root layout test mounts the layout through it).
- **Commit:** 60fa2e742

**2. [Rule 1 - Bug] The font utility gate flagged the builder's `@font-face`**
- **Found during:** the full frontend unit run after Task 2
- **Issue:** `fontUtilities.test.ts` reads every `font-<name>` token under `src/` as a utility class. It flagged `@font-face` and the quoted property names of the first builder version (12 hits), so Task 1's commit had left the suite red.
- **Fix:** the gate's token skips a token preceded by `@` (an at-rule; its doc comment says so), and the builder writes each face as `name:value` text, whose property names the gate already skips. The builder test's theme is derived from the light scheme alone, which also fixed a svelte-check type error on spreading the optional dark input.
- **Commit:** 526645186

**3. [Plan order] `<ProjectTheme>` placed after the layout's `<svelte:head>` rather than before it**
- The acceptance awk prints an empty line, not `0`, for a line before any `<svelte:head>` (the variable is still unset), so the component sits right after the block. The order of head output does not decide the cascade (spike Q1/Q2: specificity carries it).

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-219-01 is mitigated by the builder's `<` guard (unit-tested for a theme value and a face URL), T-219-02 by linking the static Inter stylesheet only without a project font and the third-party stylesheet only for `source: 'stylesheet'`.

## Self-Check: PASSED

- FOUND: the six created files under `apps/frontend/src/lib/utils/color/` and `apps/frontend/src/lib/dynamic-components/projectTheme/`
- FOUND: commits 89fe4d8be, 3fcfe434a, 6a850ec4e, 526645186, 60fa2e742
- FOUND: a green `tests/e2e-runs/219-06-perm-closed-project` (wrapper-exit 0, 1041 passed, no VOID marker)
- `git diff --stat 5e966b45d HEAD -- apps/frontend/vite.instanceTheme.test.ts` empty
