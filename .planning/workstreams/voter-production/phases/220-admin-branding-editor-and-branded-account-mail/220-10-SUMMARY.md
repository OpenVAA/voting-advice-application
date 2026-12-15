---
phase: 220-admin-branding-editor-and-branded-account-mail
plan: 10
subsystem: frontend (admin branding editor page, font and image groups, Admin App navigation)
tags: [branding, admin, a11y, wcag, i18n, svelte5, forms]
status: complete
requires:
  - 220-06 (`BRANDING_GROUPS`, `IMAGE_SLOTS`, `issuesOutsideGroup`, `themeFormValues`)
  - 220-08 (route `AdminAppBranding`, `load` and the five actions, `brandingAction.type.ts`, `IMAGE_SLOT_RULES`)
  - 220-09 (`adminApp.branding` catalogue, `ColourForm`, `ContrastCheck`)
provides:
  - "`#lib/admin/branding/components`: `FontForm` (`font`, `pending`, `version`, `blockedReasonId?`, `submit`), `ImageSlot` (`imageSlot`, `current`, `previewBackground?`, `pending`, `version`, `blockedReasonId?`, `submit`), `imageSlotInfo` (`IMAGE_SLOT_LIMITS`, `SLOT_LABELS`, `imageTypes`, `imageTypesText`, `imageSizeText`, `imageMaxSizeText`, `formatSize`)"
  - "`ColourForm` `onBackgrounds` callback and the `SchemeBackgrounds` type"
  - "`BrandingFontSummary` / `BrandingImageSummary` in the browser-safe `brandingAction.type.ts` (re-exported from `brandingActions.ts`)"
  - "`routes/admin/(protected)/branding/+page.svelte`: the editor page"
  - "Branding entry in `AdminNav` and on the Admin home, after Pending tasks, icon `settings`"
  - "`adminApp.branding.images.sizeInfoSvg` in seven catalogues"
affects: [220-11, 220-13]
tech-stack:
  added: []
  patterns:
    - "Inputs tied to a form by its `id` (`form` attribute), so removal controls whose confirmation renders default-type buttons can sit beside them outside the form"
    - "A component that spreads its rest props onto its `<form>` is enhanced by the caller with an attachment: `{@attach (form) => enhance(form, submit).destroy}`"
    - "Per-group `{#key}` generation counters redraw a group's forms from reloaded data after a Reset or a 409, and only then"
key-files:
  created:
    - apps/frontend/src/lib/admin/branding/components/FontForm.svelte
    - apps/frontend/src/lib/admin/branding/components/FontForm.type.ts
    - apps/frontend/src/lib/admin/branding/components/FontForm.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.type.ts
    - apps/frontend/src/lib/admin/branding/components/ImageSlot.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.ts
    - apps/frontend/src/lib/admin/branding/components/imageSlotInfo.test.ts
    - apps/frontend/src/routes/admin/(protected)/branding/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/branding/page.svelte.test.ts
  modified:
    - apps/frontend/src/lib/admin/branding/components/ColourForm.svelte
    - apps/frontend/src/lib/admin/branding/components/ColourForm.type.ts
    - apps/frontend/src/lib/admin/branding/components/ColourForm.svelte.test.ts
    - apps/frontend/src/lib/admin/branding/components/index.ts
    - apps/frontend/src/lib/admin/branding/brandingAction.type.ts
    - apps/frontend/src/lib/server/branding/brandingActions.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.branding.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "220-10: the image previews read the colour form's live `base-100` of each scheme through `ColourForm`'s `onBackgrounds` callback, fed from the same `evaluateTheme` result as the contrast check (a derived dark scheme reports its derived background); while a field is in error the last backgrounds stay"
  - "220-10: an ImageSlot's file and alt inputs belong to its save form through the `form` attribute; the Remove controls stand outside it and submit their own hidden `?/removeImage` forms, because `ButtonWithConfirmation`'s inline Confirm and Cancel are default-type buttons that would submit an enclosing form"
  - "220-10: the Remove trigger's visible text is `images.removeVariant` ('Remove {slot}, {variant}') instead of `images.removeLight`/`removeDark` with an `aria-label`: an aria-label that does not contain the visible text fails WCAG 2.5.3 (label in name); `removeLight`/`removeDark` label the inline Confirm, and `images.remove` is unused"
  - "220-10: the page renders every group's head (focusable h2, current-state line, dialog Reset over a hidden `?/reset` form), including the font's current-state line, rather than FontForm"
  - "220-10: per-slot types and sizes are restated browser-side in `imageSlotInfo.ts` and pinned to the server's `IMAGE_SLOT_RULES` by a unit test; sizes are formatted with `Intl.NumberFormat` units and type lists with `Intl.ListFormat` disjunction in the current locale; `images.sizeInfoSvg` was added for the two slots with a smaller SVG limit"
  - "220-10: after a saved font or image the page empties that form's file inputs (dispatching `change`) instead of `update({ reset: true })`, so the bound name, style and alt values stay as saved and focus is not lost; a Reset or a 409 redraws the affected groups by a `{#key}` counter"
  - "220-10: a refused file is named by the chosen file's own name (from the posted `FormData`), else by its input label; `fileType` lists the slot's types (WOFF2 for the font), `fileSize` the slot's raster limit (2 MB for a font face)"
