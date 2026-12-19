---
phase: 224-content-pages
plan: 02
subsystem: app-shared
tags: [schemas, zod, customization, settings, localized-images]
requires: [224-01]
provides:
  - StoredLocalizedImageSchema / StoredLocalizedImage
  - StoredLocalizedPosterSchema / StoredLocalizedPoster
  - pickLocaleImage / LocaleImageSource
  - StoredContentPagesSchema, StoredContentPageSchema, StoredPageHeroSchema, CONTENT_PAGES, ContentPage
  - customization.pages
  - settings about.showOrganizationMatching, about.showSource, info.showElectionDate, intro.showSteps (all default true)
affects: [224-04, 224-05, 224-06, 224-07, 224-08, 224-09, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: [strict discriminated union with z.strictObject variants]
key-files:
  created:
    - packages/app-shared/src/data/utils/pickLocaleImage.ts
    - packages/app-shared/src/data/utils/pickLocaleImage.test.ts
    - packages/app-shared/src/data/schemas/storedContentPages.schema.ts
    - packages/app-shared/src/data/schemas/storedContentPages.schema.test.ts
  modified:
    - packages/app-shared/src/data/schemas/storedImage.schema.ts
    - packages/app-shared/src/data/schemas/storedImage.schema.test.ts
    - packages/app-shared/src/data/schemas/storedPartnerLogo.schema.ts
    - packages/app-shared/src/data/schemas/storedPartnerLogo.schema.test.ts
    - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
    - packages/app-shared/src/data/schemas/index.ts
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
key-decisions:
  - "All five pages share one StoredContentPageSchema and one hero union (Kalle's verdict gives results the video hero), so there is no StoredResultsHeroSchema"
  - "pickLocaleImage returns the byLocale entry itself (not a copy) and builds the default from defined keys only"
metrics:
  duration: 30 min
  completed: 2026-12-19
---

# Phase 224 Plan 02: Shared shapes for content pages Summary

This plan adds the shared per-locale image shape in Kalle's agreed form, with its `pickLocaleImage` resolver. It also adds a strict `customization.pages` member, where each of the five pages takes an `emoji | image | video | none` hero, and four page settings that all default to shown.

## What was built

- **`StoredLocalizedImageSchema`** (`storedImage.schema.ts`): the strict per-locale entry `{ path, pathDark?, width?, height?, focalPoint? }`, with `focalPoint` strict as well. **`StoredLocalizedPosterSchema`** is `StoredPosterSchema` plus `byLocale`.
- **`StoredPartnerLogoImageSchema = StoredLocalizedImageSchema`**: partner-logo locale entries now also accept a size and a focal point. Every existing partner-logo test passes.
- **`pickLocaleImage(image, locale)`** (`data/utils/pickLocaleImage.ts`, exported from the package root): returns the locale's `byLocale` entry, otherwise the default's defined `path`, `pathDark`, `width`, `height` and `focalPoint`. It never returns the alt or the locale map.
- **`StoredContentPagesSchema`** (`storedContentPages.schema.ts`): `pages.{about,info,privacy,intro,results}.hero` is a discriminated union over strict variants. The image variant holds a `StoredLocalizedPosterSchema`, the video variant a `StoredVideoFieldSchema`. `StoredCustomizationSchema.pages` is optional and listed as divergence 11 in its docblock. The write schema picks it up automatically, so `validateStoredCustomization` names `pages.results.hero…` paths.
- **Settings:** strict objects `about { showOrganizationMatching, showSource }`, `info { showElectionDate }` and `intro { showSteps }`, each `true` in `dynamicSettings`.

## Deviations from Plan

1. **[Verdict] One page schema for all pages.** The interfaces block (as amended) has no separate results schema, because results takes the video hero too. As a result `storedContentPages.schema.ts` holds 6 `z.strictObject` calls instead of the "at least 7" in the plan's acceptance line: 4 variants, the page and the pages object. Every level still has its own rejection test.
2. **[Rule 3] Import order.** ESLint's `simple-import-sort` flagged `storedPartnerLogo.schema.ts` after Task 1. Fixed in its own `style` commit (7e15f661d).

## TDD Gate Compliance

Each task has a red `test(224-02)` commit before its `feat(224-02)` commit: 5a230340e then db9633c34, 1f84db778 then 83c2aef9f, 8e5895b57 then 7f3832987.

## Verification

- `yarn workspace @openvaa/app-shared vitest run`: 38 files, 714 tests green. App-shared build green.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. Frontend vitest over utils, contexts, api, routes, introSteps and `(voters)`: 2769 passed, 33 skipped.
- App-shared ESLint and Prettier clean. dev-seed `tsc --noEmit` clean.
- `assert:unit-coverage`, `assert:comment-hygiene` and `assert:declared-imports` pass.
- No migration, pgTAP or `db:types` change (A9). Nothing served changes, no E2E run, delta 0.

## Flags for Kalle's localized-images branch

- **storedImage.schema.ts changed:** new `StoredLocalizedImageSchema` and `StoredLocalizedPosterSchema` (db9633c34).
- **storedCustomization.schema.ts changed:** new `pages` member (83c2aef9f).
- **storedPartnerLogo.schema.ts:** `StoredPartnerLogoImageSchema` is now the shared schema (db9633c34).
- **New `pickLocaleImage`** in `packages/app-shared/src/data/utils/pickLocaleImage.ts` (db9633c34). `parseStoredPartnerLogos` switches to it in plan 04.
- Unchanged: the staticSettings schema, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

All created files exist; commits 5a230340e, db9633c34, 1f84db778, 83c2aef9f, 8e5895b57, 7e15f661d and 7f3832987 are in `git log`.