metrics:
  duration: about 45 min plus a 61-min targeted E2E run
  completed: 2026-12-15
  tasks: 3 of 3
  files: 23
---

# Phase 220 Plan 10: Font form, image slots and the branding page Summary

The branding editor is now a page an Admin App user reaches from the navigation and the Admin home: `/admin/branding`, after Pending tasks, with the `settings` icon. The page has three groups, each a `<section>` headed by a focusable `<h2>` with its current-state line and, while the group is customized, a Reset behind a dialog:

- **Colours:** plan 09's `ColourForm`, which now also reports the light and dark `base-100` its current colours resolve to.
- **Font:** the new `FontForm`: name (required, up to 100 characters), style (sans-serif or serif) and source. Upload shows four labelled woff2 inputs, of which Regular is required only when no uploaded font is stored, so re-saving just the name or style keeps the stored faces. Stylesheet shows a required `https://` URL and the privacy note.
- **Images:** four `ImageSlot`s (logo, favicon, Voter App and Contestant App front page). Each shows its light and dark image on the edited scheme's background, takes PNG, JPEG and WebP (and SVG for the logo and favicon), disables the dark input until there is a light image, removes a variant after an inline confirmation that says when the dark image goes with the light one, and for the two front page images has one alt input per supported locale, the default locale first.

A caller without the permission sees the forbidden notice and no form; a failed load says so and shows no group. A stored member that does not validate is named up front in an alert, and every Save of a group it lies outside of is `aria-disabled` and described by that alert (D-11). One enhance callback serves every form: a save that lands reloads the data and announces its notice in the polite status line while focus stays put; when the focused control is gone (a Reset that hid its button, a Remove that removed its image) focus moves to the group's heading. A 409 reloads first, redraws the groups from the current row, then shows the changed alert and moves focus to it. Refusals, a 413 and errors are announced in the status line in `text-error`.

## Tasks

| Task | Name | Commits | Files |
|------|------|---------|-------|
| 1 | FontForm and ImageSlot (and the colour form's backgrounds) | 9397b948d (red), b259aee42 (green) | `FontForm{.svelte,.type.ts,.svelte.test.ts}`, `ImageSlot{.svelte,.type.ts,.svelte.test.ts}`, `imageSlotInfo{,.test}.ts`, `ColourForm{.svelte,.type.ts,.svelte.test.ts}`, `index.ts`, `brandingAction.type.ts`, `brandingActions.ts`, 7 catalogues, `translationKey.ts` |
| 2 | The branding page, navigation and Admin home entry | 57fc466c9 (red), 0426f2985 (green) | `branding/+page.svelte`, `branding/page.svelte.test.ts`, `AdminNav.svelte`, `(protected)/+page.svelte`, `ColourForm.svelte` (usage doc) |
| 3 | Targeted E2E run of the whole closure | none (run artefacts only) | `tests/e2e-runs/220-10-perm-closed-project` |

## Verification

- **RED:** Task 1's test commit failed 17 tests: FontForm and ImageSlot are not in the barrel, and ColourForm's two background tests fail (`onBackgrounds` never called); the 21 existing tests stayed green. Task 2's test commit failed on the missing `+page.svelte`.
- **Green:** FontForm 7, ImageSlot 8, ColourForm 17 (+3), imageSlotInfo 5, page 19 (18 planned behaviours plus an axe scan of the page with every group customized and an invalid member). Every component test file and the page test run a jsdom axe scan with `expectNoAxeViolations`.
- **Acceptance greps:**
  - `alt\.` in ImageSlot.svelte: 4; `'(en|fi|sv)'`: 0 (the alt inputs iterate `staticSettings.supportedLocales`).
  - `server` in the branding component `.svelte` files: 0 each.
  - `AdminAppBranding`: 1 in AdminNav.svelte, 1 in `(protected)/+page.svelte`.
  - `localStorage|sessionStorage` in the page: 0; no context destructure of a reactive accessor (the page reads `ctx.locale`).
- **Gates:** all exit 0.
  - `yarn build`; `yarn lint:check` (every assert in its chain); `yarn format:check`; `yarn assert:comment-hygiene` (0 violations); `yarn assert:i18n-catalog-namespaces` (0 violations, adminApp.* 599 keys).
  - Frontend `check`: 0 errors, 0 warnings over 4112 files. Frontend `lint`: 0 errors.
  - `yarn test:unit`: 27/27 tasks. Frontend 456 files passed and 1 skipped, 13172 tests passed and 33 skipped (+44 against 220-09: the 42 component and page tests and 2 per-message i18n cases for `images.sizeInfoSvg`).
  - Translation parity: the README's cross-locale key-parity script prints nothing; `paraglide:compile` and `compiledMessages.test.ts` (2673) pass; `translations.test.ts` passes inside `test:unit`.
- **Docs:** no generated docs page: the docs generator does not cover `#lib/admin/**` components (plan 09's `ColourForm`/`ContrastCheck` have none either).

## E2E

The navigation renders on every Admin App page, so the plan's one targeted run is `--project perm-closed-project`, whose closure is the whole suite. There is no red run: this plan adds and rewrites no E2E test (the editor's spec is plan 11), and no admin spec asserts the navigation's exact item list (the specs look up `Jobs Monitoring` by role and name, which the new `Branding` link does not match).

The run also covers plan 08's served additions, which had no run of their own: the `AdminAppBranding` route constant, its pageview entry and the `toPublicAssetUrl` re-export from `#lib/api/adminWriter.ts`, all now reached by every Admin App page through the navigation.

- `tests/e2e-runs/220-10-perm-closed-project` at 0426f2985 (clean tree, after `yarn build`): wrapper exit 0, no void marker, preflight 1 success and 0 failures, restore ok. **1059/1059 passed** across 141 projects: 0 failed, 0 skipped, 0 flaky, 0 did not run. It took 3653 s.
- **Deltas against `tests/e2e-runs/219-full-2` (1059 tests, 141 projects): none.** Per-project counts are equal and no test title was added or removed.
- **Deltas against `tests/e2e-runs/220-09-full-1` (1059 tests, 141 projects): none**, by the same comparison.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The load's shapes differ from the plan's interface sketch**
- **Found during:** Task 1
- **Issue:** Plan 08's load answers `{ url, urlDark, alt }` per image slot, `customized` per group and a font summary with `faces`/`stylesheetUrl`, and its types lived in the server module, which a browser component may not import.
- **Fix:** `BrandingFontSummary` and `BrandingImageSummary` moved to the browser-safe `brandingAction.type.ts`; `brandingActions.ts` imports and re-exports them. The page derives `hasStoredOverrides` from the loaded form values (non-empty override fields of the stored theme).
- **Commit:** b259aee42

**2. [Rule 1 - Bug] Remove controls inside the save form would submit it**
- **Found during:** Task 1
- **Issue:** `ButtonWithConfirmation`'s inline Confirm and Cancel render without `type`, so inside the slot's `<form>` they are submit buttons of the image save.
- **Fix:** The slot's inputs join its save form through the `form` attribute; the Remove controls stand outside it and submit hidden `?/removeImage` forms. FormData and native validation include the associated inputs (the tests read them through `FormData(form)`).
- **Commit:** b259aee42

**3. [Rule 2 - Missing critical, WCAG 2.5.3] Remove button name**
- **Issue:** The UI-SPEC's `aria-label` "Remove {slot}, {variant}" on a button whose visible text is "Remove light image" does not contain the visible label (label in name, Level A).
- **Fix:** The visible text is `images.removeVariant`, so name and label agree and the eight Remove buttons stay distinguishable; `images.removeLight`/`removeDark` label the inline Confirm. `images.remove` is now unused (left for plan 13's docs/cleanup pass to drop or reuse).
- **Commit:** b259aee42

**4. [Rule 2 - Missing critical, localization] SVG size limit wording**
- **Issue:** The logo and favicon have a raster and a smaller SVG limit; `images.sizeInfo` has one `{size}`.
- **Fix:** `images.sizeInfoSvg` ("Up to {size}; SVG files up to {svgSize}.") in all seven catalogues; sizes and type lists formatted with `Intl` in the current locale.
- **Commit:** b259aee42

**5. [Rule 3 - Blocking] `use:enhance` cannot be put on a component**
- **Issue:** Plan 09's ColourForm usage doc showed `use:enhance` on the component, which Svelte does not allow.
- **Fix:** The page enhances ColourForm's `<form>` with an attachment passed through its rest props, `{@attach (form) => enhance(form, submit).destroy}`; the usage doc says so. `FontForm` and `ImageSlot` take a `submit` prop, the admin components' pattern (`EntityFieldsForm`), because ImageSlot enhances three forms.
- **Commit:** 0426f2985

**6. [Placement] Font current-state line**
- The plan lists the current-state line under FontForm's behaviour; it is rendered by the page in the group head beside the Reset (UI-SPEC § Page structure), the same as for colours and images, and tested in the page test.

## Known Stubs

None. Every group's form is wired to its action and its data. The editor's browser proof against a served project is plan 11.

## Threat Flags

None beyond the plan's register.
- T-220-25 is mitigated: the page renders no form when the load answers `mayEdit: false` (page test).
- T-220-27 is mitigated: no browser storage (acceptance grep 0).
- T-220-26 stays accepted (server-side gate and checks, plan 08).

## Self-Check: PASSED

- All 10 created files and 13 modified files (7 catalogues counted as one entry) are present.
- Commits 9397b948d, b259aee42, 57fc466c9 and 0426f2985 are on `feat/voter-production-readiness`.
- `tests/e2e-runs/220-10-perm-closed-project/wrapper-exit` is 0, there is no `VOID-host-suspend.txt`, and `git status --short apps packages tests` is empty.
